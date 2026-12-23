import { X } from "lucide-react";
import { Dialog } from "@base-ui/react/dialog";
import { FONT_SANS } from "./styles";
import ModalShell from "./ModalShell";
import { MOD_KEY } from "../utils/helpers";


const SHORTCUTS = [
  { section: "Navigation" },
  { keys: ["J"], desc: "Next quote" },
  { keys: ["K"], desc: "Previous quote" },
  { keys: ["/"], desc: "Search" },
  { keys: ["?"], desc: "Show or hide this panel" },
  { section: "Selecting" },
  { keys: [MOD_KEY, "A"], desc: "Select all visible quotes" },
  { keys: ["Shift", "Click"], desc: "Select a range in table view" },
  { keys: ["Long press"], desc: "Select a quote on mobile" },
  { section: "Actions" },
  { keys: ["N"], desc: "Quick add a quote" },
  { keys: ["F"], desc: "Favorite selected" },
  { keys: ["D"], desc: "Delete selected" },
  { section: "Editing" },
  { keys: ["Enter"], desc: "Save inline edit" },
  { keys: ["Esc"], desc: "Close, or clear selection and search" },
];

export default function ShortcutsModal({ onClose }) {
  return (
    <ModalShell
      onClose={onClose}
      popupStyle={{
        background: "var(--cp-bg-card)", borderRadius: 6, padding: 0,
        maxWidth: "min(90vw, 420px)", width: "100%", overflow: "hidden",
      }}
    >
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "16px 20px 12px", borderBottom: "1px solid var(--cp-border)",
      }}>
        <Dialog.Title render={<h2 />} style={{ fontSize: 16, fontWeight: 700, color: "var(--cp-text-secondary)", fontFamily: FONT_SANS }}>
          Keyboard shortcuts
        </Dialog.Title>
        <Dialog.Close
          aria-label="Close"
          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--cp-text-muted)", padding: 4, borderRadius: 4 }}
        >
          <X size={16} strokeWidth={2} />
        </Dialog.Close>
      </div>
      <div style={{ padding: "16px 20px 20px", display: "flex", flexDirection: "column", gap: 0 }}>
        {SHORTCUTS.map((s, i) => s.section ? (
          <div key={i} style={{
            fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em",
            color: "var(--cp-text-muted)", padding: i === 0 ? "0 0 4px" : "16px 0 4px",
          }}>
            {s.section}
          </div>
        ) : (
          <div key={i} style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            padding: "4px 0",
          }}>
            <span style={{ fontSize: 13, color: "var(--cp-text-secondary)" }}>{s.desc}</span>
            <div style={{ display: "flex", gap: 4 }}>
              {s.keys.map((k, j) => (
                <kbd key={j} style={{
                  display: "inline-flex", alignItems: "center", justifyContent: "center",
                  minWidth: 24, height: 24,
                  padding: "0 7px",
                  fontSize: 12,
                  fontWeight: 500,
                  fontFamily: "inherit",
                  color: "var(--cp-text-secondary)",
                  background: "var(--cp-bg-tab)",
                  border: "1px solid var(--cp-border)",
                  borderRadius: 4,
                  whiteSpace: "nowrap",
                }}>
                  {k}
                </kbd>
              ))}
            </div>
          </div>
        ))}
      </div>
    </ModalShell>
  );
}
