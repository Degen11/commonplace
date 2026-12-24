import { useState } from "react";
import { X, Check } from "lucide-react";
import { Dialog } from "@base-ui/react/dialog";
import { styles, pickOn } from "./styles";
import ModalShell from "./ModalShell";
import { EXTRACT_MODES } from "../data/constants";
import { pluralize } from "../utils/helpers";

const linkBtn = { background: "none", border: "none", cursor: "pointer", color: "var(--cp-accent)", fontSize: 12, fontWeight: 500, fontFamily: "inherit", padding: 0 };

export default function UrlPreviewModal({ preview, onConfirm, onCancel, onRefetch, currentMode }) {
  const [selectedLines, setSelectedLines] = useState(() => new Set(preview.lines?.map((_, i) => i) ?? []));
  const [mode, setMode] = useState(currentMode || "all");
  const [refetching, setRefetching] = useState(false);
  const [refetchError, setRefetchError] = useState(null); // { mode, message }

  // Re-select all lines when preview.lines changes (e.g. after refetch with different mode)
  const [prevLines, setPrevLines] = useState(preview.lines);
  if (preview.lines !== prevLines) {
    setPrevLines(preview.lines);
    setSelectedLines(new Set(preview.lines?.map((_, i) => i) ?? []));
  }

  const toggleLine = (i) => {
    setSelectedLines(prev => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const selectAll = () => setSelectedLines(new Set(preview.lines?.map((_, i) => i) ?? []));
  const selectNone = () => setSelectedLines(new Set());

  const handleModeChange = async (newMode) => {
    if (newMode === mode || refetching) return;
    const previousMode = mode;
    setMode(newMode);
    setRefetchError(null);
    if (!onRefetch) return;
    setRefetching(true);
    try {
      await onRefetch(newMode);
    } catch (err) {
      // The lines on screen are still the old mode's
      setMode(previousMode);
      setRefetchError({ mode: newMode, message: err.message });
    }
    setRefetching(false);
  };

  const selectedCount = selectedLines.size;
  const lines = preview.lines ?? [];

  return (
    <ModalShell
      onClose={onCancel}
      backdropBg="rgba(0,0,0,.45)"
      backdropExtra={{ backdropFilter: "none", WebkitBackdropFilter: "none", animation: "overlayFade .15s ease-out" }}
      containerExtra={{ animation: "fadeUp .15s ease-out" }}
      popupStyle={{ ...styles.dupeModalBox, maxWidth: "min(90vw, 640px)" }}
    >
            {/* Header */}
            <div style={styles.dupeModalHeader}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <Dialog.Title render={<div />} style={styles.dupeModalTitle}>
                    Choose what to import
                  </Dialog.Title>
                  {preview.title && (
                    <div style={{ ...styles.dupeModalSub, marginTop: 2 }}>{preview.title}</div>
                  )}
                </div>
                <Dialog.Close
                  aria-label="Close"
                  style={{ background: "none", border: "none", cursor: "pointer", color: "var(--cp-text-muted)", padding: 4 }}
                >
                  <X size={16} strokeWidth={2} />
                </Dialog.Close>
              </div>

              {/* Extraction mode selector */}
              <div style={{ display: "flex", gap: 4, marginTop: 12, flexWrap: "wrap" }}>
                {EXTRACT_MODES.map(m => (
                  <button
                    key={m.value}
                    onClick={() => handleModeChange(m.value)}
                    aria-pressed={mode === m.value}
                    disabled={refetching}
                    className="ui-tip ui-tip-below"
                    data-tip={m.desc}
                    style={{
                      padding: "4px 10px",
                      borderRadius: 50,
                      border: "1px solid var(--cp-border)", background: "var(--cp-bg-card)", color: "var(--cp-text-muted)",
                      ...(mode === m.value ? pickOn : {}),
                      fontSize: 11,
                      fontWeight: mode === m.value ? 600 : 500,
                      cursor: "pointer",
                      fontFamily: "inherit",
                      transition: "all .15s",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Selection controls sit on top of the list they act on, as in EntryReviewModal */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 20px", borderBottom: "1px solid var(--cp-border)", background: "var(--cp-bg-panel)", fontSize: 12, color: "var(--cp-text-muted)" }}>
              <span style={{ marginRight: "auto", fontVariantNumeric: "tabular-nums" }}>{refetching ? "Updating…" : `${selectedCount} of ${lines.length} selected`}</span>
              <button onClick={selectAll} disabled={selectedCount === lines.length} style={{ ...linkBtn, opacity: selectedCount === lines.length ? 0.4 : 1 }}>Select all</button>
              <button onClick={selectNone} disabled={selectedCount === 0} style={{ ...linkBtn, opacity: selectedCount === 0 ? 0.4 : 1 }}>Select none</button>
            </div>

            {refetchError && (
              <div role="alert" style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 20px", borderBottom: "1px solid var(--cp-border)", background: "var(--cp-danger-bg)", fontSize: 12, lineHeight: 1.5, color: "var(--cp-text-secondary)" }}>
                <span style={{ marginRight: "auto" }}>{refetchError.message}</span>
                <button onClick={() => handleModeChange(refetchError.mode)} style={{ ...linkBtn, flexShrink: 0 }}>Try again</button>
              </div>
            )}

            {/* Content. The old lines stay, dimmed, while another mode loads */}
            <div aria-busy={refetching} style={{ ...styles.dupeList, gap: 0, padding: "4px 20px", transition: "opacity .15s", ...(refetching ? { opacity: 0.45, pointerEvents: "none" } : {}) }}>
              {lines.length === 0 ? (
                <div style={{ textAlign: "center", padding: 32, color: "var(--cp-text-muted)", fontSize: 13 }}>
                  Nothing on the page fits this choice. Try another one above.
                </div>
              ) : (
                lines.map((line, i) => {
                  const on = selectedLines.has(i);
                  return (
                    <div
                      key={i}
                      role="checkbox"
                      aria-checked={on}
                      tabIndex={0}
                      onClick={() => toggleLine(i)}
                      onKeyDown={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggleLine(i); } }}
                      style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "8px 0", cursor: "pointer", borderBottom: i < lines.length - 1 ? "1px solid var(--cp-border-light)" : "none" }}
                    >
                      <div style={{ ...styles.check, ...(on ? styles.checkOn : {}), marginTop: 2 }}>
                        {on && <Check size={11} strokeWidth={3} />}
                      </div>
                      <div style={{ fontSize: 13, lineHeight: 1.5, color: on ? "var(--cp-text-secondary)" : "var(--cp-text-muted)", textDecoration: on ? "none" : "line-through", wordBreak: "break-word" }}>{line}</div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div style={{
              padding: "12px 20px",
              borderTop: "1px solid var(--cp-border)",
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: 8,
            }}>
              <div style={{ display: "flex", gap: 6 }}>
                <button className="edit-cancel" style={{ ...styles.editCancel, fontSize: 13, padding: "8px 12px", borderRadius: 4 }} onClick={onCancel}>Cancel</button>
                <button
                  className="hov-accent-solid"
                  style={{ ...styles.editSave, opacity: selectedCount === 0 || refetching ? 0.4 : 1, fontSize: 13, padding: "8px 16px", borderRadius: 4 }}
                  disabled={selectedCount === 0 || refetching}
                  onClick={() => {
                    const selected = lines.filter((_, i) => selectedLines.has(i));
                    onConfirm(selected);
                  }}
                >
                  Use {pluralize(selectedCount, "entry", "entries")}
                </button>
              </div>
            </div>
    </ModalShell>
  );
}

