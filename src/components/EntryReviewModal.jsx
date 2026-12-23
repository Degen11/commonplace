import { useState } from "react";
import { X, Check, ListChecks } from "lucide-react";
import { Dialog } from "@base-ui/react/dialog";
import { styles } from "./styles";
import ModalShell from "./ModalShell";
import { pluralize } from "../utils/helpers";

const linkBtn = { background: "none", border: "none", cursor: "pointer", color: "var(--cp-accent)", fontSize: 12, fontWeight: 500, fontFamily: "inherit", padding: 0 };

export default function EntryReviewModal({ lines, onConfirm, onCancel }) {
  const [selected, setSelected] = useState(() => new Set(lines.map((_, i) => i)));
  const [dontAskAgain, setDontAskAgain] = useState(false);

  const toggle = (i) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(lines.map((_, i) => i)));
  const selectNone = () => setSelected(new Set());

  const count = selected.size;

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
              <ListChecks size={15} strokeWidth={2} style={{ marginRight: 6, verticalAlign: -2 }} />
              Review entries before processing
            </Dialog.Title>
            <div style={styles.dupeModalSub}>
              Untick anything that isn’t a quote
            </div>
          </div>
          <Dialog.Close
            aria-label="Close"
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--cp-text-muted)", padding: 4 }}
          >
            <X size={16} strokeWidth={2} />
          </Dialog.Close>
        </div>
      </div>

      {/* Selection controls sit on top of the list they act on */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 20px", borderBottom: "1px solid var(--cp-border)", background: "var(--cp-bg-panel)", fontSize: 12, color: "var(--cp-text-muted)" }}>
        <span style={{ marginRight: "auto", fontVariantNumeric: "tabular-nums" }}>{count} of {lines.length} selected</span>
        <button onClick={selectAll} disabled={count === lines.length} style={{ ...linkBtn, opacity: count === lines.length ? 0.4 : 1 }}>Select all</button>
        <button onClick={selectNone} disabled={count === 0} style={{ ...linkBtn, opacity: count === 0 ? 0.4 : 1 }}>Select none</button>
      </div>

      {/* Entry list */}
      <div style={{ ...styles.dupeList, gap: 0, padding: "4px 20px" }}>
        {lines.map((line, i) => {
          const on = selected.has(i);
          return (
            <div
              key={i}
              role="checkbox"
              aria-checked={on}
              tabIndex={0}
              onClick={() => toggle(i)}
              onKeyDown={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(i); } }}
              style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "8px 0", cursor: "pointer", borderBottom: i < lines.length - 1 ? "1px solid var(--cp-border-light)" : "none" }}
            >
              <div style={{ ...styles.check, ...(on ? styles.checkOn : {}), marginTop: 2 }}>
                {on && <Check size={11} strokeWidth={3} color="#fff" />}
              </div>
              <div style={{ fontSize: 13, lineHeight: 1.5, color: on ? "var(--cp-text-secondary)" : "var(--cp-text-muted)", textDecoration: on ? "none" : "line-through", wordBreak: "break-word" }}>{line}</div>
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div style={{ padding: "12px 20px", borderTop: "1px solid var(--cp-border)", display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--cp-text-muted)", cursor: "pointer", marginRight: "auto" }}>
          <input type="checkbox" checked={dontAskAgain} onChange={(e) => setDontAskAgain(e.target.checked)} style={{ margin: 0, width: 14, height: 14, accentColor: "var(--cp-accent)" }} />
          Skip this step next time
        </label>
        <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
          <button className="edit-cancel" style={{ ...styles.editCancel, fontSize: 13, padding: "8px 12px", borderRadius: 4 }} onClick={onCancel}>Cancel</button>
          <button
            className="hov-accent-solid"
            style={{ ...styles.editSave, opacity: count === 0 ? 0.4 : 1, fontSize: 13, padding: "8px 16px", borderRadius: 4 }}
            disabled={count === 0}
            onClick={() => onConfirm(lines.filter((_, i) => selected.has(i)), dontAskAgain)}
          >
            Process {pluralize(count, "entry", "entries")}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
