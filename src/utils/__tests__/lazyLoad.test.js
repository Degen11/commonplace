import { describe, it, expect, vi, afterEach } from "vitest";
import { importWithRetry, isChunkLoadError, withDeadline } from "../lazyLoad";
import { normalizeUrl } from "../urlImport";

afterEach(() => vi.useRealTimers());

describe("importWithRetry", () => {
  it("tries again before giving up", async () => {
    vi.useFakeTimers();
    const load = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue("module");
    const p = importWithRetry(load);
    await vi.runAllTimersAsync();
    expect(await p).toBe("module");

    const broken = vi.fn().mockRejectedValue(new Error("gone"));
    const q = expect(importWithRetry(broken)).rejects.toThrow("gone");
    await vi.runAllTimersAsync();
    await q;
    expect(broken).toHaveBeenCalledTimes(3);
  });
});

describe("withDeadline", () => {
  it("passes a result through, and rejects when it's late", async () => {
    expect(await withDeadline(Promise.resolve(1), 50)).toBe(1);
    await expect(withDeadline(new Promise(() => {}), 5)).rejects.toMatchObject({ name: "TimeoutError" });
  });
});

it("isChunkLoadError knows each browser's wording", () => {
  for (const m of ["Failed to fetch dynamically imported module: /a.js", "error loading dynamically imported module", "Importing a module script failed."]) {
    expect(isChunkLoadError(new Error(m))).toBe(true);
  }
  expect(isChunkLoadError(new TypeError("x is undefined"))).toBe(false);
  expect(isChunkLoadError(null)).toBe(false);
});

it("normalizeUrl adds https:// only when it's missing", () => {
  expect(normalizeUrl(" example.com/q ")).toBe("https://example.com/q");
  expect(normalizeUrl("http://example.com")).toBe("http://example.com");
});
