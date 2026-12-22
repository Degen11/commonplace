import { Dialog } from "@base-ui/react/dialog";
import { styles, CP_ACCENT } from "./styles";
import { dupeModalStyles } from "./dupeModalStyles";
import { Search } from "lucide-react";
import ModalShell from "./ModalShell";
import { pluralize } from "../utils/helpers";

export default function DupeModal(props) {
  if (props.pendingDupes.length === 0) return null;
  return <DupeModalInner {...props} />;
}

function DupeModalInner({ pendingDupes, dupeDecisions, setDupeDecision, onContinue }) {
  const keptCount = Object.values(dupeDecisions).filter(d => d === "keep" || d === "merge").length;

  return (
    <ModalShell
      onClose={onContinue}
      backdropBg="rgba(0,0,0,.45)"
      popupStyle={{ ...styles.dupeModalBox, maxHeight: "85vh", display: "flex", flexDirection: "column" }}
    >
      <div style={{ ...styles.dupeModalHeader, padding: "18px 24px 14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <Search size={16} color="var(--cp-text-secondary)" strokeWidth={2} />
          <Dialog.Title render={<div />} style={{ ...styles.dupeModalTitle, marginBottom: 0 }}>Possible duplicates</Dialog.Title>
        </div>
        <Dialog.Description style={styles.dupeModalSub}>
          We found {pluralize(pendingDupes.length, "entry", "entries")} similar to ones already in your collection.
        </Dialog.Description>
      </div>

      <div style={{ ...styles.dupeList, padding: "16px 24px", gap: 16, overflowY: "auto", flex: 1, minHeight: 0 }}>
        {pendingDupes.map((dupe, i) => {
          const decision = dupeDecisions[i];
          const isKeep = decision === "keep";
          const isMerge = decision === "merge";
          const isSkip = decision === "skip";

          return (
            <div key={i} style={{
              border: "1px solid var(--cp-border)",
              borderRadius: 6,
              flexShrink: 0,
              background: "var(--cp-bg-card)",
              overflow: "hidden",
              boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
            }}>
              {/* Comparison header */}
              <div className="dupe-compare" style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                borderBottom: "1px solid var(--cp-border)",
                background: "var(--cp-bg-panel)",
              }}>
                <div style={{
                  padding: "8px 16px",
                  fontSize: 11,
                  fontWeight: 600,
                  color: "var(--cp-text-muted)",
                  letterSpacing: 0.5,
                  borderRight: "1px solid var(--cp-border)",
                }}>
                  EXISTING
                </div>
                <div style={{
                  padding: "8px 16px",
                  fontSize: 11,
                  fontWeight: 600,
                  color: "var(--cp-text-muted)",
                  letterSpacing: 0.5,
                }}>
                  NEW
                </div>
              </div>

              {/* Content */}
              <div className="dupe-compare" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", maxHeight: 200, overflowY: "auto" }}>
                <div style={{
                  padding: 16,
                  background: "var(--cp-bg-panel)",
                  borderRight: "1px solid var(--cp-border)",
                }}>
                  <div style={{ fontSize: 14, color: "var(--cp-text)", lineHeight: 1.5, marginBottom: 6 }}>
                    “{dupe.matchedText}”
                  </div>
                  {dupe.matchedSource && (
                    <div style={{ fontSize: 12, color: "var(--cp-text-muted)" }}>
                      — {dupe.matchedSource}
                    </div>
                  )}
                </div>
                <div style={{ padding: 16, background: "var(--cp-bg-card)" }}>
                  <div style={{ fontSize: 14, color: "var(--cp-text)", lineHeight: 1.5, marginBottom: 6 }}>
                    “{dupe.incoming.text}”
                  </div>
                  {dupe.incoming.hint && (
                    <div style={{ fontSize: 12, color: "var(--cp-text-muted)" }}>
                      — {dupe.incoming.hint}
                    </div>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 6,
                padding: "10px 16px",
                borderTop: "1px solid var(--cp-border)",
                justifyContent: "flex-end",
              }}>
                <button
                  onClick={() => setDupeDecision(i, "keep")}
                  aria-pressed={isKeep}
                  style={isKeep ? dupeModalStyles.choiceOn : dupeModalStyles.choice}
                  className={isKeep ? undefined : "hov-accent-tint"}
                >
                  Keep both
                </button>
                {dupe.matchedSource && dupe.incoming.hint && dupe.matchedSource !== dupe.incoming.hint && (
                  <button
                    onClick={() => setDupeDecision(i, "merge")}
                    aria-pressed={isMerge}
                  style={isMerge ? dupeModalStyles.choiceOn : dupeModalStyles.choice}
                    className={isMerge ? "ui-tip" : "ui-tip hov-accent-tint"}
                    data-tip="Keep new entry, combine sources"
                  >
                    Merge sources
                  </button>
                )}
                <button
                  onClick={() => setDupeDecision(i, "skip")}
                  aria-pressed={isSkip}
                  style={isSkip ? dupeModalStyles.choiceOn : dupeModalStyles.choice}
                  className={isSkip ? undefined : "hov-neutral-tint"}
                >
                  Skip new
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{
        display: "flex",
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
          {keptCount} added, {pendingDupes.length - keptCount} skipped
        </span>
        <button
          onClick={onContinue}
          style={{
            padding: "8px 20px",
            fontFamily: "inherit",
            borderRadius: 4,
            border: "none",
            background: CP_ACCENT,
            color: "white",
            fontSize: 13,
            fontWeight: 500,
            cursor: "pointer",
          }}
          className="hov-accent-solid"
        >
          Continue
        </button>
      </div>
    </ModalShell>
  );
}
