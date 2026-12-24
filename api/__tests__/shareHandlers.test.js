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
    const { body } = await call(fresh);
    expect(body).toContain("Open this shared collection");
    expect(body).toContain("Older row");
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
