import { useRef, useEffect, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Menu } from "@base-ui/react/menu";
import { CLR_AMBER } from "./styles";
import { toolbarStyles } from "./toolbarSectionStyles";
import { X, Search, ArrowUpDown, ChevronDown, Check, Plus } from "lucide-react";
import { pluralize } from "../utils/helpers";
import { Z } from "../data/constants";
import { TOP_CATEGORY_PILLS } from "../config";
import AnimatedNumber from "./AnimatedNumber";

// `short` is what the trigger shows once a sort is active — always a real word,
// never a bare icon or an ambiguous abbreviation (previously "Cat", "Short", a
// lone triangle icon). `label` is the full text shown in the menu itself.
const SORT_OPTIONS = [
  { key: "default",    label: "Default order",        short: null },
  { key: "confidence", label: "Needs attention first", short: "Needs attention" },
  { key: "alpha",      label: "Alphabetical",         short: "A–Z" },
  { key: "source",     label: "By source",            short: "By source" },
  { key: "category",   label: "By category",          short: "By category" },
  { key: "shortest",   label: "Shortest first",       short: "Shortest" },
  { key: "longest",    label: "Longest first",        short: "Longest" },
];

export default function ToolbarSection({
  catFilter, setCatFilter,
  favFilter, setFavFilter,
  favCount,
  allCats, customCats, cc, quotes,
  showNewCat, setShowNewCat,
  newCatName, setNewCatName,
  addCat, remCat,
  toolbarRef,
  catScrollRef, updateCatFade, catFade,
  getCatColor,
  search, setSearch,
  sortBy, setSortBy,
  showSort, setShowSort,
  hasActiveFilters,
  clearFilters,
  resultCount,
  totalCount,
  isMobile,
}) {
  const searchInputRef = useRef(null);
  const [searchOpen, setSearchOpen] = useState(() => !!search);

  // ── Category overflow ("More") — pin the most-used categories inline,
  // tuck the rest behind a searchable dropdown so the row doesn't need to
  // scroll through 15+ same-weight pills to find one.
  const [catOverflowOpen, setCatOverflowOpen] = useState(false);
  const [catOverflowQuery, setCatOverflowQuery] = useState("");
  const [moreRect, setMoreRect] = useState(null);
  const moreBtnRef = useRef(null);
  const catOverflowPanelRef = useRef(null);

  const countedCats = allCats.filter(c => cc[c] || customCats.includes(c));
  const byCountDesc = [...countedCats].sort((a, b) => (cc[b] || 0) - (cc[a] || 0));
  const pinnedNames = new Set(byCountDesc.slice(0, TOP_CATEGORY_PILLS));
  // Keep the active filter visible even if it fell out of the top N by count.
  if (catFilter !== "All" && countedCats.includes(catFilter)) pinnedNames.add(catFilter);
  const pinnedCats = byCountDesc.filter(c => pinnedNames.has(c));
  const overflowCats = byCountDesc.filter(c => !pinnedNames.has(c));
  const overflowVisible = catOverflowQuery
    ? overflowCats.filter(c => c.toLowerCase().includes(catOverflowQuery.toLowerCase()))
    : overflowCats;

  const toggleCatOverflow = () => {
    if (catOverflowOpen) { setCatOverflowOpen(false); return; }
    const r = moreBtnRef.current?.getBoundingClientRect();
    if (r) setMoreRect({ top: r.bottom + 4, left: r.left });
    setCatOverflowOpen(true);
  };

  // position:fixed (recomputed on open) so the panel escapes the pill row's
  // overflowY:hidden scroll container instead of getting clipped.
  useEffect(() => {
    if (!catOverflowOpen) return;
    const close = () => setCatOverflowOpen(false);
    const onMouseDown = (e) => {
      if (catOverflowPanelRef.current?.contains(e.target)) return;
      if (moreBtnRef.current?.contains(e.target)) return;
      close();
    };
    const onKeyDown = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [catOverflowOpen]);

  // Keep search open when there's a value — use setState-during-render pattern
  if (search && !searchOpen) {
    setSearchOpen(true);
  }

  // Focus input when opening
  useEffect(() => {
    if (searchOpen && searchInputRef.current) searchInputRef.current.focus();
  }, [searchOpen]);

  // The "/" keyboard shortcut lives in useKeyboardShortcuts, which can't focus the
  // search input while it's collapsed (unmounted). It dispatches this event instead;
  // opening mounts the input and the focus effect above then focuses it.
  useEffect(() => {
    const open = () => setSearchOpen(true);
    window.addEventListener("cp:focus-search", open);
    return () => window.removeEventListener("cp:focus-search", open);
  }, []);

  return (
    <>
      <div ref={toolbarRef} style={{ position: "sticky", top: 0, zIndex: Z.CATEGORY_PILLS, background: "var(--cp-bg)", borderTop: "1px solid var(--cp-border-light)", borderBottom: "1px solid var(--cp-border)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 0 }}>
          {/* Category pills — scrollable area with fade overlays */}
          <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
            <div className="cat-scroll" ref={catScrollRef} onScroll={updateCatFade}
              style={{ ...toolbarStyles.cats, position: "static", top: "auto", zIndex: "auto", borderBottom: "none" }}>
              <button className="cat-pill" aria-pressed={catFilter === "All" && !favFilter} onClick={() => setCatFilter("All")} style={{ ...toolbarStyles.catPill, ...(catFilter === "All" && !favFilter ? toolbarStyles.catOn : {}) }}>All</button>
              {favCount > 0 && (
                <button className="cat-pill" aria-pressed={favFilter} onClick={() => setFavFilter(!favFilter)} style={{ ...toolbarStyles.catPill, ...(favFilter ? { borderColor: "rgba(217,119,6,0.25)", background: "rgba(217,119,6,0.14)", color: CLR_AMBER } : {}) }}>
                  <span style={{ color: "var(--cp-fav-accent)" }}>★</span> Favorites <span style={{ opacity: .5, fontSize: 11, marginLeft: 2 }}><AnimatedNumber value={favCount} /></span>
                </button>
              )}
              {pinnedCats.map(c => {
                const col = getCatColor(c, customCats); const on = catFilter === c;
                const count = cc[c];
                return <button key={c} className="cat-pill" aria-pressed={on} onClick={() => { setCatFilter(c); setFavFilter(false); }} style={{ ...toolbarStyles.catPill, ...(on ? { borderColor: col.bg, background: col.bg, color: col.text } : {}), ...(!count ? { opacity: .6 } : {}), position: "relative" }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: col.text, opacity: .6, flexShrink: 0 }} />{c}
                  {count ? <span style={{ opacity: .5, fontSize: 11 }}><AnimatedNumber value={count} /></span> : <span style={{ opacity: .4, fontSize: 10 }}>0</span>}
                  {/* native title (not .ui-tip): inside the .cat-scroll clip container, a custom tooltip would be cut off */}
                  {customCats.includes(c) && <span className="ui-tip" data-tip="Remove category" aria-label={`Remove ${c} category`} role="button" style={{ opacity: .4, cursor: "pointer", display: "inline-flex" }} onClick={e => { e.stopPropagation(); remCat(c); }}><X size={10} strokeWidth={2} /></span>}
                </button>;
              })}
              {overflowCats.length > 0 && (
                <button
                  ref={moreBtnRef}
                  type="button"
                  className="cat-pill"
                  aria-haspopup="true"
                  aria-expanded={catOverflowOpen}
                  onClick={toggleCatOverflow}
                  style={{ ...toolbarStyles.catPill, ...(catOverflowOpen || overflowCats.includes(catFilter) ? { borderColor: "var(--cp-accent)", color: "var(--cp-accent)" } : {}) }}
                >
                  More <span style={{ opacity: .5, fontSize: 11 }}>{overflowCats.length}</span>
                  <ChevronDown size={11} strokeWidth={2} style={{ transform: catOverflowOpen ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
                </button>
              )}
              {/* Popover, not an inline field: inside this scroller the Add button was out of view */}
              <Popover.Root open={showNewCat} onOpenChange={(open) => { setShowNewCat(open); if (!open) setNewCatName(""); }}>
                <Popover.Trigger className="add-cat-btn ui-tip" data-tip="Add custom category" aria-label="Add custom category" style={{ ...toolbarStyles.addCatBtn, ...(showNewCat ? { borderColor: "var(--cp-accent)", color: "var(--cp-accent)" } : {}) }}><Plus size={13} strokeWidth={2} /></Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner side="bottom" align="center" sideOffset={14} collisionPadding={16} style={{ zIndex: Z.DROPDOWN }}>
                    <Popover.Popup style={toolbarStyles.newCatPopup}>
                      <Popover.Title render={<div />} style={toolbarStyles.newCatTitle}>New category</Popover.Title>
                      <div style={{ display: "flex", gap: 6 }}>
                        <input aria-label="Category name" style={toolbarStyles.newCatIn} autoCapitalize="words" enterKeyHint="done" value={newCatName} onChange={e => setNewCatName(e.target.value)} placeholder="e.g. Stoicism" autoFocus onKeyDown={e => { if (e.key === "Enter") addCat(); }} />
                        <button className="hov-accent-solid" disabled={!newCatName.trim()} style={{ ...toolbarStyles.newCatSv, opacity: newCatName.trim() ? 1 : .4 }} onClick={addCat}>Add</button>
                      </div>
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            </div>
            {/* Fade overlays — scoped to scroll container */}
            <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 24, background: "linear-gradient(to right, var(--cp-bg), transparent)", pointerEvents: "none", zIndex: Z.CATEGORY_PILLS + 1, opacity: catFade.left ? 1 : 0, transition: "opacity .15s" }} />
            <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 24, background: "linear-gradient(to left, var(--cp-bg), transparent)", pointerEvents: "none", zIndex: Z.CATEGORY_PILLS + 1, opacity: catFade.right ? 1 : 0, transition: "opacity .15s" }} />
            {/* Fixed positioning (not absolute-in-scroll-container) so the panel escapes .cats' overflowY:hidden */}
            {catOverflowOpen && moreRect && (
              <div
                ref={catOverflowPanelRef}
                style={{
                  position: "fixed", top: moreRect.top, left: moreRect.left, width: 240,
                  background: "var(--cp-bg-card)", border: "1px solid var(--cp-border)", borderRadius: 6,
                  boxShadow: "var(--cp-shadow-md)", padding: 6, zIndex: Z.DROPDOWN, animation: "menuIn .14s ease",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--cp-border)", borderRadius: 4, padding: "5px 8px", marginBottom: 4 }}>
                  <Search size={12} strokeWidth={2} style={{ opacity: .4, flexShrink: 0 }} />
                  <input
                    autoFocus
                    value={catOverflowQuery}
                    onChange={e => setCatOverflowQuery(e.target.value)}
                    placeholder="Filter categories…"
                    inputMode="search"
                    enterKeyHint="search"
                    autoCapitalize="none"
                    autoCorrect="off"
                    aria-label="Filter categories"
                    style={{ flex: 1, border: "none", outline: "none", background: "transparent", fontSize: 12, fontFamily: "inherit", color: "var(--cp-text)", minWidth: 0 }}
                  />
                </div>
                <div style={{ maxHeight: 220, overflowY: "auto", display: "flex", flexDirection: "column" }}>
                  {overflowVisible.length === 0 && (
                    <div style={{ padding: "8px 6px", fontSize: 12, color: "var(--cp-text-faint)" }}>No matches</div>
                  )}
                  {overflowVisible.map(c => {
                    const col = getCatColor(c, customCats);
                    const count = cc[c];
                    return (
                      <button
                        key={c}
                        type="button"
                        className="dd-opt"
                        onClick={() => { setCatFilter(c); setFavFilter(false); setCatOverflowOpen(false); setCatOverflowQuery(""); }}
                        style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left", border: "none", background: "transparent", padding: "7px 8px", borderRadius: 4, fontSize: 12, color: "var(--cp-text-secondary)", cursor: "pointer", fontFamily: "inherit" }}
                      >
                        <span style={{ width: 7, height: 7, borderRadius: "50%", background: col.text, opacity: .6, flexShrink: 0 }} />
                        <span style={{ flex: 1 }}>{c}</span>
                        <span style={{ opacity: .5, fontSize: 11 }}>{count || 0}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Search + Sort — pinned right. Search stays mounted on desktop
              (no click-to-reveal icon) since there's room for it; mobile
              keeps the collapse-behind-an-icon behavior. */}
          <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0, paddingRight: 2, paddingLeft: 8 }}>
            {(!isMobile || searchOpen) && (
              <div style={{
                display: "flex", alignItems: "center",
                border: "1px solid var(--cp-border)", borderRadius: 6,
                background: "var(--cp-bg-card)", overflow: "hidden",
                width: isMobile ? 160 : 230, transition: "width .15s ease",
              }}>
                <Search size={13} strokeWidth={2} style={{ marginLeft: 8, flexShrink: 0, opacity: 0.4 }} />
                <input
                  ref={searchInputRef}
                  data-search-input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Escape") {
                      if (search) { setSearch(""); } else { setSearchOpen(false); }
                    }
                    // Search is live, so the keyboard's "search" key just dismisses the keyboard
                    if (e.key === "Enter" && isMobile) e.currentTarget.blur();
                  }}
                  onBlur={() => { if (!search) setSearchOpen(false); }}
                  placeholder={isMobile ? "Search…" : "Search quotes…"}
                  aria-label="Search quotes"
                  inputMode="search"
                  enterKeyHint="search"
                  autoCapitalize="none"
                  autoCorrect="off"
                  style={{
                    flex: 1, padding: isMobile ? "8px 6px" : "5px 6px",
                    fontSize: isMobile ? 14 : 12, fontFamily: "inherit",
                    border: "none", outline: "none", background: "transparent",
                    color: "var(--cp-text)", minWidth: 0,
                  }}
                />
                <button
                  onClick={() => setSearch("")}
                  style={{
                    background: "transparent", border: "none",
                    color: "var(--cp-text-muted)", padding: isMobile ? "8px" : "4px 6px",
                    cursor: search ? "pointer" : "default",
                    display: "flex", alignItems: "center", flexShrink: 0,
                    opacity: search ? 1 : 0, pointerEvents: search ? "auto" : "none",
                    transition: "opacity .15s ease",
                  }}
                  tabIndex={search ? 0 : -1}
                  aria-label="Clear search"
                >
                  <X size={12} strokeWidth={2} />
                </button>
                {!search && !isMobile && (
                  <kbd aria-hidden="true" style={toolbarStyles.searchKbd}>/</kbd>
                )}
                {search && resultCount != null && (
                  <span style={{
                    fontSize: 10, fontWeight: 600, color: "var(--cp-text-muted)",
                    padding: "2px 7px", marginRight: 4, flexShrink: 0, whiteSpace: "nowrap",
                  }}>
                    {resultCount === totalCount ? `${resultCount}` : `${resultCount}/${totalCount}`}
                  </span>
                )}
              </div>
            )}
            {isMobile && !searchOpen && (
              <button
                className="ui-tip ui-tip-below"
                data-tip="Search (/)"
                aria-label="Search"
                onClick={() => setSearchOpen(true)}
                style={{
                  background: "none", border: "none", cursor: "pointer",
                  color: "var(--cp-text-muted)", padding: isMobile ? "8px" : "6px",
                  display: "flex", alignItems: "center", borderRadius: 6,
                  minHeight: isMobile ? 40 : undefined,
                }}
              >
                <Search size={isMobile ? 18 : 15} strokeWidth={2} />
              </button>
            )}
            {hasActiveFilters && !(search && catFilter === "All" && !favFilter && sortBy === "default") && (
              <button
                className="reset-btn"
                onClick={() => { clearFilters(); setShowSort(false); document.activeElement?.blur(); }}
                style={{
                  background: "none", border: "none", cursor: "pointer",
                  color: "var(--cp-text-muted)", padding: "4px 8px",
                  fontSize: 12, fontWeight: 500, fontFamily: "inherit",
                  borderRadius: 4, whiteSpace: "nowrap",
                  display: "flex", alignItems: "center", gap: 3,
                }}
              >
                <X size={11} strokeWidth={2.5} />
                Clear
              </button>
            )}
            {/* Base UI Menu — gives keyboard nav, focus return, Escape/outside-click,
                aria-expanded/haspopup, and unmounting (options aren't focusable when closed). */}
            <Menu.Root open={showSort} onOpenChange={setShowSort}>
              <Menu.Trigger
                className="ui-tip ui-tip-below"
                data-tip="Sort order"
                aria-label="Sort order"
                style={{
                  background: "none", border: "none", cursor: "pointer",
                  fontFamily: "inherit",
                  color: sortBy !== "default" ? "var(--cp-accent)" : "var(--cp-text-muted)",
                  padding: isMobile ? "8px" : "4px 6px", display: "flex", alignItems: "center", gap: 5, borderRadius: 4,
                  fontWeight: 500,
                  fontSize: 12,
                  minHeight: isMobile ? 40 : undefined,
                }}
              >
                <ArrowUpDown size={14} strokeWidth={2} />
                {sortBy !== "default" && (
                  <span style={{ whiteSpace: "nowrap" }}>{SORT_OPTIONS.find(o => o.key === sortBy)?.short}</span>
                )}
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner side="bottom" align="end" sideOffset={4} style={{ zIndex: Z.DROPDOWN }}>
                  <Menu.Popup style={{ background: "var(--cp-bg-card)", borderRadius: 6, boxShadow: "var(--cp-shadow-md)", border: "1px solid var(--cp-border)", minWidth: 200, padding: 4, animation: "menuIn .14s ease" }}>
                    {SORT_OPTIONS.map(o => (
                      <Menu.Item key={o.key} className="dd-opt" style={{ ...toolbarStyles.sortOpt, ...(sortBy === o.key ? toolbarStyles.sortOptOn : {}) }}
                        onClick={() => setSortBy(o.key)}>
                        {o.label}
                        {sortBy === o.key && <Check size={14} strokeWidth={2} aria-hidden="true" style={{ marginLeft: "auto", color: "var(--cp-accent)" }} />}
                      </Menu.Item>
                    ))}
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </div>
        </div>
      </div>
    </>
  );
}
