// ── Zustand store for quotes, collections, and sync state ──
// Replaces QuotesContext's React Context + useState + useRef patterns.
//
// Key benefits over the old Context:
// - Selective re-renders: components subscribe to individual slices
// - No stale closures: getState() always returns current values
// - Built-in persist middleware replaces manual localStorage debounce
// - No Provider wrapper needed

import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";
import { REORDERABLE_COLS, DEFAULT_CATEGORIES, UNKNOWN_SOURCE, FALLBACK_CATEGORY, sanitizeName } from "../data/constants";
import { generateId } from "../utils/uuid";
import { mergeByTimestamp, mergeTombstones, withoutDeleted, collectionStamp, touch } from "../utils/sync";
import { normalize } from "../utils/normalize";
import {
  TOMBSTONE_TTL_MS, STORAGE_WARN_BYTES,
  MAX_QUOTE_TEXT_LENGTH, MAX_SOURCE_LENGTH, MAX_CATEGORY_LENGTH,
  LS_QUOTES, LS_CATS, LS_COL_ORDER, LS_DELETED_IDS, LS_COLLECTIONS, LS_DEVICE_ID,
  PERSIST_DEBOUNCE_MS,
  SHARE_HASH_PREFIX, PUBLIC_HASH_PREFIX,
} from "../config";
import { loadFromStorage, loadString, saveToStorage, saveString, removeFromStorage } from "../utils/storage";
import { isPublicSharePath } from "../utils/shareLinks";

// ── Helpers ──

export function isShareHash() {
  if (typeof window === "undefined") return false;
  const hash = window.location.hash.slice(1);
  return hash.startsWith(SHARE_HASH_PREFIX) || hash.startsWith(PUBLIC_HASH_PREFIX) || isPublicSharePath();
}

// Sorting and grouping expect a source and category on every quote
const cleanQuotes = (list) => list
  .filter(q => q && typeof q.id === 'string' && typeof q.text === 'string')
  .map(q => (typeof q.source === "string" && typeof q.category === "string" ? q : {
    ...q,
    source: typeof q.source === "string" ? q.source : UNKNOWN_SOURCE,
    category: typeof q.category === "string" ? q.category : FALLBACK_CATEGORY,
  }));

function loadSavedQuotes() {
  return cleanQuotes(loadFromStorage(LS_QUOTES, a => Array.isArray(a) && a.length > 0));
}

// Everything that reads a collection expects a list of quote IDs. Copies backed
// up by older versions don't have one, and storage can hold anything.
const cleanCollections = (list) => (Array.isArray(list) ? list : [])
  .filter(c => c && typeof c.id === "string" && typeof c.name === "string")
  .map(c => (Array.isArray(c.quoteIds) ? c : { ...c, quoteIds: [] }));

function loadDeletedIds() {
  const now = Date.now();
  return loadFromStorage(LS_DELETED_IDS, Array.isArray)
    .filter(e => e && typeof e.deletedAt === 'number' && now - e.deletedAt < TOMBSTONE_TTL_MS);
}

// ── Debounced localStorage persistence ──
// Zustand's built-in persist middleware serializes the entire store.
// We need fine-grained control: persist only specific keys, debounced,
// and skip writes for shared views. This custom subscriber handles it.

let persistTimer = null;

function schedulePersist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(persistNow, PERSIST_DEBOUNCE_MS);
}

function persistNow() {
  clearTimeout(persistTimer);
  persistTimer = null;
  const state = useQuotesStore.getState();
  if (state.isSharedView) return;
  if (state.quotes.length === 0) {
    // Clear stored quotes so they don't resurrect on next load
    removeFromStorage(LS_QUOTES);
    if (state.customCats.length > 0) saveToStorage(LS_CATS, state.customCats);
    else removeFromStorage(LS_CATS);
    return;
  }
  // Pre-serialize (rather than saveToStorage) so the size check and the
  // written value share one stringify pass
  const quotesJson = JSON.stringify(state.quotes);
  const catsJson = JSON.stringify(state.customCats);

  // Warn if approaching localStorage limits
  if (quotesJson.length + catsJson.length > STORAGE_WARN_BYTES) {
    useQuotesStore.setState({ _storageLimitHit: true });
  }

  const saved = saveString(LS_QUOTES, quotesJson) && saveString(LS_CATS, catsJson);
  if (useQuotesStore.getState().storageFull === saved) useQuotesStore.setState({ storageFull: !saved });
}

// ── Store ──

export const useQuotesStore = create(
  subscribeWithSelector((set, get) => ({
    // ── Core data ──
    quotes: isShareHash() ? [] : loadSavedQuotes(),
    customCats: isShareHash() ? [] : loadFromStorage(LS_CATS),
    columnOrder: loadFromStorage(
      LS_COL_ORDER,
      p => Array.isArray(p) && p.length === REORDERABLE_COLS.length && REORDERABLE_COLS.every(c => p.includes(c)),
      () => [...REORDERABLE_COLS],
    ),
    collections: cleanCollections(loadFromStorage(LS_COLLECTIONS)),
    activeCollectionId: null,

    // ── Shared view state ──
    isSharedView: false,
    // Opening a shared link: "loading" until its quotes arrive, "failed" (with a
    // reason) if they don't, "idle" when there's no link or it has opened
    sharedLink: { status: isShareHash() ? "loading" : "idle" },

    // ── Sync state (managed by TanStack Query, exposed here for UI) ──
    syncStatus: "idle",
    lastSynced: null,
    // "Restoring from cloud…" only makes sense if this browser has synced
    // before, i.e. it already had a device ID when the page loaded. A first
    // visit has nothing to restore, so it skips the banner: no pop-in/pop-out
    // layout shift, and the prerendered landing page doesn't ship it. (This
    // module always evaluates before useSync creates the ID, since useSync
    // imports it.)
    initialLoading: !!loadString(LS_DEVICE_ID),

    // The first cloud pull failed, so quotes saved elsewhere may be missing here
    restoreFailed: false,

    // ── Deletion tombstones ──
    _deletedIds: loadDeletedIds(),
    _storageLimitHit: false,
    // The last write to this browser's storage was refused (out of space)
    storageFull: false,

    // ── Quote setters ──
    // Accepts either a new array or a functional updater (prev => next),
    // matching React's setState API so existing hooks work unchanged.
    setQuotes: (updater) => {
      set(state => {
        const next = typeof updater === "function" ? updater(state.quotes) : updater;
        return { quotes: next };
      });
    },

    setCustomCats: (updater) => {
      set(state => {
        const next = typeof updater === "function" ? updater(state.customCats) : updater;
        return { customCats: next };
      });
    },

    setColumnOrder: (updater) => {
      set(state => {
        const next = typeof updater === "function" ? updater(state.columnOrder) : updater;
        saveToStorage(LS_COL_ORDER, next);
        return { columnOrder: next };
      });
    },

    setActiveCollectionId: (updater) => {
      set(state => {
        const next = typeof updater === "function" ? updater(state.activeCollectionId) : updater;
        return { activeCollectionId: next };
      });
    },

    // One update, not two: quotes that arrive before the flag is set get saved
    // over the visitor's own library
    showShared: (quotes) => set({ isSharedView: true, quotes }),
    setSharedLink: (sharedLink) => set({ sharedLink }),
    retrySharedLink: () => {},

    // "Make it yours": add the shared quotes to this browser's own library,
    // which a shared view leaves untouched in storage. Ones already saved are
    // skipped. Returns how many were added.
    adoptShared: () => {
      const own = loadSavedQuotes();
      const ownTexts = new Set(own.map(q => normalize(q.text)));
      const added = get().quotes.filter(q => !ownTexts.has(normalize(q.text)));
      const ownCats = loadFromStorage(LS_CATS);
      set(state => ({
        isSharedView: false,
        quotes: [...own, ...added],
        customCats: [...new Set([...ownCats, ...state.customCats])],
      }));
      return added.length;
    },

    /**
     * Put a JSON backup back. Adds what's missing and leaves what's here alone:
     * a quote already in the library (same ID or same text) keeps its current
     * version, and collections point at whichever copy is in the library.
     */
    restoreBackup: (backup) => {
      const { quotes, collections, customCats } = get();
      const idByText = new Map(quotes.map(q => [normalize(q.text), q.id]));
      const libraryId = new Map(quotes.map(q => [q.id, q.id])); // backup ID → library ID
      const added = [];
      for (const q of cleanQuotes(backup.quotes)) {
        if (libraryId.has(q.id)) continue;
        const key = normalize(q.text);
        const existing = key && idByText.get(key);
        libraryId.set(q.id, existing || q.id);
        if (existing) continue;
        if (key) idByText.set(key, q.id);
        added.push(touch({ ...q, source: q.source || UNKNOWN_SOURCE, category: q.category || FALLBACK_CATEGORY }));
      }

      let restored = 0;
      const nextCollections = [...collections];
      for (const c of cleanCollections(backup.collections)) {
        const quoteIds = [...new Set(c.quoteIds.map(id => libraryId.get(id)).filter(Boolean))];
        const at = nextCollections.findIndex(x => x.id === c.id || x.name.toLowerCase() === c.name.toLowerCase());
        if (at < 0) {
          nextCollections.push(touch({ createdAt: Date.now(), ...c, quoteIds }));
          restored++;
          continue;
        }
        const missing = quoteIds.filter(id => !nextCollections[at].quoteIds.includes(id));
        if (missing.length === 0) continue;
        nextCollections[at] = touch({ ...nextCollections[at], quoteIds: [...nextCollections[at].quoteIds, ...missing] });
        restored++;
      }

      const knownCats = new Set([...DEFAULT_CATEGORIES, ...customCats]);
      const newCats = [...new Set(added.map(q => q.category))].filter(c => !knownCats.has(c));
      if (added.length > 0) set({ quotes: [...quotes, ...added] });
      if (newCats.length > 0) set({ customCats: [...customCats, ...newCats] });
      if (restored > 0) set({ collections: nextCollections });
      get().untrackDeletion([...added, ...nextCollections].map(x => x.id));
      return { added: added.length, collections: restored };
    },

    // ── Sync state setters (called by TanStack Query hooks) ──
    setSyncStatus: (status) => set({ syncStatus: status }),
    setLastSynced: (date) => set({ lastSynced: date }),
    setInitialLoading: (v) => set({ initialLoading: v }),
    setRestoreFailed: (v) => set({ restoreFailed: v }),
    retryRestore: () => {},

    // ── Sync action (set by useSync, consumed by UI) ──
    manualPush: () => {},
    setManualPush: (fn) => set({ manualPush: fn }),

    // ── Deletion tombstones ──
    trackDeletion: (quoteIds) => {
      const now = Date.now();
      const newEntries = quoteIds.map(id => ({ id, deletedAt: now }));
      set(state => {
        const next = mergeTombstones(state._deletedIds, newEntries);
        saveToStorage(LS_DELETED_IDS, next);
        return { _deletedIds: next };
      });
    },

    untrackDeletion: (quoteIds) => {
      const idSet = new Set(quoteIds);
      set(state => {
        const next = state._deletedIds.filter(e => !idSet.has(e.id));
        saveToStorage(LS_DELETED_IDS, next);
        return { _deletedIds: next };
      });
    },

    getDeletedIds: () => get()._deletedIds,

    // ── Cloud sync merge ──
    handleCloudData: (cloudQuotes, cloudCats, cloudCollections) => {
      const state = get();

      // Filter out what was deleted here from incoming cloud data
      const filteredCloudQuotes = withoutDeleted(cleanQuotes(cloudQuotes || []), state._deletedIds);
      const filteredCollections = withoutDeleted(cleanCollections(cloudCollections), state._deletedIds, collectionStamp);

      // First load — no local data
      if (state.initialLoading && state.quotes.length === 0) {
        const updates = {
          quotes: filteredCloudQuotes,
          customCats: [...new Set([...state.customCats, ...(cloudCats || [])])],
          // The subscriber below saves these
          collections: mergeByTimestamp(state.collections, filteredCollections, collectionStamp),
          initialLoading: false,
        };
        set(updates);
        saveToStorage(LS_QUOTES, updates.quotes);
        saveToStorage(LS_CATS, updates.customCats);
        return;
      }

      // Returning user — merge
      set(state => {
        const updates = {};
        if (filteredCloudQuotes.length > 0) {
          updates.quotes = mergeByTimestamp(state.quotes, filteredCloudQuotes, "updatedAt");
        }
        if (cloudCats?.length > 0) {
          const catSet = new Set(state.customCats);
          const newCats = cloudCats.filter(c => !catSet.has(c));
          if (newCats.length > 0) {
            updates.customCats = [...state.customCats, ...newCats];
          }
        }
        updates.collections = mergeByTimestamp(state.collections, filteredCollections, collectionStamp);
        return updates;
      });
    },

    // ── Collection helpers ──
    createCollection: (name) => {
      const sanitized = sanitizeName(name);
      if (!sanitized) return { error: "invalid" };

      let result = null;
      set(state => {
        if (state.collections.some(c => c.name.toLowerCase() === sanitized.toLowerCase())) {
          result = { error: "duplicate", name: sanitized };
          return state;
        }
        const now = Date.now();
        const newCol = { id: generateId(), name: sanitized, quoteIds: [], createdAt: now, updatedAt: now };
        result = newCol;
        return { collections: [...state.collections, newCol] };
      });
      return result;
    },

    // Tombstoned like a quote, or the next merge with the cloud or another
    // tab would bring it back
    deleteCollection: (id) => {
      get().trackDeletion([id]);
      set(state => ({
        collections: state.collections.filter(c => c.id !== id),
        activeCollectionId: state.activeCollectionId === id ? null : state.activeCollectionId,
      }));
    },

    restoreCollection: (col) => {
      set(state => {
        if (state.collections.some(c => c.id === col.id)) return state;
        return { collections: [...state.collections, touch(col)] };
      });
      get().untrackDeletion([col.id]);
    },

    renameCollection: (id, name) => {
      const sanitized = sanitizeName(name);
      if (!sanitized) return { error: "invalid" };
      const { collections } = get();
      if (collections.some(c => c.id !== id && c.name.toLowerCase() === sanitized.toLowerCase())) {
        return { error: "duplicate", name: sanitized };
      }
      if (collections.some(c => c.id === id && c.name !== sanitized)) {
        set({ collections: collections.map(c => c.id === id ? touch({ ...c, name: sanitized }) : c) });
      }
      return { name: sanitized };
    },

    addToCollection: (collectionId, quoteIds) => {
      const col = get().collections.find(c => c.id === collectionId);
      const existing = new Set(col?.quoteIds);
      const newIds = col ? [...new Set(quoteIds)].filter(id => !existing.has(id)) : [];
      const added = newIds.length;
      const skipped = quoteIds.length - added;
      if (added > 0) {
        set(state => ({
          collections: state.collections.map(c => {
            if (c.id !== collectionId) return c;
            return touch({ ...c, quoteIds: [...c.quoteIds, ...newIds] });
          }),
        }));
      }
      return { added, skipped, addedIds: newIds };
    },

    removeFromCollection: (collectionId, quoteIds) => {
      const toRemove = new Set(quoteIds);
      set(state => ({
        collections: state.collections.map(c => {
          if (c.id !== collectionId) return c;
          return touch({ ...c, quoteIds: c.quoteIds.filter(id => !toRemove.has(id)) });
        }),
      }));
    },

    updateCollectionIcon: (id, icon) => {
      set(state => ({
        collections: state.collections.map(c => c.id === id ? touch({ ...c, icon }) : c),
      }));
    },

    cleanCollectionRefs: (deletedQuoteIds) => {
      const toRemove = new Set(deletedQuoteIds);
      set(state => {
        let changed = false;
        const next = state.collections.map(c => {
          const filtered = c.quoteIds.filter(id => !toRemove.has(id));
          if (filtered.length !== c.quoteIds.length) { changed = true; return touch({ ...c, quoteIds: filtered }); }
          return c;
        });
        return changed ? { collections: next } : {};
      });
    },
  })),
);

// ── Persistence subscribers ──
// These fire when specific slices change, replacing the useEffect-based
// persistence in the old QuotesContext.

useQuotesStore.subscribe(
  state => ({ quotes: state.quotes, customCats: state.customCats }),
  schedulePersist,
  { equalityFn: (a, b) => a.quotes === b.quotes && a.customCats === b.customCats },
);

useQuotesStore.subscribe(
  state => state.collections,
  (collections) => { saveToStorage(LS_COLLECTIONS, collections); },
);

// ── Cross-tab sync ──
// When another tab writes to localStorage, merge changes into current state
// instead of blindly overwriting (which would lose in-flight local edits).
if (typeof window !== "undefined") {
  // A change made just before the tab closes (or a phone drops it in the
  // background) would otherwise be lost with the debounce timer
  const flush = () => { if (persistTimer) persistNow(); };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });

  window.addEventListener("storage", (e) => {
    try {
      // Someone else's collection is on screen: this visitor's own quotes
      // don't belong in it. "Make it yours" reads them fresh from storage.
      const { isSharedView, sharedLink } = useQuotesStore.getState();
      if ((isSharedView || sharedLink.status !== "idle") && (e.key === LS_QUOTES || e.key === LS_CATS)) return;

      if (e.key === LS_QUOTES && e.newValue) {
        const parsed = JSON.parse(e.newValue);
        if (Array.isArray(parsed)) {
          // Same validation as initial load — cross-tab writes can contain
          // malformed entries from bad imports or extensions.
          const valid = cleanQuotes(parsed);
          if (valid.length === 0) return;
          useQuotesStore.setState(state => {
            const merged = mergeByTimestamp(state.quotes, withoutDeleted(valid, state._deletedIds), "updatedAt");
            return merged !== state.quotes ? { quotes: merged } : {};
          });
        }
      } else if (e.key === LS_CATS && e.newValue) {
        const parsed = JSON.parse(e.newValue);
        if (Array.isArray(parsed)) {
          useQuotesStore.setState(state => {
            const existing = new Set(state.customCats);
            const incoming = parsed.filter(c => !existing.has(c));
            return incoming.length > 0
              ? { customCats: [...state.customCats, ...incoming] }
              : {};
          });
        }
      } else if (e.key === LS_COLLECTIONS && e.newValue) {
        const incoming = cleanCollections(JSON.parse(e.newValue));
        useQuotesStore.setState(state => {
          const merged = mergeByTimestamp(state.collections, withoutDeleted(incoming, state._deletedIds, collectionStamp), collectionStamp);
          return merged !== state.collections ? { collections: merged } : {};
        });
      } else if (e.key === LS_DELETED_IDS && e.newValue) {
        const parsed = JSON.parse(e.newValue);
        if (Array.isArray(parsed)) {
          useQuotesStore.setState(state => {
            const _deletedIds = mergeTombstones(state._deletedIds, parsed);
            const collections = withoutDeleted(state.collections, _deletedIds, collectionStamp);
            const stillThere = collections.some(c => c.id === state.activeCollectionId);
            return {
              _deletedIds,
              quotes: withoutDeleted(state.quotes, _deletedIds),
              collections,
              activeCollectionId: stillThere ? state.activeCollectionId : null,
            };
          });
        }
      }
    } catch { /* ignore corrupt data */ }
  });
}

// ── Selector helpers ──
// Use these in components for fine-grained subscriptions.
// Example: const quotes = useQuotesStore(selectQuotes)
export const selectQuotes = s => s.quotes;
export const selectCustomCats = s => s.customCats;
export const selectCollections = s => s.collections;
export const selectSyncStatus = s => s.syncStatus;
export const selectLastSynced = s => s.lastSynced;
export const selectInitialLoading = s => s.initialLoading;
export const selectIsSharedView = s => s.isSharedView;
export const selectActiveCollectionId = s => s.activeCollectionId;
export const selectColumnOrder = s => s.columnOrder;
