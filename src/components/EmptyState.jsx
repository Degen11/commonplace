import CatDot from "./CatDot";
import { useState } from "react";
import { X, Library, Check } from "lucide-react";
import { getCatColor } from "../data/constants";
import { styles, CP_ACCENT, CP_ACCENT_ON } from "./styles";
import { emptyStyles } from "./emptyStateStyles";
import { pluralize, toggleInSet } from "../utils/helpers";
import { splitSource, isUnknownSource } from "../utils/quotes";
import { displayText } from "../utils/export";

const STARTER_COUNT = 4;

// Inline SVG illustration — empty collection (open folder with documents)
function EmptyCollectionIllustration() {
  return (
    <svg width="80" height="80" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ marginBottom: 16 }}>
      {/* Folder back */}
      <rect x="10" y="24" width="60" height="42" rx="4" fill="var(--cp-bg-tab)" stroke="var(--cp-border-dim)" strokeWidth="1.5" />
      {/* Folder tab */}
      <path d="M10 28V20a4 4 0 0 1 4-4h14l4 8H10z" fill="var(--cp-bg-tab)" stroke="var(--cp-border-dim)" strokeWidth="1.5" />
      {/* Document 1 (tilted left) */}
      <g transform="translate(24, 18) rotate(-6)">
        <rect width="20" height="28" rx="2" fill="var(--cp-bg-card)" stroke="var(--cp-border)" strokeWidth="1" />
        <line x1="4" y1="8" x2="16" y2="8" stroke="var(--cp-text-faint)" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
        <line x1="4" y1="13" x2="13" y2="13" stroke="var(--cp-text-faint)" strokeWidth="1.5" strokeLinecap="round" opacity="0.3" />
        <line x1="4" y1="18" x2="15" y2="18" stroke="var(--cp-text-faint)" strokeWidth="1.5" strokeLinecap="round" opacity="0.3" />
      </g>
      {/* Document 2 (tilted right) */}
      <g transform="translate(36, 16) rotate(4)">
        <rect width="20" height="28" rx="2" fill="var(--cp-bg-card)" stroke="var(--cp-border)" strokeWidth="1" />
        <line x1="4" y1="8" x2="16" y2="8" stroke="var(--cp-text-faint)" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
        <line x1="4" y1="13" x2="14" y2="13" stroke="var(--cp-text-faint)" strokeWidth="1.5" strokeLinecap="round" opacity="0.3" />
        <line x1="4" y1="18" x2="12" y2="18" stroke="var(--cp-text-faint)" strokeWidth="1.5" strokeLinecap="round" opacity="0.3" />
      </g>
      {/* Dashed arrow hint */}
      <line x1="40" y1="58" x2="40" y2="50" stroke="var(--cp-text-faint)" strokeWidth="1.5" strokeDasharray="3 2" strokeLinecap="round" opacity="0.4" />
      <polyline points="36,54 40,50 44,54" fill="none" stroke="var(--cp-text-faint)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.4" />
    </svg>
  );
}

// Inline SVG illustration — no search results (magnifying glass with X)
function NoResultsIllustration() {
  return (
    <svg width="80" height="80" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ marginBottom: 16 }}>
      {/* Search lens circle */}
      <circle cx="34" cy="34" r="18" fill="var(--cp-bg-tab)" stroke="var(--cp-border-dim)" strokeWidth="2" />
      {/* Inner circle highlight */}
      <circle cx="34" cy="34" r="12" fill="var(--cp-bg-card)" stroke="var(--cp-border)" strokeWidth="1" />
      {/* X mark inside lens */}
      <line x1="29" y1="29" x2="39" y2="39" stroke="var(--cp-text-faint)" strokeWidth="2" strokeLinecap="round" />
      <line x1="39" y1="29" x2="29" y2="39" stroke="var(--cp-text-faint)" strokeWidth="2" strokeLinecap="round" />
      {/* Handle */}
      <line x1="47" y1="47" x2="62" y2="62" stroke="var(--cp-border-dim)" strokeWidth="4" strokeLinecap="round" />
      {/* Scattered lines (dismissed results) */}
      <line x1="56" y1="18" x2="68" y2="18" stroke="var(--cp-text-faint)" strokeWidth="1.5" strokeLinecap="round" opacity="0.25" />
      <line x1="58" y1="24" x2="66" y2="24" stroke="var(--cp-text-faint)" strokeWidth="1.5" strokeLinecap="round" opacity="0.15" />
      <line x1="14" y1="60" x2="26" y2="60" stroke="var(--cp-text-faint)" strokeWidth="1.5" strokeLinecap="round" opacity="0.2" />
      <line x1="12" y1="66" x2="22" y2="66" stroke="var(--cp-text-faint)" strokeWidth="1.5" strokeLinecap="round" opacity="0.12" />
    </svg>
  );
}

// An empty collection offers a few of your own quotes to start it with
function CollectionStarter({ name, quotes, onAdd, onBrowseAll, isMobile }) {
  const [picked, setPicked] = useState(new Set());
  const picks = [...quotes].sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite)).slice(0, STARTER_COUNT);
  // Quotes can disappear while this is open (another tab, a sync)
  const pickedIds = picks.filter(q => picked.has(q.id)).map(q => q.id);

  return (
    <div style={emptyStyles.starter}>
      <p style={emptyStyles.title}>Start “{name}” with a few quotes</p>
      <p style={emptyStyles.starterHint}>
        {picks[0].favorite ? "Your favorites come first. " : ""}
        {isMobile
          ? "You can add more any time from a quote’s ··· menu."
          : "You can drag more in from All quotes any time."}
      </p>
      <div role="group" aria-label="Quotes to add" style={emptyStyles.starterList}>
        {picks.map((q, i) => {
          const on = picked.has(q.id);
          return (
            <button
              key={q.id}
              type="button"
              role="checkbox"
              aria-checked={on}
              className="starter-row"
              onClick={() => setPicked(p => toggleInSet(p, q.id))}
              style={{ ...emptyStyles.starterRow, ...(i > 0 ? emptyStyles.starterRowRule : {}), ...(on ? emptyStyles.starterRowOn : {}) }}
            >
              <span aria-hidden="true" style={{ ...styles.check, ...(on ? styles.checkOn : {}) }}>
                {on && <Check size={10} strokeWidth={3} />}
              </span>
              <span style={{ minWidth: 0 }}>
                <span style={emptyStyles.starterText}>{displayText(q)}</span>
                {!isUnknownSource(q.source) && <span style={emptyStyles.starterSource}>{splitSource(q.source).primary}</span>}
              </span>
            </button>
          );
        })}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
        <button
          className="hov-accent-solid"
          disabled={pickedIds.length === 0}
          onClick={() => onAdd(pickedIds)}
          style={{ ...emptyStyles.starterAdd, ...(pickedIds.length === 0 ? { opacity: 0.4, cursor: "default" } : {}) }}
        >
          {pickedIds.length > 0 ? `Add ${pluralize(pickedIds.length, "quote")}` : "Add quotes"}
        </button>
        <button className="hdr-btn" onClick={onBrowseAll} style={emptyStyles.starterBrowse}>Browse all quotes</button>
      </div>
    </div>
  );
}

export default function EmptyState({
  catFilter, setCatFilter,
  favFilter, setFavFilter,
  search, setSearch,
  setSortBy,
  customCats,
  totalCount,
  activeCollectionName,
  onBrowseAll,
  isMobile,
  libraryQuotes = [], onAddQuotes, onAddFirst,
}) {
  const hasFilters = catFilter !== "All" || search || favFilter;
  const isCollectionEmpty = activeCollectionName && !hasFilters && totalCount === 0;

  if (isCollectionEmpty && libraryQuotes.length > 0) {
    return (
      <div style={{ ...styles.empty, padding: "32px 0" }}>
        <CollectionStarter name={activeCollectionName} quotes={libraryQuotes} onAdd={onAddQuotes} onBrowseAll={onBrowseAll} isMobile={isMobile} />
      </div>
    );
  }

  // Nothing saved at all: there's no filter to clear, so point at adding quotes
  if (libraryQuotes.length === 0 && totalCount === 0 && onAddFirst) {
    return (
      <div style={{ ...styles.empty, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <EmptyCollectionIllustration />
        <p style={emptyStyles.title}>Your library is empty</p>
        <p style={{ ...emptyStyles.starterHint, maxWidth: 340 }}>
          Paste some quotes, messy is fine, and we’ll find who said them.
        </p>
        <button className="hov-accent-solid" onClick={onAddFirst} style={emptyStyles.starterAdd}>Add quotes</button>
      </div>
    );
  }

  return (
    <div style={{ ...styles.empty, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
      {isCollectionEmpty ? (
        <>
          <EmptyCollectionIllustration />
          <p style={{ fontSize: 16, fontWeight: 700, letterSpacing: "-0.01em", color: "var(--cp-text)", marginBottom: 4 }}>
            Nothing in “{activeCollectionName}” yet
          </p>
          <p style={{ fontSize: 13, lineHeight: 1.55, color: "var(--cp-text-muted)", marginBottom: 20, maxWidth: 340 }}>
            {isMobile
              ? "In All quotes, open a quote’s ··· menu and tap Collections, or press and hold to pick several."
              : "In All quotes, drag a quote onto this collection in the sidebar, or tick a few and pick Collection."}
          </p>
          {onBrowseAll && (
            <button
              className="hov-accent-solid"
              onClick={onBrowseAll}
              style={{
                display: "inline-flex", alignItems: "center", gap: 6,
                padding: "8px 16px", borderRadius: 4, border: "1px solid transparent",
                background: CP_ACCENT, color: CP_ACCENT_ON, fontSize: 13, fontWeight: 500,
                cursor: "pointer", fontFamily: "inherit",
              }}
            >
              <Library size={14} strokeWidth={1.5} />
              Go to All quotes
            </button>
          )}
        </>
      ) : (
        <>
          <NoResultsIllustration />
          <p style={{ fontSize: 16, fontWeight: 700, letterSpacing: "-0.01em", color: "var(--cp-text)", marginBottom: 4 }}>
            {search ? `No matches for “${search}”` : "No matching quotes"}{activeCollectionName ? ` in “${activeCollectionName}”` : ""}
          </p>
          <p style={{ fontSize: 13, color: "var(--cp-text-muted)", marginBottom: 16 }}>
            {totalCount > 0
              ? `Remove a filter to see more of your ${pluralize(totalCount, "quote")}`
              : "Try removing a filter to see more quotes"}
          </p>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center", marginBottom: 20 }}>
            {catFilter !== "All" && (
              <button className="filter-chip" style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "5px 8px 5px 12px", borderRadius: 50, border: "1px solid var(--cp-border)", background: "var(--cp-bg-card)", fontSize: 12, color: "var(--cp-text)", cursor: "pointer", fontFamily: "inherit", fontWeight: 500 }}
                onClick={() => setCatFilter("All")}><CatDot color={getCatColor(catFilter, customCats).text} />{catFilter} <X size={12} strokeWidth={2} style={{ color: "var(--cp-text-muted)" }} aria-hidden="true" /></button>
            )}
            {search && (
              <button className="filter-chip" style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "5px 8px 5px 12px", borderRadius: 50, border: "1px solid var(--cp-border)", background: "var(--cp-bg-card)", fontSize: 12, color: "var(--cp-text-secondary)", cursor: "pointer", fontFamily: "inherit", fontWeight: 500 }}
                onClick={() => setSearch("")}>“{search}” <X size={12} strokeWidth={2} style={{ color: "var(--cp-text-muted)" }} aria-hidden="true" /></button>
            )}
            {favFilter && (
              <button className="filter-chip" style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "5px 8px 5px 12px", borderRadius: 50, border: "1px solid var(--cp-border)", background: "var(--cp-bg-card)", fontSize: 12, color: "var(--cp-text)", cursor: "pointer", fontFamily: "inherit", fontWeight: 500 }}
                onClick={() => setFavFilter(false)}><span style={{ color: "var(--cp-star)" }}>★</span>Favorites <X size={12} strokeWidth={2} style={{ color: "var(--cp-text-muted)" }} aria-hidden="true" /></button>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", animation: "slideD .2s ease" }}>
            <button className="hov-accent-solid clear-filters-btn" style={{
              background: CP_ACCENT, border: "1px solid transparent", color: CP_ACCENT_ON, cursor: "pointer",
              fontSize: 13, fontFamily: "inherit", fontWeight: 500, padding: "8px 16px",
              borderRadius: 4, display: "inline-flex", alignItems: "center", gap: 6,
            }}
              onClick={() => { setCatFilter("All"); setFavFilter(false); setSearch(""); setSortBy("default"); }}>
              Clear all filters
            </button>
            {onBrowseAll && (
              <button
                className="hdr-btn"
                onClick={onBrowseAll}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  padding: "8px 20px", borderRadius: 4,
                  border: "1px solid var(--cp-border)", background: "var(--cp-bg-card)",
                  color: "var(--cp-accent)", fontSize: 13, fontWeight: 500,
                  cursor: "pointer", fontFamily: "inherit",
                }}
              >
                <Library size={14} strokeWidth={1.5} />
                Browse all quotes
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
