// @vitest-environment jsdom
// What happens when the pipeline can't finish: failed entries are saved and
// fixed in place, stopping keeps the text, and nothing waits forever.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useState } from "react";
import { renderHook, act } from "@testing-library/react";

const db = vi.hoisted(() => ({ localLookup: vi.fn(() => null) }));
vi.mock("../../data/localQuotes", () => ({ default: [], localLookup: db.localLookup }));

import useProcessing from "../useProcessing";
import { DEFAULT_CATEGORIES } from "../../data/constants";
import { LOOKUP_TIMEOUT_MS } from "../../config";

const TWO = "The sea keeps its own calendar\nMountains answer nobody twice";

const json = (body, status = 200) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
const hang = (_url, opts) => new Promise((_, reject) => {
  opts.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
});
const identified = ({ items }) => json({ results: items.map((_, i) => ({ i, source: "Someone", category: "Book", confidence: "high" })) });

let api;
let originalFetch;
beforeEach(() => {
  vi.useFakeTimers();
  originalFetch = globalThis.fetch;
  db.localLookup.mockReset().mockReturnValue(null);
  api = { lookup: () => json({ results: [] }), identify: identified, identifyCalls: 0 };
  globalThis.fetch = vi.fn((url, opts) => {
    if (url === "/api/lookup") return api.lookup(url, opts);
    api.identifyCalls++;
    return api.identify(JSON.parse(opts.body), opts);
  });
});
afterEach(() => {
  vi.useRealTimers();
  globalThis.fetch = originalFetch;
});

function setup(initial = []) {
  const showToast = vi.fn();
  const { result } = renderHook(() => {
    const [quotes, setQuotes] = useState(initial);
    const [phase, goPhase] = useState("input");
    return { quotes, setQuotes, phase, ...useProcessing({ quotes, setQuotes, allCats: DEFAULT_CATEGORIES, goPhase, showToast }) };
  });
  return { result, showToast };
}

const run = async (result, ...args) => {
  await act(async () => { result.current.processEntries(...args); await vi.advanceTimersByTimeAsync(5000); });
};

describe("useProcessing — retrying failed entries", () => {
  it("fills in the saved quotes instead of adding them again", async () => {
    api.identify = () => json({ error: "Down" }, 502);
    const { result } = setup();
    await run(result, TWO);
    expect(result.current.quotes.map(q => q.source)).toEqual(["Unknown source", "Unknown source"]);
    expect(result.current.failedEntries).toHaveLength(2);
    expect(result.current.stats.failed).toBe(2);

    api.identify = identified;
    const ids = result.current.quotes.map(q => q.id);
    let fixed;
    await act(async () => { fixed = await result.current.retryFailed(); });

    expect(fixed).toBe(2);
    expect(result.current.quotes.map(q => q.id)).toEqual(ids);
    expect(result.current.quotes.map(q => q.source)).toEqual(["Someone", "Someone"]);
    expect(result.current.apiError).toBeNull();
    expect(result.current.failedEntries).toEqual([]);
    expect(result.current.stats).toMatchObject({ failed: 0, api: 2 });
  });

  it("keeps the error and the retry when it fails again", async () => {
    api.identify = () => json({ error: "Down" }, 502);
    const { result } = setup();
    await run(result, TWO);
    await act(async () => { result.current.retryFailed(); });
    expect(result.current.isRetrying).toBe(false);
    expect(result.current.failedEntries).toHaveLength(2);
    expect(result.current.apiError).toMatch(/2 entries affected/);
  });

  it("leaves quotes alone that were deleted or fixed by hand since", async () => {
    api.identify = () => json({ error: "Down" }, 502);
    const { result } = setup();
    await run(result, TWO);
    act(() => { result.current.setQuotes(prev => [{ ...prev[0], source: "Mum" }]); });
    api.identify = identified;
    api.identifyCalls = 0;
    await act(async () => { await result.current.retryFailed(); });
    expect(api.identifyCalls).toBe(0);
    expect(result.current.quotes.map(q => q.source)).toEqual(["Mum"]);
    expect(result.current.failedEntries).toEqual([]);
  });

  it("counts entries the AI left out of its answer as not identified", async () => {
    api.identify = () => json({ results: [{ i: 0, source: "Someone", category: "Book", confidence: "high" }] });
    const { result } = setup();
    await run(result, TWO);
    expect(result.current.stats).toMatchObject({ api: 1, failed: 1 });
    expect(result.current.failedEntries.map(e => e.text)).toEqual(["Mountains answer nobody twice"]);
    expect(result.current.apiError).toMatch(/1 entry affected/);
  });
});

describe("useProcessing — stopping", () => {
  it("in append mode, keeps what was found and offers to save the rest", async () => {
    db.localLookup.mockImplementation(t => t.startsWith("The sea") ? { source: "Sailor", category: "Book", confidence: "high" } : null);
    api.identify = (_body, opts) => hang(null, opts);
    const { result } = setup([{ id: "old", text: "Already here", source: "Me", category: "Book" }]);
    await act(async () => { result.current.processEntries(TWO, true); await vi.advanceTimersByTimeAsync(0); });

    let stopped;
    await act(async () => { stopped = result.current.cancelProcessing(); });
    expect(stopped).toMatchObject({ saved: 1, left: 1, toResults: true });
    expect(result.current.phase).toBe("results");
    // Keeps the real confidence, not a blanket "medium"
    expect(result.current.quotes.map(q => [q.source, q.confidence])).toEqual([["Me", undefined], ["Sailor", "high"]]);

    act(() => { stopped.addRest(); });
    expect(result.current.quotes.at(-1).text).toBe("Mountains answer nobody twice");
  });

  it("goes back to the paste box when there's nothing to show", async () => {
    api.lookup = hang;
    const { result } = setup();
    await act(async () => { result.current.processEntries(TWO); await vi.advanceTimersByTimeAsync(0); });
    await act(async () => { expect(result.current.cancelProcessing()).toMatchObject({ saved: 0, toResults: false }); });
    expect(result.current.phase).toBe("input");
  });
});

describe("useProcessing — never stuck", () => {
  it("moves on to the AI when the online lookup hangs", async () => {
    api.lookup = hang;
    const { result } = setup();
    await act(async () => { result.current.processEntries(TWO); await vi.advanceTimersByTimeAsync(LOOKUP_TIMEOUT_MS - 1000); });
    expect(result.current.quotes).toEqual([]);
    expect(result.current.progress).toMatchObject({ total: 2, done: 0 });
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
    expect(result.current.quotes.map(q => q.source)).toEqual(["Someone", "Someone"]);
    expect(result.current.phase).toBe("results");
  });

  it("saves the entries even if the pipeline itself breaks", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.localLookup.mockImplementation(() => { throw new Error("boom"); });
    const { result } = setup();
    await run(result, TWO);
    expect(result.current.quotes).toHaveLength(2);
    expect(result.current.failedEntries).toHaveLength(2);
    expect(result.current.phase).toBe("results");
  });

  it("adding only duplicates says so instead of running an empty job", async () => {
    const { result, showToast } = setup([{ id: "a", text: "The sea keeps its own calendar", source: "Me", category: "Book" }]);
    await act(async () => { await result.current.processEntries("The sea keeps its own calendar", true); });
    await act(async () => { await result.current.handleDupesContinue(); });
    expect(result.current.phase).toBe("input");
    expect(result.current.isProcessing).toBe(false);
    expect(showToast).toHaveBeenCalledWith("Nothing new to add. 1 duplicate skipped.");
  });
});

describe("big jobs", () => {
  it("looks everything up online in groups the server accepts, and matches answers to the right entry", async () => {
    const sizes = [];
    globalThis.fetch = vi.fn(async (url, opts) => {
      const body = JSON.parse(opts.body);
      if (url === "/api/lookup") {
        sizes.push(body.quotes.length);
        if (body.quotes.length > 20) return { ok: false, status: 400, json: async () => ({ error: "too many" }) };
        return { ok: true, json: async () => ({ results: body.quotes.map((x, i) => ({ i, found: true, source: `src ${x.text}`, category: "Book", confidence: "high" })) }) };
      }
      throw new Error("the AI shouldn't be needed");
    });
    const words = Array.from({ length: 45 }, (_, i) => `alpha${i} bravo${i} charlie${i}`);
    const { result } = renderHook(() => {
      const [quotes, setQuotes] = useState([]);
      return { quotes, processing: useProcessing({ quotes, setQuotes, allCats: DEFAULT_CATEGORIES, goPhase: vi.fn(), showToast: vi.fn() }) };
    });
    await act(async () => { await result.current.processing.processEntries(words.join("\n")); });
    expect(sizes.sort((a, b) => a - b)).toEqual([5, 20, 20]);
    expect(result.current.quotes.map(q => q.source)).toEqual(words.map(w => `src ${w}`));
  });

  it("adds to quotes that arrived from the cloud while it ran", async () => {
    let arrive;
    globalThis.fetch = vi.fn(async (url) => {
      if (url === "/api/lookup") { arrive(); return { ok: true, json: async () => ({ results: [{ i: 0, found: true, source: "S", category: "Book", confidence: "high" }] }) }; }
      throw new Error("no");
    });
    const { result } = renderHook(() => {
      const [quotes, setQuotes] = useState([]);
      arrive = () => act(() => setQuotes([{ id: "cloud", text: "From the cloud", source: "C", category: "Book" }]));
      return { quotes, processing: useProcessing({ quotes, setQuotes, allCats: DEFAULT_CATEGORIES, goPhase: vi.fn(), showToast: vi.fn() }) };
    });
    await act(async () => { await result.current.processing.processEntries("Something typed here"); });
    expect(result.current.quotes.map(q => q.text)).toEqual(["From the cloud", "Something typed here"]);
  });
});
