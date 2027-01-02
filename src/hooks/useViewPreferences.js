import { useState, useEffect, useMemo, useRef } from "react";
import Fuse from "fuse.js";
import useInfiniteScroll from "./useInfiniteScroll";
import { CONF_ORDER } from "../data/constants";
import { LS_FILTERS, LS_VIEW, LS_SORT, LS_SHOW_CONF, SEARCH_DEBOUNCE_MS, MOBILE_BREAKPOINT_PX } from "../config";
import { loadFromStorage, saveToStorage, loadString, saveString } from "../utils/storage";
import { countBy } from "../utils/helpers";
import { sourceCounts, needsReview, isUnknownSource } from "../utils/quotes";

// Short hash of a quote's searchable text. Quotes are never changed in place,
// so each object only needs hashing once.
const searchHashes = new WeakMap();
function searchHash(q) {
  let h = searchHashes.get(q);
  if (h === undefined) {
    h = 0;
    const s = `${q.text}\n${q.source || ""}`;
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
    searchHashes.set(q, h);
  }
  return h;
}

// Build a fingerprint string from quote IDs and a hash of text and source.
// Used to avoid rebuilding the Fuse.js index on metadata-only changes
// (favorite, category, confidence) that don't affect search results.
function buildFuseFingerprint(quotes) {
  return quotes.map(q => `${q.id}:${searchHash(q)}`).join("|");
}

const FUSE_OPTIONS = {
  keys: ["text", "source"],
  threshold: 0.2,
  ignoreLocation: true,
  minMatchCharLength: 2,
};

const _savedView = loadFromStorage(LS_VIEW, v => v && typeof v === "object", {});
const _initFilters = loadFromStorage(LS_FILTERS, v => v && typeof v === "object", {});

const SORT_OPTIONS = [
  { key: "default",    label: "Default order" },
  { key: "confidence", label: "Needs attention first" },
  { key: "alpha",      label: "Alphabetical" },
  { key: "source",     label: "By source" },
  { key: "category",   label: "By category" },
  { key: "shortest",   label: "Shortest first" },
  { key: "longest",    label: "Longest first" },
];

export default function useViewPreferences(quotes, { activeCollectionId, collections } = {}) {
  const [view, setView] = useState(() => {
    if (_savedView.view) {
      if (window.innerWidth < MOBILE_BREAKPOINT_PX && _savedView.view === "table") return "cards";
      return _savedView.view;
    }
    return window.innerWidth < MOBILE_BREAKPOINT_PX ? "cards" : "table";
  });
  const [compact, setCompact] = useState(() =>
    typeof _savedView.compact === "boolean" ? _savedView.compact : false
  );
  const [catFilter, setCatFilter]             = useState(_initFilters.cat || "All");
  const [favFilter, setFavFilter]             = useState(!!_initFilters.fav);
  const [search, setSearch]                   = useState(_initFilters.search || "");
  const [debouncedSearch, setDebouncedSearch] = useState(_initFilters.search || "");
  const [sortBy, setSortBy] = useState(() => {
    const saved = loadString(LS_SORT);
    if (saved && SORT_OPTIONS.some(o => o.key === saved)) return saved;
    return "default";
  });
  const [isMobile, setIsMobile] = useState(window.innerWidth < MOBILE_BREAKPOINT_PX);
  const [showConfidence, setShowConfidence] = useState(() => {
    const saved = loadString(LS_SHOW_CONF);
    if (saved !== null) return saved === "true";
    return true;
  });

  // ── Persist preferences ──
  useEffect(() => {
    saveToStorage(LS_VIEW, { view, compact });
  }, [view, compact]);

  useEffect(() => {
    saveString(LS_SORT, sortBy);
  }, [sortBy]);

  useEffect(() => {
    saveString(LS_SHOW_CONF, String(showConfidence));
  }, [showConfidence]);

  // Persist on the debounced search, not the raw value — otherwise every
  // keystroke does a synchronous JSON.stringify + setItem (and fires the
  // cross-tab storage listener), defeating the search debounce below.
  useEffect(() => {
    saveToStorage(LS_FILTERS, { cat: catFilter, fav: favFilter, search: debouncedSearch });
  }, [catFilter, favFilter, debouncedSearch]);

  // ── Search debounce ──
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [search]);

  // ── Responsive ──
  // Track the previous mobile state so we only auto-switch table→cards when the
  // viewport actually CROSSES the breakpoint (desktop→mobile). On mobile, the
  // browser address bar showing/hiding during vertical scroll fires `resize`
  // (height change only) — without this guard that would force table view back
  // to cards on every scroll.
  const wasMobileRef = useRef(window.innerWidth < MOBILE_BREAKPOINT_PX);
  useEffect(() => {
    const h = () => {
      const m = window.innerWidth < MOBILE_BREAKPOINT_PX;
      setIsMobile(m);
      if (m && !wasMobileRef.current && view === "table") setView("cards");
      wasMobileRef.current = m;
    };
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, [view]);

  // ── Fuse.js index — skip rebuild when only metadata (fav/cat/confidence) changed ──
  const fuseFingerprint = buildFuseFingerprint(quotes);
  const fuseIndex = useMemo(() => {
    return new Fuse(quotes, FUSE_OPTIONS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fuseFingerprint]);

  // ── Filtering & sorting ──
  const filtered = (() => {
    // When searching, use Fuse.js for fuzzy matching
    let searchMatchIds = null;
    if (debouncedSearch) {
      searchMatchIds = new Set(fuseIndex.search(debouncedSearch).map(r => r.item.id));
    }

    const result = quotes.filter(q => {
      if (catFilter !== "All" && q.category !== catFilter) return false;
      if (favFilter && !q.favorite) return false;
      if (searchMatchIds && !searchMatchIds.has(q.id)) return false;
      return true;
    });
    if (sortBy === "confidence") result.sort((a, b) => (CONF_ORDER[a.confidence] || 0) - (CONF_ORDER[b.confidence] || 0));
    else if (sortBy === "alpha") {
      const strip = s => s.replace(/^[^\p{L}\p{N}]+/u, "");
      result.sort((a, b) => strip(a.text).localeCompare(strip(b.text), undefined, { sensitivity: "base" }));
    }
    else if (sortBy === "source") {
      // Quotes without a source go last instead of filing under "U"
      const missing = q => q.source === "Unknown" || isUnknownSource(q.source);
      result.sort((a, b) => missing(a) - missing(b) || (a.source || "").localeCompare(b.source || "", undefined, { sensitivity: "base" }));
    }
    else if (sortBy === "category") result.sort((a, b) => a.category.localeCompare(b.category, undefined, { sensitivity: "base" }));
    else if (sortBy === "shortest") result.sort((a, b) => a.text.length - b.text.length);
    else if (sortBy === "longest") result.sort((a, b) => b.text.length - a.text.length);
    return result;
  })();

  // Apply collection scoping before pagination so hasMore/remaining counts are accurate
  const activeCollection = activeCollectionId ? collections?.find(c => c.id === activeCollectionId) : null;
  const scopeIds = activeCollection ? new Set(activeCollection.quoteIds) : null;
  const scopeQuotes = scopeIds ? quotes.filter(q => scopeIds.has(q.id)) : quotes;
  const collectionFiltered = scopeIds ? filtered.filter(q => scopeIds.has(q.id)) : filtered;

  const paginationKey = `${catFilter}-${favFilter}-${debouncedSearch}-${sortBy}-${activeCollectionId || "all"}`;
  const { visible, hasMore, remaining, loadMore } = useInfiniteScroll(collectionFiltered, paginationKey);

  // ── Filter counts: only what's in the open collection ──
  const cc = countBy(scopeQuotes, "category");
  const favCount = scopeQuotes.filter(q => q.favorite).length;
  const unknownCount = scopeQuotes.filter(needsReview).length;

  // A filter the newly opened collection has no quotes for would leave an empty
  // list with no pill to turn off, so opening one drops it
  const [prevCollectionId, setPrevCollectionId] = useState(activeCollectionId);
  if (prevCollectionId !== activeCollectionId) {
    setPrevCollectionId(activeCollectionId);
    if (catFilter !== "All" && !cc[catFilter]) setCatFilter("All");
    if (favFilter && favCount === 0) setFavFilter(false);
  }

  const hasActiveFilters = catFilter !== "All" || favFilter || search;
  const hasActiveFilterOrSort = hasActiveFilters || sortBy !== "default";

  const clearFilters = () => {
    setCatFilter("All");
    setFavFilter(false);
    setSearch("");
    setSortBy("default");
  };

  // Computed on demand (only when the stats panel is open) instead of eagerly on
  // every quotes change — a full sort + countBy on every favorite toggle / edit /
  // sync merge was wasted work while the panel was closed. Single-pass min/max
  // replaces the O(n log n) sort for shortest/longest.
  const getComputedStats = () => {
    if (quotes.length === 0) return null;
    const bySource = sourceCounts(quotes);
    let shortest = quotes[0], longest = quotes[0], totalWords = 0;
    for (const q of quotes) {
      if (q.text.length < shortest.text.length) shortest = q;
      if (q.text.length > longest.text.length) longest = q;
      totalWords += q.text.split(" ").length;
    }
    return { topSrcs: bySource.slice(0, 6), sourceCount: bySource.length, shortest, longest, avgWords: Math.round(totalWords / quotes.length) };
  };

  return {
    view, setView,
    compact, setCompact,
    showConfidence, setShowConfidence,
    sortBy, setSortBy,
    catFilter, setCatFilter,
    favFilter, setFavFilter,
    search, setSearch,
    isMobile,
    filtered, collectionFiltered, visible, hasMore, remaining, loadMore, paginationKey,
    scopeQuotes, cc, favCount, unknownCount,
    hasActiveFilters, hasActiveFilterOrSort, clearFilters, getComputedStats,
  };
}
