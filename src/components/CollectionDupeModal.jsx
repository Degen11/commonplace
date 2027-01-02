import { useRef, useState, useEffect } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { styles, dupeChoice, CP_ACCENT, CP_ACCENT_ON } from "./styles";
import { dupeStyles } from "./collectionDupeModalStyles";
import { Search, Trash2, CircleCheckBig, Star, Folder } from "lucide-react";
import ModalShell from "./ModalShell";
import { pluralize } from "../utils/helpers";
import { splitSource } from "../utils/quotes";

export default function CollectionDupeModal(props) {
  if (props.dupeGroups.length === 0) return null;
  return <CollectionDupeModalInner {...props} />;
}

function CollectionDupeModalInner({ dupeGroups, onClose, onDeleteQuotes, quotes = [], collections = [] }) {
  // Track which group index the user has resolved (and which entry ID they kept)
  const [resolved, setResolved] = useState(new Map());
  const resolvedRef = useRef(resolved);
  useEffect(() => { resolvedRef.current = resolved; }, [resolved]);

  const pending = dupeGroups.reduce((acc, group, i) => {
    if (!resolved.has(i)) acc.push({ group, groupIndex: i });
    return acc;
  }, []);

  const allResolved = pending.length === 0;

  // What would be lost by removing a version: its star and its collections
  const favorites = new Set(quotes.filter(q => q.favorite).map(q => q.id));
  const collectionCount = id => collections.filter(c => c.quoteIds.includes(id)).length;
  // Suggest the version with the most to lose, then the more complete source; ties go to the first
  const suggestedId = group => {
    const score = e => (favorites.has(e.id) ? 4 : 0) + collectionCount(e.id) * 2 + (splitSource(e.source).secondary ? 1 : 0);
    return group.entries.reduce((best, e) => score(e) > score(best) ? e : best).id;
  };

  // Close after a brief pause when all groups are resolved — gives user time to see completion
  useEffect(() => {
    if (!allResolved) return;
    const t = setTimeout(onClose, 800);
    return () => clearTimeout(t);
  }, [allResolved, onClose]);

  const keepOne = (groupIndex, keepId) => {
    const group = dupeGroups[groupIndex];
    const toDelete = group.entries.filter(e => e.id !== keepId).map(e => e.id);
    onDeleteQuotes(toDelete);
    setResolved(p => new Map([...p, [groupIndex, keepId]]));
  };

  const ignoreGroup = (groupIndex) => {
    setResolved(p => new Map([...p, [groupIndex, null]]));
  };

  const removeAllDupes = () => {
    const allToDelete = [];
    dupeGroups.forEach((group, i) => {
      if (resolvedRef.current.has(i)) return;
      const keepId = suggestedId(group);
      const toDelete = group.entries.filter(e => e.id !== keepId).map(e => e.id);
      allToDelete.push(...toDelete);
    });
    if (allToDelete.length > 0) onDeleteQuotes(allToDelete);
    onClose();
  };

  if (allResolved) return (
    <ModalShell
      onClose={onClose}
      backdropBg="rgba(0,0,0,.45)"
      popupStyle={{ ...styles.dupeModalBox, maxWidth: "min(90vw, 640px)", padding: "48px 24px", textAlign: "center" }}
    >
      <CircleCheckBig size={44} color="#059669" strokeWidth={1.5} style={{ marginBottom: 12, animation: "completePop .4s ease both" }} />
      <div style={{ fontSize: 16, fontWeight: 600, color: "var(--cp-text)", marginBottom: 4, animation: "fadeUp .25s .1s ease both" }}>All duplicates resolved</div>
      <div style={{ fontSize: 13, color: "var(--cp-text-muted)", animation: "fadeUp .25s .2s ease both" }}>
        {pluralize(dupeGroups.length, "group")} handled
      </div>
    </ModalShell>
  );

  const totalDupeEntries = pending.reduce((sum, { group }) => sum + group.entries.length - 1, 0);

  return (
    <ModalShell
      onClose={onClose}
      backdropBg="rgba(0,0,0,.45)"
      popupStyle={{ ...styles.dupeModalBox, maxWidth: "min(90vw, 640px)", maxHeight: "85dvh", display: "flex", flexDirection: "column" }}
    >
      <div style={{ ...styles.dupeModalHeader, padding: "18px 24px 14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <Search size={16} color="var(--cp-text-secondary)" strokeWidth={2} />
          <Dialog.Title render={<div />} style={{ ...styles.dupeModalTitle, marginBottom: 0 }}>Possible duplicates</Dialog.Title>
        </div>
        <Dialog.Description style={styles.dupeModalSub}>
          {pluralize(totalDupeEntries, "possible duplicate")}. Pick the version you want to keep.
        </Dialog.Description>
      </div>

      <div style={{ padding: "16px 24px", overflowY: "auto", flex: 1, minHeight: 0 }}>
        {pending.map(({ group, groupIndex }) => {
            const suggested = suggestedId(group);
            return (
            <div key={groupIndex} style={{
              border: "1px solid var(--cp-border)",
              borderRadius: 6,
              marginBottom: 16,
              background: "var(--cp-bg-card)",
              overflow: "hidden",
              boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
            }}>
              {/* Header */}
              <div style={{
                padding: "8px 16px",
                background: "var(--cp-bg-panel)",
                borderBottom: "1px solid var(--cp-border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
              }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: "var(--cp-text-muted)", letterSpacing: "0.04em" }}>
                  {group.entries.length} SIMILAR QUOTES
                </span>
                <span style={{ marginLeft: "auto", whiteSpace: "nowrap", fontSize: 12, color: "var(--cp-text-muted)" }}>
                  {Math.round(group.minScore * 100) === Math.round(group.maxScore * 100)
                    ? `${Math.round(group.maxScore * 100)}% match`
                    : `${Math.round(group.minScore * 100)}\u2013${Math.round(group.maxScore * 100)}% match`}
                </span>
                <button onClick={() => ignoreGroup(groupIndex)} style={dupeStyles.keepAll} className="hov-neutral-tint">
                  {group.entries.length === 2 ? "Keep both" : "Keep all"}
                </button>
              </div>

              {/* Entries — pick one to keep */}
              {group.entries.map((entry, entryIdx) => {
                const isSuggested = entry.id === suggested;
                const inCollections = collectionCount(entry.id);
                return (
                <div key={entry.id} className="dupe-entry" style={{
                  padding: "12px 16px",
                  borderBottom: entryIdx < group.entries.length - 1 ? "1px solid var(--cp-border)" : "none",
                  display: "flex",
                  alignItems: "center",
                  gap: 16,
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, color: "var(--cp-text)", lineHeight: 1.5, marginBottom: 4 }}>
                      &ldquo;{entry.text}&rdquo;
                    </div>
                    <div style={{ fontSize: 12, color: "var(--cp-text-muted)" }}>
                      {entry.source || "Unknown source"}
                      {entry.category && entry.category !== "Unknown" && (
                        <> · {entry.category}</>
                      )}
                      {isSuggested && <span style={dupeStyles.suggested}>Suggested</span>}
                    </div>
                    {(favorites.has(entry.id) || inCollections > 0) && (
                      <div style={dupeStyles.markers}>
                        {favorites.has(entry.id) && <span style={dupeStyles.marker}><Star size={12} fill="currentColor" aria-hidden="true" style={dupeStyles.star} /> Favorite</span>}
                        {inCollections > 0 && <span style={dupeStyles.marker}><Folder size={12} strokeWidth={1.75} aria-hidden="true" /> In {pluralize(inCollections, "collection")}</span>}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => keepOne(groupIndex, entry.id)}
                    style={{ ...dupeChoice, color: "var(--cp-accent)", whiteSpace: "nowrap", flexShrink: 0, ...(isSuggested ? dupeStyles.keepSuggested : {}) }}
                    className={isSuggested ? "hov-accent-solid" : "hov-accent-tint"}
                  >
                    Keep this one
                  </button>
                </div>
                );
              })}
            </div>
            );
        })}
      </div>

      <div style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        justifyContent: "space-between",
        alignItems: "center",
        padding: "16px 24px",
        borderTop: "1px solid var(--cp-border)",
        background: "var(--cp-bg-card)",
        flexShrink: 0,
      }}>
        <span style={{
          fontSize: 13,
          color: "var(--cp-text-muted)",
        }}>
          {pluralize(pending.length, "group")} left
        </span>
        <div className="dupe-actions" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginLeft: "auto" }}>
          <button
            onClick={removeAllDupes}
            style={{
              padding: "8px 20px",
              borderRadius: 4,
              border: "1px solid var(--cp-danger-border)",
              background: "transparent",
              color: "var(--cp-danger)",
              fontSize: 13,
              fontWeight: 500,
              fontFamily: "inherit",
              cursor: "pointer",
              display: "inline-flex",
              whiteSpace: "nowrap",
              alignItems: "center",
              gap: 6,
              transition: "all 0.15s ease",
            }}
            className="hov-danger-tint"
          >
            <Trash2 size={13} strokeWidth={2} />
            Keep suggested, remove rest
          </button>
          <button
            onClick={onClose}
            style={{
              padding: "8px 20px",
              borderRadius: 4,
              border: "none",
              background: CP_ACCENT,
              color: CP_ACCENT_ON,
              fontSize: 13,
              fontWeight: 500,
              fontFamily: "inherit",
              cursor: "pointer",
            }}
            className="hov-accent-solid"
          >
            Done
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
