import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Like the real client, query builders here are thenables with no catch()
let row = null;
let deleted = 0;
const builder = (result) => {
  const b = { then: (ok, fail) => Promise.resolve(result()).then(ok, fail) };
  for (const m of ["select", "eq", "maybeSingle"]) b[m] = () => b;
  b.delete = () => { deleted++; return b; };
  return b;
};
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: () => builder(() => ({ data: row, error: null })),
    rpc: () => builder(() => ({ data: true, error: null })),
  }),
}));

const { default: sharePage } = await import("../share-page.js");
const { default: share } = await import("../share.js");
const { default: og } = await import("../og.js");

const source = readFileSync(fileURLToPath(new URL("../../index.html", import.meta.url)), "utf8");
const built = source
  .replace("<!--FAQ_JSONLD-->", '{"@type": "FAQPage"}')
  .replace('<div id="root"></div>', '<div id="root"><div data-prerendered><!--landing--><h1>Landing headline</h1><!--/landing--></div></div>');

async function call(handler, { method = "GET", id = "abc12345" } = {}) {
  const res = { headers: {}, statusCode: 200, body: "" };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.status = (s) => { res.statusCode = s; return res; };
  res.send = res.json = (b) => { res.body = b; return res; };
  res.end = () => res;
  await handler({ method, query: { id }, headers: { host: "commonplace.pro" }, socket: {} }, res);
  return res;
}
const edgeSeconds = (r) => Number(r.headers["cache-control"].match(/s-maxage=(\d+)/)[1]);
const inDays = (n) => new Date(Date.now() + n * 86400_000).toISOString();

beforeEach(() => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "test");
  vi.resetModules();
  vi.stubGlobal("fetch", async () => ({ ok: true, text: async () => built }));
  deleted = 0;
  row = {
    title: "Words & <i>things</i>",
    quotes: [["Costs $& and <script>alert(1)</script>", "Someone", "Book", 0], { text: "Older row", source: "", category: "" }],
    created_at: inDays(-1),
    expires_at: inDays(29),
  };
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("GET /c/:id without JavaScript", () => {
  it("has the quotes in place of the landing page", async () => {
    const { statusCode, body, headers } = await call(sharePage);
    expect(statusCode).toBe(200);
    expect(body).toContain("<blockquote>Costs $&amp; and &lt;script&gt;alert(1)&lt;/script&gt;</blockquote><figcaption>Someone · Book</figcaption>");
    expect(body).toContain("<blockquote>Older row</blockquote></figure>");
    expect(body).toContain("<h1>Words &amp; &lt;i&gt;things&lt;/i&gt;</h1>");
    expect(body).not.toContain("Landing headline");
    expect(body).not.toContain("FAQPage");
    expect(body).toContain('"@type": "WebSite"');
    expect(body).toContain('src="/src/main.jsx"');
    expect(headers["x-robots-tag"]).toBe("noindex");
  });

  it("caps very large collections", async () => {
    row.quotes = Array.from({ length: 1000 }, () => ["x".repeat(5000), "", "", 0]);
    const { body } = await call(sharePage);
    expect(body.length).toBeLessThan(1_200_000);
    expect(body).toMatch(/\d+ more not shown here/);
  });

  it("isn't cached past the share's expiry", async () => {
    row.expires_at = new Date(Date.now() + 60_000).toISOString();
    const { headers } = await call(sharePage);
    expect(Number(headers["cache-control"].match(/s-maxage=(\d+)/)[1])).toBeLessThanOrEqual(60);
  });

  it("returns 410 for an expired share and 404 for an unknown one", async () => {
    row.expires_at = inDays(-1);
    const expired = await call(sharePage);
    expect(expired.statusCode).toBe(410);
    expect(expired.body).toContain("<h1>Shared collection not found</h1>");
    expect(expired.body).not.toContain("Older row");
    expect(deleted).toBe(1);
    row = null;
    expect((await call(sharePage)).statusCode).toBe(404);
  });

  it("answers HEAD", async () => {
    expect((await call(sharePage, { method: "HEAD" })).statusCode).toBe(200);
  });

  it("still has the quotes when the app shell can't be fetched", async () => {
    // Fresh module, so no template is cached
    const { default: fresh } = await import("../share-page.js");
    vi.stubGlobal("fetch", async () => { throw new Error("down"); });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { body, headers } = await call(fresh);
    expect(body).toContain("Open this shared collection");
    expect(body).toContain("Older row");
    expect(headers["cache-control"]).toBe("public, max-age=0, s-maxage=60");
  });
});

describe("GET /api/share", () => {
  it("returns the collection", async () => {
    const { statusCode, body } = await call(share);
    expect(statusCode).toBe(200);
    expect(body.quotes).toHaveLength(2);
  });

  it("returns 410 once expired", async () => {
    row.expires_at = inDays(-1);
    expect((await call(share)).statusCode).toBe(410);
  });
});

describe("CDN caching", () => {
  it("keeps pages and collections for a day", async () => {
    for (const handler of [sharePage, share]) {
      const { headers } = await call(handler);
      expect(headers["cache-control"]).toBe("public, max-age=0, s-maxage=86400, stale-while-revalidate=86400");
      expect(headers.vary).toBe("Origin");
    }
  });

  it("never keeps a share past its expiry, stale time included", async () => {
    row.expires_at = new Date(Date.now() + 90_000_000).toISOString();
    for (const [i, handler] of [sharePage, share, og].entries()) {
      const { headers } = await call(handler, { id: `expiry0${i}` });
      const [fresh, stale = 0] = ["s-maxage", "stale-while-revalidate"].map(d => Number(headers["cache-control"].match(new RegExp(`${d}=(\\d+)`))?.[1] ?? 0));
      expect(fresh).toBeGreaterThan(0);
      expect(fresh + stale).toBeLessThanOrEqual(90_000);
    }
  });

  it("caches missing, expired and malformed IDs with a status the CDN stores", async () => {
    row = null;
    for (const handler of [sharePage, share, og]) {
      for (const id of ["gone1234", "x"]) {
        const r = await call(handler, { id });
        expect([308, 404]).toContain(r.statusCode);
        expect(edgeSeconds(r)).toBe(86400);
      }
    }
  });

  it("doesn't cache a failed lookup", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await call(sharePage)).headers["cache-control"]).toBe("no-store");
  });

  it("renders a card once, and not at all for HEAD", async () => {
    const head = await call(og, { method: "HEAD", id: "card1234" });
    expect(head.statusCode).toBe(200);
    expect(head.headers["content-type"]).toBe("image/png");
    expect(head.body).toBeUndefined();
    const first = await call(og, { id: "card1234" });
    expect(first.body.length).toBeGreaterThan(1000);
    expect(edgeSeconds(first)).toBeGreaterThan(28 * 86400);
    expect((await call(og, { id: "card1234" })).body).toBe(first.body);
  });
});
