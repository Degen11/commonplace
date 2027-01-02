// @vitest-environment jsdom
// Ways a library used to lose or resurrect things: cloud merges, other tabs,
// closing the page too soon, and backups.
import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { useQuotesStore } from "../quotesStore";
import { LS_QUOTES, LS_CATS, LS_COLLECTIONS, LS_DELETED_IDS } from "../../config";

const q = (id, over = {}) => ({ id, text: `Text ${id}`, source: "S", category: "Book", confidence: "high", favorite: false, updatedAt: 1, ...over });
const col = (id, over = {}) => ({ id, name: id, quoteIds: [], createdAt: 1, ...over });
const store = () => useQuotesStore.getState();
const fromOtherTab = (key, value) => window.dispatchEvent(new StorageEvent("storage", { key, newValue: value === null ? null : JSON.stringify(value) }));

beforeEach(() => {
  localStorage.clear();
  useQuotesStore.setState({
    quotes: [], customCats: [], collections: [], _deletedIds: [], initialLoading: false,
    isSharedView: false, sharedLink: { status: "idle" }, activeCollectionId: null,
  });
});
afterEach(() => { vi.useRealTimers(); });

describe("collections from the cloud", () => {
  it("copes with copies saved without their contents", () => {
    store().handleCloudData([], [], [{ id: "c", name: "C" }]);
    expect(store().collections).toEqual([{ id: "c", name: "C", quoteIds: [] }]);
  });

  it("keeps the newer version of a collection", () => {
    useQuotesStore.setState({ collections: [col("a", { updatedAt: 5, name: "Mine" }), col("b", { updatedAt: 5 })] });
    store().handleCloudData([], [], [col("a", { updatedAt: 3, name: "Old" }), col("b", { updatedAt: 9, name: "Newer" })]);
    expect(store().collections.map(c => c.name)).toEqual(["Mine", "Newer"]);
  });

  it("adds to collections made before the first load finished", () => {
    useQuotesStore.setState({ initialLoading: true, collections: [col("mine")], customCats: ["Mine"] });
    store().handleCloudData([q("a")], ["Theirs"], [col("theirs")]);
    expect(store().collections.map(c => c.id)).toEqual(["mine", "theirs"]);
    expect(store().customCats).toEqual(["Mine", "Theirs"]);
  });

  it("doesn't bring back a deleted collection, until Undo does", () => {
    useQuotesStore.setState({ collections: [col("c", { name: "C" })] });
    store().deleteCollection("c");
    store().handleCloudData([], [], [col("c")]);
    expect(store().collections).toEqual([]);

    store().restoreCollection(col("c"));
    expect(store()._deletedIds).toEqual([]);
    expect(store().collections[0].updatedAt).toBeGreaterThan(1);
  });
});

describe("collection changes", () => {
  it("marks every kind of change as newer", () => {
    const change = (fn) => {
      useQuotesStore.setState({ collections: [col("c", { quoteIds: ["a"] })] });
      fn();
      return store().collections[0].updatedAt;
    };
    expect(change(() => store().addToCollection("c", ["b"]))).toBeGreaterThan(1);
    expect(change(() => store().removeFromCollection("c", ["a"]))).toBeGreaterThan(1);
    expect(change(() => store().renameCollection("c", "New"))).toBeGreaterThan(1);
    expect(change(() => store().updateCollectionIcon("c", "star"))).toBeGreaterThan(1);
    expect(change(() => store().cleanCollectionRefs(["a"]))).toBeGreaterThan(1);
  });

  it("won't rename one collection to another's name", () => {
    useQuotesStore.setState({ collections: [col("a", { name: "Stoics" }), col("b", { name: "Films" })] });
    expect(store().renameCollection("b", "stoics")).toMatchObject({ error: "duplicate" });
    expect(store().renameCollection("b", "  ")).toMatchObject({ error: "invalid" });
    expect(store().collections[1].name).toBe("Films");
    // Changing only the capitals of its own name is fine
    store().renameCollection("a", "STOICS");
    expect(store().collections[0].name).toBe("STOICS");
  });
});

describe("other tabs", () => {
  it("keeps a quote whose deletion was undone after another tab heard about it", () => {
    useQuotesStore.setState({ quotes: [q("a", { updatedAt: 1 })] });
    fromOtherTab(LS_DELETED_IDS, [{ id: "a", deletedAt: 5 }]);
    expect(store().quotes).toEqual([]);
    fromOtherTab(LS_QUOTES, [q("a", { updatedAt: 9 })]);
    expect(store().quotes.map(x => x.id)).toEqual(["a"]);
  });

  it("applies a second deletion of the same quote", () => {
    useQuotesStore.setState({ quotes: [q("a", { updatedAt: 9 })], _deletedIds: [{ id: "a", deletedAt: 5 }] });
    fromOtherTab(LS_DELETED_IDS, [{ id: "a", deletedAt: 12 }]);
    expect(store().quotes).toEqual([]);
  });

  it("removes a collection deleted in another tab, and leaves it if it was open", () => {
    useQuotesStore.setState({ collections: [col("c")], activeCollectionId: "c" });
    fromOtherTab(LS_DELETED_IDS, [{ id: "c", deletedAt: 5 }]);
    expect(store()).toMatchObject({ collections: [], activeCollectionId: null });
  });

  it("doesn't answer an identical copy with a write of its own", () => {
    useQuotesStore.setState({ quotes: [q("a")], collections: [col("c")] });
    const { quotes, collections } = store();
    fromOtherTab(LS_QUOTES, [q("a")]);
    fromOtherTab(LS_COLLECTIONS, [col("c")]);
    expect(store().quotes).toBe(quotes);
    expect(store().collections).toBe(collections);
  });

  it("doesn't mix the visitor's own quotes into a shared collection", () => {
    useQuotesStore.setState({ quotes: [q("shared")], isSharedView: true });
    fromOtherTab(LS_QUOTES, [q("own")]);
    fromOtherTab(LS_CATS, ["Own"]);
    expect(store().quotes.map(x => x.id)).toEqual(["shared"]);
    expect(store().customCats).toEqual([]);
  });
});

describe("saving", () => {
  it("saves straight away when the page is closing", () => {
    vi.useFakeTimers();
    store().setQuotes([q("a")]);
    expect(localStorage.getItem(LS_QUOTES)).toBeNull();
    window.dispatchEvent(new Event("pagehide"));
    expect(JSON.parse(localStorage.getItem(LS_QUOTES)).map(x => x.id)).toEqual(["a"]);
  });

  it("keeps custom categories when the last quote is deleted", () => {
    vi.useFakeTimers();
    useQuotesStore.setState({ quotes: [q("a")], customCats: ["Recipes"] });
    store().setQuotes([]);
    vi.runAllTimers();
    expect(localStorage.getItem(LS_QUOTES)).toBeNull();
    expect(JSON.parse(localStorage.getItem(LS_CATS))).toEqual(["Recipes"]);
  });
});

describe("restoreBackup", () => {
  const backup = {
    quotes: [q("a", { favorite: true, category: "Recipes" }), q("b", { text: "Same words!" })],
    collections: [{ id: "c", name: "Keepers", quoteIds: ["a", "b", "gone"], icon: "star" }],
  };

  it("brings back quotes, favorites, categories and collections", () => {
    useQuotesStore.setState({ _deletedIds: [{ id: "a", deletedAt: Date.now() }] });
    expect(store().restoreBackup(backup)).toEqual({ added: 2, collections: 1 });
    expect(store().quotes[0]).toMatchObject({ id: "a", favorite: true, source: "S", category: "Recipes" });
    expect(store().customCats).toEqual(["Recipes"]);
    expect(store().collections[0]).toMatchObject({ id: "c", icon: "star", quoteIds: ["a", "b"] });
    expect(store()._deletedIds).toEqual([]);
  });

  it("leaves what's already here alone, matching by text too", () => {
    const mine = [q("a", { source: "My edit" }), q("other", { text: "same words" })];
    useQuotesStore.setState({ quotes: mine });
    expect(store().restoreBackup(backup)).toEqual({ added: 0, collections: 1 });
    expect(store().quotes).toBe(mine);
    expect(store().collections[0].quoteIds).toEqual(["a", "other"]);
    expect(store().restoreBackup(backup)).toEqual({ added: 0, collections: 0 });
  });
});
