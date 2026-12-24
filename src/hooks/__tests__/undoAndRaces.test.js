// @vitest-environment jsdom
// Undo has to outlast a sync, and an answer that arrives late must not undo
// what someone did in the meantime. Uses real state, so these see what a person would.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useState } from "react";
import { renderHook, act } from "@testing-library/react";

vi.mock("../../data/localQuotes", () => ({ default: [], localLookup: () => null }));

import useQuoteActions from "../useQuoteActions";
import useEditState from "../useEditState";
import { DEFAULT_CATEGORIES } from "../../data/constants";
import { DELETE_ANIM_MS } from "../../config";

const q = (id, over = {}) => ({ id, text: `Text ${id}`, source: "Old", category: "Book", confidence: "low", favorite: false, updatedAt: 1, ...over });

function setup(initial, over = {}) {
  const fns = {
    showToast: vi.fn(), identifyBatch: vi.fn(), trackDeletion: vi.fn(), untrackDeletion: vi.fn(),
    cleanCollectionRefs: vi.fn(), addToCollection: vi.fn(), collections: [], ...over,
  };
  const hook = renderHook(() => {
    const [quotes, setQuotes] = useState(initial);
    const actions = useQuoteActions({ quotes, setQuotes, allCats: DEFAULT_CATEGORIES, ...fns });
    const edit = useEditState({ quotes, setQuotes, filtered: quotes, filterKey: "k", ...fns });
    return { quotes, setQuotes, actions, edit };
  });
  const now = () => hook.result.current;
  const undo = (n = 0) => act(async () => { fns.showToast.mock.calls.filter(c => c[1] === "Undo")[n][2](); });
  return { now, undo, ...fns };
}
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); });
afterEach(() => { vi.useRealTimers(); });

describe("deleting one quote", () => {
  it("counts a double press as one delete, and Undo brings back one quote", async () => {
    const { now, undo, showToast } = setup([q("a"), q("b")]);
    act(() => { now().actions.handleDelete("b"); now().actions.handleDelete("b"); });
    await act(async () => { await vi.advanceTimersByTimeAsync(DELETE_ANIM_MS + 10); });
    expect(now().quotes.map(x => x.id)).toEqual(["a"]);
    expect(showToast).toHaveBeenCalledTimes(1);
    await undo(); await undo();
    expect(now().quotes.map(x => x.id)).toEqual(["a", "b"]);
    expect(now().quotes[1].updatedAt).toBeGreaterThan(1);
  });

  it("does nothing if the quote went away during the fade-out", async () => {
    const { now, showToast, trackDeletion } = setup([q("a"), q("b")]);
    act(() => { now().actions.handleDelete("b"); now().setQuotes([q("a")]); });
    await act(async () => { await vi.advanceTimersByTimeAsync(DELETE_ANIM_MS + 10); });
    expect(now().quotes.map(x => x.id)).toEqual(["a"]);
    expect(trackDeletion).not.toHaveBeenCalled();
    expect(showToast).not.toHaveBeenCalled();
  });
});

describe("bulk changes", () => {
  it("restores deleted quotes in place, as newer than their deletion", async () => {
    const { now, undo } = setup([q("a"), q("b"), q("c")]);
    act(() => { now().edit.setSelected(new Set(["a", "c"])); });
    act(() => { now().edit.bulkDel(); });
    expect(now().quotes.map(x => x.id)).toEqual(["b"]);
    await undo();
    expect(now().quotes.map(x => x.id)).toEqual(["a", "b", "c"]);
    expect(now().quotes[0].updatedAt).toBeGreaterThan(1);
  });

  it("undoing a bulk edit keeps a favorite given since", async () => {
    const { now, undo } = setup([q("a"), q("b")]);
    act(() => { now().edit.setSelected(new Set(["a"])); });
    act(() => { now().edit.applyBulk({ source: "Typo" }); });
    act(() => { now().setQuotes(p => p.map(x => ({ ...x, favorite: true }))); });
    await undo();
    expect(now().quotes[0]).toMatchObject({ source: "Old", confidence: "low", favorite: true });
    expect(now().quotes[0].updatedAt).toBeGreaterThan(1);
  });
});

describe("re-identify answers that arrive late", () => {
  const answer = [{ i: 0, source: "AI", category: "Film", confidence: "high" }];

  it("applies normally, and Undo is newer than the change it undoes", async () => {
    const { now, undo } = setup([q("a")], { identifyBatch: vi.fn(async () => answer) });
    await act(async () => { await now().actions.reIdentify(now().quotes[0]); });
    expect(now().quotes[0].source).toBe("AI");
    await undo();
    expect(now().quotes[0]).toMatchObject({ source: "Old", category: "Book", confidence: "low" });
    expect(now().quotes[0].updatedAt).toBeGreaterThan(1);
  });

  it("doesn't overwrite an edit made in the meantime", async () => {
    const reply = deferred();
    const { now, showToast } = setup([q("a")], { identifyBatch: vi.fn(() => reply.promise) });
    let running;
    await act(async () => { running = now().actions.reIdentify(now().quotes[0]); await Promise.resolve(); });
    act(() => { now().edit.saveEdit("a", "Text a", "Typed by hand", "Book"); });
    await act(async () => { reply.resolve(answer); await running; });
    expect(now().quotes[0].source).toBe("Typed by hand");
    expect(showToast.mock.calls[0][0]).toMatch(/your version was kept/);
  });

  it("says nothing about a quote that has been deleted", async () => {
    const reply = deferred();
    const { now, showToast } = setup([q("a")], { identifyBatch: vi.fn(() => reply.promise) });
    let running;
    await act(async () => { running = now().actions.reIdentify(now().quotes[0]); await Promise.resolve(); });
    act(() => { now().setQuotes([]); });
    await act(async () => { reply.resolve(answer); await running; });
    expect(now().quotes).toEqual([]);
    expect(showToast).not.toHaveBeenCalled();
  });

  it("leaves edited quotes out of a bulk run", async () => {
    const reply = deferred();
    const { now, undo } = setup([q("a"), q("b")], { identifyBatch: vi.fn(() => reply.promise) });
    let running;
    await act(async () => { running = now().actions.batchReIdentify(new Set(["a", "b"])); await Promise.resolve(); });
    act(() => { now().edit.saveEdit("a", "Text a", "Typed by hand", "Book"); });
    await act(async () => { reply.resolve([...answer, { ...answer[0], i: 1 }]); await running; });
    expect(now().quotes.map(x => x.source)).toEqual(["Typed by hand", "AI"]);
    await undo();
    expect(now().quotes.map(x => x.source)).toEqual(["Typed by hand", "Old"]);
  });
});
