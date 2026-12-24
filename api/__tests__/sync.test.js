import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Fake Supabase for device_data: one stored row (what select() reads), a
// record of every select and write, and optional errors for each. Writes go
// through the same updated_at check as the real table, and `beforeWrite` lets a
// test slip in a write from another device.
const db = { row: null, writes: [], selects: [], readError: null, failWith: null, beforeWrite: null };
let clock = 0;
const nextStamp = () => `2026-01-01T00:00:00.${String(++clock).padStart(6, "0")}+00:00`;
function write(row, opts) {
  db.beforeWrite?.();
  if (db.failWith) return { data: null, error: { message: db.failWith } };
  if (opts.insert ? db.row : db.row?.updated_at !== opts.updatedAt) {
    return opts.insert ? { data: null, error: { code: "23505", message: "duplicate key" } } : { data: [], error: null };
  }
  db.writes.push(row);
  db.row = { ...db.row, ...row, updated_at: nextStamp() };
  return { data: [{ device_id: DEVICE }], error: null };
}
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    rpc: () => Promise.resolve({ data: true, error: null }),
    from: () => ({
      select: (columns) => ({
        eq: (column, value) => {
          db.selects.push({ columns, column, value });
          return { maybeSingle: () => Promise.resolve({ data: db.readError ? null : db.row, error: db.readError }) };
        },
      }),
      insert: (row) => Promise.resolve(write(row, { insert: true })),
      update: (row) => ({
        eq: () => ({ eq: (_column, updatedAt) => ({ select: () => Promise.resolve(write(row, { updatedAt })) }) }),
      }),
    }),
  }),
}));

const { default: sync, mergeQuotes, mergeCollections } = await import("../sync.js");

const DEVICE = "6f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
const q = (id, updatedAt, text = `Quote ${id}`) => ({ id, text, updatedAt });

function mockReq(body, { method = "POST", headers = {}, query = {} } = {}) {
  return {
    method,
    headers: {
      origin: "https://commonplace.pro",
      "x-requested-with": "CommonplaceApp",
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.9",
      ...headers,
    },
    query,
    body,
  };
}
function mockRes() {
  const res = { statusCode: 200, body: null, headers: {} };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  res.end = () => res;
  return res;
}

describe("mergeQuotes", () => {
  it("unions client and cloud quotes", () => {
    const merged = mergeQuotes([q("a", 1)], [q("b", 1)], []);
    expect(merged.map(x => x.id).sort()).toEqual(["a", "b"]);
  });

  it("keeps the newer copy on conflict (last write wins, either side)", () => {
    const clientNewer = mergeQuotes([q("a", 20, "client")], [q("a", 10, "cloud")], []);
    expect(clientNewer).toEqual([q("a", 20, "client")]);
    const cloudNewer = mergeQuotes([q("a", 10, "client")], [q("a", 20, "cloud")], []);
    expect(cloudNewer).toEqual([q("a", 20, "cloud")]);
  });

  it("lets the client win a tie", () => {
    expect(mergeQuotes([q("a", 10, "client")], [q("a", 10, "cloud")], [])[0].text).toBe("client");
  });

  it("treats a missing updatedAt as 0", () => {
    const noStamp = { id: "a", text: "no stamp" };
    // Cloud has a timestamp, client doesn't: cloud is newer
    expect(mergeQuotes([noStamp], [q("a", 5, "cloud")], [])[0].text).toBe("cloud");
    // Neither has one: tie, client wins
    expect(mergeQuotes([noStamp], [{ id: "a", text: "cloud" }], [])[0].text).toBe("no stamp");
  });

  it("deletes a quote when its tombstone is at least as new", () => {
    const merged = mergeQuotes([q("a", 10)], [q("b", 10)], [
      { id: "a", deletedAt: 15 },
      { id: "b", deletedAt: 10 },
    ]);
    expect(merged).toEqual([]);
  });

  it("keeps a quote edited after its tombstone", () => {
    const merged = mergeQuotes([], [q("a", 30)], [{ id: "a", deletedAt: 20 }]);
    expect(merged).toEqual([q("a", 30)]);
  });

  it("treats a tombstone without deletedAt as 0, deleting only unstamped quotes", () => {
    const merged = mergeQuotes([{ id: "a", text: "x" }, q("b", 5)], [], [{ id: "a" }, { id: "b" }]);
    expect(merged.map(x => x.id)).toEqual(["b"]);
  });

  it("ignores malformed quotes and tombstones", () => {
    const merged = mergeQuotes([null, { text: "no id" }, q("a", 1)], [undefined, q("b", 1)], [null, { id: 5 }]);
    expect(merged.map(x => x.id).sort()).toEqual(["a", "b"]);
    expect(mergeQuotes([q("a", 1)], [], undefined)).toEqual([q("a", 1)]);
  });
});

function setupDb() {
  beforeEach(() => {
    process.env.SUPABASE_SECRET_KEY = "test";
    db.row = null; db.writes = []; db.selects = []; db.readError = null; db.failWith = null; db.beforeWrite = null;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    delete process.env.SUPABASE_SECRET_KEY;
    vi.restoreAllMocks();
  });
}

describe("POST /api/sync", () => {
  setupDb();

  it("merges with the stored quotes and saves the full row", async () => {
    db.row = { quotes: [q("a", 10, "cloud"), q("c", 10)] };
    const res = mockRes();
    await sync(mockReq({
      device_id: DEVICE,
      quotes: [q("a", 20, "client"), q("b", 5)],
      customCategories: ["Mine"],
      collections: [{ id: "col1", name: "Favorites" }],
    }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true, count: 3, merged: true });
    expect(db.selects[0]).toMatchObject({ column: "device_id", value: DEVICE });
    expect(db.writes).toHaveLength(1);
    const row = db.writes[0];
    expect(row).toMatchObject({
      custom_categories: ["Mine"],
      collections: [{ id: "col1", name: "Favorites" }],
    });
    const byId = Object.fromEntries(row.quotes.map(x => [x.id, x]));
    expect(Object.keys(byId).sort()).toEqual(["a", "b", "c"]);
    expect(byId.a.text).toBe("client");
  });

  it("removes stored quotes whose tombstone is newer, keeping later edits", async () => {
    db.row = { quotes: [q("gone", 10), q("edited", 50)] };
    const res = mockRes();
    await sync(mockReq({
      device_id: DEVICE,
      quotes: [],
      deletedIds: [{ id: "gone", deletedAt: 30 }, { id: "edited", deletedAt: 30 }],
    }), res);
    expect(res.statusCode).toBe(200);
    expect(db.writes[0].quotes.map(x => x.id)).toEqual(["edited"]);
  });

  it("starts from nothing when the device has no row yet", async () => {
    const res = mockRes();
    await sync(mockReq({ device_id: DEVICE, quotes: [q("a", 1)] }), res);
    expect(res.statusCode).toBe(200);
    expect(db.writes[0]).toMatchObject({ custom_categories: [], collections: [] });
    expect(db.writes[0].quotes.map(x => x.id)).toEqual(["a"]);
  });

  it("refuses to save more than 50,000 quotes after the merge", async () => {
    db.row = { quotes: Array.from({ length: 50_000 }, (_, i) => q(`cloud${i}`, 1)) };
    const res = mockRes();
    await sync(mockReq({ device_id: DEVICE, quotes: [q("one-more", 1)] }), res);
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe("Too many quotes after merge");
    expect(db.writes).toEqual([]);
  });

  it("returns 500 when the write fails", async () => {
    db.failWith = "connection reset";
    const res = mockRes();
    await sync(mockReq({ device_id: DEVICE, quotes: [q("a", 1)] }), res);
    expect(res.statusCode).toBe(500);
    expect(res.body.error).toBe("Failed to save data");
  });

  it("rejects an invalid device id", async () => {
    const res = mockRes();
    await sync(mockReq({ device_id: "not-a-uuid", quotes: [] }), res);
    expect(res.statusCode).toBe(400);
    expect(db.writes).toEqual([]);
  });
});

describe("POST /api/sync — nothing gets lost", () => {
  setupDb();
  const post = async (body) => {
    const res = mockRes();
    await sync(mockReq({ device_id: DEVICE, quotes: [], ...body }), res);
    return res;
  };

  it("keeps everything a collection holds", async () => {
    const full = { id: "c1", name: "Stoics", quoteIds: ["a", "b"], icon: "star", createdAt: 5, updatedAt: 9 };
    await post({ quotes: [q("a", 1)], collections: [full] });
    expect(db.row.collections).toEqual([full]);
  });

  it("doesn't replace the backup when it can't read it first", async () => {
    db.row = { quotes: [q("old", 1)], updated_at: nextStamp() };
    db.readError = { message: "timeout" };
    const res = await post({ quotes: [q("new", 2)] });
    expect(res.statusCode).toBe(500);
    expect(db.writes).toEqual([]);
  });

  it("merges again when a linked device saves in between", async () => {
    db.row = { quotes: [], collections: [], updated_at: nextStamp() };
    db.beforeWrite = () => {
      db.beforeWrite = null;
      db.row = { quotes: [q("theirs", 1)], collections: [], updated_at: nextStamp() };
    };
    const res = await post({ quotes: [q("mine", 1)] });
    expect(res.statusCode).toBe(200);
    expect(db.row.quotes.map(x => x.id).sort()).toEqual(["mine", "theirs"]);
  });

  it("merges again when a linked device creates the row first", async () => {
    db.beforeWrite = () => {
      db.beforeWrite = null;
      db.row = { quotes: [q("theirs", 1)], collections: [], updated_at: nextStamp() };
    };
    await post({ quotes: [q("mine", 1)] });
    expect(db.row.quotes.map(x => x.id).sort()).toEqual(["mine", "theirs"]);
  });

  it("gives up with an error if the row never holds still", async () => {
    db.row = { quotes: [], updated_at: nextStamp() };
    db.beforeWrite = () => { db.row.updated_at = nextStamp(); };
    expect((await post({ quotes: [q("mine", 1)] })).statusCode).toBe(500);
  });

  it("saves a quote with a bad detail instead of dropping it", async () => {
    await post({ quotes: [{ id: "a", text: "x".repeat(20_000), confidence: "huh", category: null, updatedAt: 3 }] });
    expect(db.row.quotes).toMatchObject([{ id: "a", confidence: "low", category: "Unknown", updatedAt: 3 }]);
  });
});

describe("mergeCollections", () => {
  const c = (over) => ({ id: "c", name: "C", quoteIds: ["a"], createdAt: 1, ...over });

  it("keeps the newest version and adds the ones only the cloud has", () => {
    const other = { ...c(), id: "other" };
    expect(mergeCollections([c({ name: "New", updatedAt: 9 })], [c({ updatedAt: 5 }), other], [])
      .map(x => [x.id, x.name])).toEqual([["c", "New"], ["other", "C"]]);
    expect(mergeCollections([c({ updatedAt: 2 })], [c({ name: "Cloud", updatedAt: 5 })], [])[0].name).toBe("Cloud");
  });

  it("never lets a copy without its contents win", () => {
    const bare = { id: "c", name: "C" };
    expect(mergeCollections([bare], [c()], [])).toEqual([c()]);
    expect(mergeCollections([c({ createdAt: undefined })], [bare], [])[0].quoteIds).toEqual(["a"]);
  });

  it("removes deleted collections, unless they changed since", () => {
    expect(mergeCollections([], [c()], [{ id: "c", deletedAt: 5 }])).toEqual([]);
    expect(mergeCollections([], [c({ updatedAt: 9 })], [{ id: "c", deletedAt: 5 }])).toHaveLength(1);
  });
});

describe("GET /api/sync", () => {
  setupDb();
  const get = async (opts) => {
    const res = mockRes();
    await sync(mockReq(undefined, { method: "GET", ...opts }), res);
    return res;
  };

  it("returns the stored row for the X-Device-Id header", async () => {
    db.row = {
      quotes: [q("a", 1)], custom_categories: ["Mine"],
      collections: [{ id: "col1", name: "Favorites", quoteIds: ["a"] }], updated_at: "2026-01-01T00:00:00Z",
    };
    const res = await get({ headers: { "x-device-id": DEVICE } });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      quotes: [q("a", 1)], customCategories: ["Mine"],
      collections: [{ id: "col1", name: "Favorites", quoteIds: ["a"] }], updatedAt: "2026-01-01T00:00:00Z",
    });
    expect(db.selects[0]).toMatchObject({ column: "device_id", value: DEVICE });
  });

  it("still accepts the legacy device_id query param", async () => {
    db.row = { quotes: [], updated_at: null };
    const res = await get({ query: { device_id: DEVICE } });
    expect(res.statusCode).toBe(200);
    expect(db.selects[0].value).toBe(DEVICE);
  });

  it("returns empty data for an unknown device", async () => {
    const res = await get({ headers: { "x-device-id": DEVICE } });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ quotes: [], customCategories: [], collections: [], updatedAt: null });
  });

  it("rejects a missing or invalid device id", async () => {
    expect((await get({})).statusCode).toBe(400);
    expect((await get({ headers: { "x-device-id": "nope" } })).statusCode).toBe(400);
    expect(db.selects).toEqual([]);
  });

  it("returns 500 when the read fails", async () => {
    db.readError = { message: "timeout" };
    const res = await get({ headers: { "x-device-id": DEVICE } });
    expect(res.statusCode).toBe(500);
    expect(res.body.error).toBe("Failed to load data");
  });
});
