import StatsPanel from "./StatsPanel";
import ModalShell from "./ModalShell";

export default function StatsOverlay({
  quotes, computedStats, cc, customCats,
  onClose, onStartReview,
}) {
  return (
    <ModalShell
      onClose={onClose}
      label="Collection statistics"
      backdropExtra={{ backdropFilter: "none", WebkitBackdropFilter: "none", animation: "overlayFade .15s ease-out" }}
      popupStyle={{ background: "var(--cp-bg-panel)", borderRadius: 6, maxWidth: "min(90vw, 720px)", width: "100%" }}
    >
      <StatsPanel quotes={quotes} computedStats={computedStats} cc={cc} customCats={customCats} onClose={onClose} onStartReview={onStartReview} />
    </ModalShell>
  );
}
