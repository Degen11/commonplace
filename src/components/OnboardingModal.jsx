import { useState, createElement } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { motion, AnimatePresence } from "motion/react";
import { ListChecks, Layers, Gauge, ArrowRight } from "lucide-react";
import { LS_ONBOARDED, MOBILE_BREAKPOINT_PX } from "../config";
import { loadString, saveString } from "../utils/storage";
import { CP_ACCENT, FONT_SANS, CP_ACCENT_ON } from "./styles";
import ModalShell from "./ModalShell";
import ConfidenceTag from "./ConfidenceTag";

const STEPS = [
  {
    Icon: ListChecks,
    title: "Your quotes, organized",
    body: "Each entry was checked against a local database of 3,700+ quotes, looked up online, or identified by AI. Click any source or category cell to fix it by hand.",
    mobileBody: "Each entry was checked against a local database of 3,700+ quotes, looked up online, or identified by AI. Tap any source or category to fix it by hand.",
  },
  {
    Icon: Gauge,
    title: "Confidence levels",
    body: "The label beside a source shows how sure we are. Sort by “Needs attention first” to fix the shaky ones.",
    levels: [["Steve Jobs", null, "Confident match"], ["Oscar Wilde", "medium", "Might be wrong"], ["Will Durant", "low", "Likely wrong"]],
  },
  {
    Icon: Layers,
    title: "Stay organized",
    body: "A few things worth knowing as your library grows.",
    tips: [
      ["Group quotes", "Drag them onto a collection"],
      ["Select several", "Shift+click two checkboxes"],
      ["Take them with you", "Export, top right"],
      ["See every shortcut", "Press ?"],
    ],
    // No dragging, Shift key or keyboard shortcuts on a phone
    mobileTips: [
      ["Select several", "Press and hold a quote"],
      ["Group quotes", "Select, then Collection"],
      ["Take them with you", "Export, top right"],
    ],
  },
];

export default function OnboardingModal() {
  const [show, setShow] = useState(() => !loadString(LS_ONBOARDED));
  const [step, setStep] = useState(0);

  const dismiss = () => {
    setShow(false);
    saveString(LS_ONBOARDED, "1");
  };

  const next = () => {
    if (step < STEPS.length - 1) setStep(s => s + 1);
    else dismiss();
  };

  if (!show) return null;

  const current = STEPS[step];
  const isPhone = window.innerWidth < MOBILE_BREAKPOINT_PX;
  const tips = current.tips && (isPhone ? current.mobileTips : current.tips);
  const isLast = step === STEPS.length - 1;

  return (
    <ModalShell
      onClose={dismiss}
      containerExtra={{ fontFamily: FONT_SANS }}
      popupStyle={{
        background: "var(--cp-bg-card)", borderRadius: 6, padding: 28,
        maxWidth: 420, width: "100%",
      }}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, scale: 0.95, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ type: "spring", stiffness: 400, damping: 30, mass: 0.8 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 6,
              background: "var(--cp-select)", color: "var(--cp-select-text)", display: "flex",
              alignItems: "center", justifyContent: "center",
            }}>
              {createElement(current.Icon, { size: 20, strokeWidth: 1.5 })}
            </div>
            <Dialog.Title render={<h3 />} style={{ fontSize: 18, fontWeight: 700, color: "var(--cp-text)", letterSpacing: "-0.02em" }}>
              {current.title}
            </Dialog.Title>
          </div>
          <Dialog.Description style={{ fontSize: 14, lineHeight: 1.65, color: "var(--cp-text-secondary)", marginBottom: current.example || current.levels || tips ? 14 : 24 }}>
            {(isPhone && current.mobileBody) || current.body}
          </Dialog.Description>
          {current.levels && (
            <div style={{ border: "1px solid var(--cp-border)", borderRadius: 6, marginBottom: 24 }}>
              {current.levels.map(([src, level, note], i) => (
                <div key={src} style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 12px", fontSize: 13, whiteSpace: "nowrap", borderTop: i ? "1px solid var(--cp-border)" : "none" }}>
                  <span style={{ fontWeight: 500, color: "var(--cp-text-secondary)" }}>{src}</span>
                  {level && <ConfidenceTag confidence={level} />}
                  <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--cp-text-muted)" }}>{note}</span>
                </div>
              ))}
            </div>
          )}
          {tips && (
            <div style={{ border: "1px solid var(--cp-border)", borderRadius: 6, marginBottom: 24 }}>
              {tips.map(([what, how], i) => (
                <div key={what} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 8px", padding: "9px 12px", fontSize: 13, whiteSpace: "nowrap", borderTop: i ? "1px solid var(--cp-border)" : "none" }}>
                  <span style={{ fontWeight: 500, color: "var(--cp-text-secondary)" }}>{what}</span>
                  <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--cp-text-muted)" }}>{how}</span>
                </div>
              ))}
            </div>
          )}
          {current.example && (
            <pre style={{
              fontSize: 12, lineHeight: 1.6, padding: "10px 12px",
              background: "var(--cp-bg-panel)", border: "1px solid var(--cp-border-light)",
              borderRadius: 4, color: "var(--cp-text-muted)", marginBottom: 24,
              whiteSpace: "pre-wrap", fontFamily: "'SF Mono','DM Mono',Menlo,monospace",
            }}>
              {current.example}
            </pre>
          )}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", gap: 6 }}>
              {STEPS.map((_, i) => (
                <div key={i} style={{
                  width: 8, height: 8, borderRadius: "50%",
                  background: i === step ? "var(--cp-accent)" : "var(--cp-border)",
                  transition: "background .2s",
                }} />
              ))}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                className="modal-btn"
                onClick={isLast ? () => setStep(s => s - 1) : dismiss}
                style={{
                  padding: "8px 10px", borderRadius: 4, border: "none",
                  background: "transparent", color: "var(--cp-text-muted)",
                  fontSize: 13, cursor: "pointer", fontFamily: "inherit",
                }}
              >
                {isLast ? "Back" : "Skip"}
              </button>
              <button
                className="modal-btn"
                onClick={next}
                autoFocus
                style={{
                  padding: "8px 16px", borderRadius: 4, border: "none",
                  background: CP_ACCENT, color: CP_ACCENT_ON,
                  fontSize: 13, fontWeight: 500, cursor: "pointer", fontFamily: "inherit",
                  display: "inline-flex", alignItems: "center", gap: 6,
                }}
              >
                {isLast ? "Start browsing" : <>Next <ArrowRight size={14} strokeWidth={2} /></>}
              </button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </ModalShell>
  );
}
