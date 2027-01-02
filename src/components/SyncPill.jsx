import { useState } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { loadString } from "../utils/storage";
import { formatRelativeTime } from "../utils/helpers";
import { LS_SYNC_ENGAGED } from "../config";
import { Z } from "../data/constants";
import { CLR_GREEN } from "./styles";

export default function SyncPill({ syncStatus, lastSynced, onManualSync, onOpenSync, pillStyles }) {
  const [hovered, setHovered] = useState(false);
  // A tap counts as both hover and focus, which left the tip stuck on screen
  const show = () => { if (!window.matchMedia?.("(hover: none)")?.matches) setHovered(true); };

  if (syncStatus === "idle") return null;

  // Sync runs automatically in the background from the first device — nobody
  // explicitly turned it on. Don't surface a red "error" for that silent,
  // best-effort backup until the user has actually engaged with sync (opened
  // the device link panel, or restored data from a linked device). Until
  // then a failed background push is a non-event, not a broken feature.
  const hasEngagedSync = loadString(LS_SYNC_ENGAGED) === "1";
  if (syncStatus === "error" && !hasEngagedSync) return null;

  const isError = syncStatus === "error";
  const isSyncing = syncStatus === "syncing";
  const isSynced = syncStatus === "synced";
  const isOffline = syncStatus === "offline";

  // Clicking the pill opens the sync panel (device linking + retry) when available;
  // otherwise the error pill falls back to an immediate retry.
  const onClick = onOpenSync || (isError ? onManualSync : undefined);
  const interactive = !!onClick;

  const baseStyle = isSyncing || isOffline ? pillStyles.syncing
    : isSynced ? pillStyles.synced
    : pillStyles.error;

  const style = {
    ...baseStyle,
    ...(interactive ? { cursor: "pointer" } : {}),
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
  };

  const label = isSyncing ? "Saving…"
    : isOffline ? "Offline"
    : isError ? "Sync error"
    : "Saved";

  const tooltip = isOffline
    ? "Changes are saved in this browser until you\u2019re back online"
    : onOpenSync
    ? (isError ? "Sync failed — open sync options" : "Cloud sync — link a device")
    : isError
    ? "Click to retry"
    : isSyncing
    ? "Saving changes\u2026"
    : lastSynced
    ? `Last saved ${formatRelativeTime(lastSynced)}`
    : null;

  // Interactive states render a real <button> so the action is reachable by
  // keyboard and announced by screen readers; otherwise stay a plain <span>.
  const Pill = interactive ? "button" : "span";
  const ariaLabel = onOpenSync
    ? (isError ? "Sync failed — open cloud sync options" : isOffline ? "Offline — open cloud sync options" : "Cloud sync options")
    : "Sync failed — retry";

  return (
    <Pill
      className={interactive ? "tap-area" : undefined}
      style={style}
      aria-live="polite"
      aria-atomic="true"
      {...(interactive ? { type: "button", "aria-label": ariaLabel } : {})}
      onClick={onClick}
      onMouseEnter={show}
      onMouseLeave={() => setHovered(false)}
      onFocus={show}
      onBlur={() => setHovered(false)}
    >
      {isError && <RefreshCw size={10} strokeWidth={2} />}
      {isOffline && <CloudOff size={11} strokeWidth={2} aria-hidden="true" />}
      {isSynced && <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: "50%", background: CLR_GREEN, flexShrink: 0 }} />}
      {label}
      {hovered && tooltip && (
        <span style={{
          position: "absolute",
          top: "calc(100% + 6px)",
          left: "50%",
          transform: "translateX(-50%)",
          whiteSpace: "nowrap",
          fontSize: 11,
          fontWeight: 500,
          color: "#fff",
          background: "var(--cp-toast-bg)",
          padding: "4px 10px",
          borderRadius: 6,
          zIndex: Z.TOOLTIP,
          pointerEvents: "none",
          boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
        }}>
          {tooltip}
        </span>
      )}
    </Pill>
  );
}
