import { Dialog } from "@base-ui/react/dialog";
import { styles, CP_ACCENT, CP_ACCENT_ON } from "./styles";
import { dupeModalStyles } from "./dupeModalStyles";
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
      popupStyle={{ ...styles.dupeModalBox, maxHeight: "85dvh", display: "flex", flexDirection: "column" }}
    >
      <div style={{ ...styles.dupeModalHeader, padding: "18px 24px 14px" }}>
        <Dialog.Title render={<div />} style={{ ...styles.dupeModalTitle, color: "var(--cp-text)", marginBottom: 4 }}>Possible duplicates</Dialog.Title>
        <Dialog.Description style={styles.dupeModalSub}>
          {pluralize(pendingDupes.length, "entry looks", "entries look")} like quotes you already have. Differences are highlighted.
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
              {/* Side by side, or stacked on phones. The 1px gap shows through as the divider */}
              <div className="dupe-compare" style={dupeModalStyles.compare}>
                <div style={{ background: "var(--cp-bg-panel)" }}>
                  <div style={dupeModalStyles.colLabel}>In your collection</div>
                  <div style={dupeModalStyles.text}>“{dupe.matchedText}”</div>
                  {dupe.matchedSource && <div style={dupeModalStyles.source}>— {dupe.matchedSource}</div>}
                </div>
                <div style={{ background: "var(--cp-bg-card)" }}>
                  <div style={dupeModalStyles.colLabel}>New entry</div>
                  <div style={dupeModalStyles.text}>“<Changes from={dupe.matchedText} to={dupe.incoming.text} />”</div>
                  {dupe.incoming.hint && <div style={dupeModalStyles.source}>— <Changes from={dupe.matchedSource} to={dupe.incoming.hint} /></div>}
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
                {isMerge && <span style={dupeModalStyles.mergeNote}>Will be added with the source “{dupe.incoming.hint} / {dupe.matchedSource}”</span>}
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
          {pendingDupes.length > keptCount && `${pluralize(pendingDupes.length - keptCount, "entry", "entries")} will be skipped`}
        </span>
        <button
          onClick={onContinue}
          style={{
            padding: "8px 20px",
            fontFamily: "inherit",
            borderRadius: 4,
            border: "none",
            background: CP_ACCENT,
            color: CP_ACCENT_ON,
            fontSize: 13,
            fontWeight: 500,
            cursor: "pointer",
          }}
          className="hov-accent-solid"
        >
          {keptCount === 0 ? "Skip and continue" : `Add ${pluralize(keptCount, "entry", "entries")}`}
        </button>
      </div>
    </ModalShell>
  );
}

// Curly vs straight quotes aren't a difference worth pointing at
const sameWord = w => w.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');

// Tints the words in the new entry that the saved quote doesn't have
function Changes({ from, to }) {
  const known = new Set((from || "").split(/\s+/).map(sameWord));
  return to.split(/(\s+)/).map((w, i) => /\S/.test(w) && !known.has(sameWord(w))
    ? <mark key={i} style={dupeModalStyles.changed}>{w}</mark>
    : w);
}
