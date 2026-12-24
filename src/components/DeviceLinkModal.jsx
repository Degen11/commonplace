import { useEffect, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Cloud, Copy, Check, Link2, Loader, RefreshCw, KeyRound } from "lucide-react";
import ModalShell from "./ModalShell";
import { styles, CP_ACCENT } from "./styles";
import { loadString, saveString } from "../utils/storage";
import { LS_DEVICE_ID, LS_SYNC_ENGAGED, COPY_PULSE_MS } from "../config";
import { apiRequest } from "../utils/api";
import { copyWithToast } from "../utils/shareLinks";
import { formatRelativeTime, pluralize } from "../utils/helpers";
import { deviceLinkStyles } from "./deviceLinkModalStyles";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// What the backup is really doing, in one line. "idle" means nothing has been
// sent since the app opened, so it doesn't claim a backup it can't vouch for.
function describeSync(syncStatus, lastSynced, quoteCount) {
  if (syncStatus === "error") return { color: "var(--cp-conf-low)", text: "Last backup didn’t go through" };
  if (syncStatus === "offline") return { color: "var(--cp-border-dim)", text: "You’re offline. Changes back up when you reconnect" };
  if (quoteCount === 0) return { color: "var(--cp-border-dim)", text: "No quotes to back up yet" };
  if (syncStatus === "syncing") return { color: "var(--cp-conf-medium)", text: "Backing up…" };
  if (syncStatus === "synced") return { color: "var(--cp-conf-high)", text: `${pluralize(quoteCount, "quote")} backed up`, when: formatRelativeTime(lastSynced) };
  return { color: "var(--cp-border-dim)", text: "Nothing sent since you opened the app" };
}

/**
 * Cloud-sync panel — opened from the SyncPill. Surfaces the anonymous device code
 * (previously invisible, making "cloud sync" effectively single-device) so users
 * can view/copy it and link a second device to the same synced data.
 *
 * Linking first checks that the pasted code has quotes behind it, so a typo can't
 * quietly point this browser at nothing. It then writes the code to LS_DEVICE_ID and reloads; on reload useSync
 * pulls that code's cloud data and merges it (by timestamp) with the local quotes,
 * so nothing is lost — the two devices converge on one record.
 */
export default function DeviceLinkModal({ onClose, syncStatus, lastSynced, quoteCount = 0, onSyncNow, showToast }) {
  const status = describeSync(syncStatus, lastSynced, quoteCount);
  const deviceId = loadString(LS_DEVICE_ID);
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState("");
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState(null);
  const syncDisabled = quoteCount === 0 || syncStatus === "syncing" || syncStatus === "offline";

  // Opening this panel is the user actively engaging with sync — from here on
  // a failed background backup is worth surfacing as an error in the header.
  useEffect(() => { saveString(LS_SYNC_ENGAGED, "1"); }, []);

  const copyCode = () => {
    if (!deviceId) return;
    copyWithToast(deviceId, showToast ?? (() => {}), "Device code copied").then(ok => {
      if (!ok) return;
      setCopied(true);
      setTimeout(() => setCopied(false), COPY_PULSE_MS);
    });
  };

  const link = async () => {
    if (linking) return;
    const cleaned = code.trim().toLowerCase();
    if (!UUID_RE.test(cleaned)) {
      setLinkError("That isn’t a full device code. Copy it again from Cloud sync on your other device.");
      return;
    }
    if (cleaned === deviceId) {
      setLinkError("That’s this device’s own code. Paste the one from your other device.");
      return;
    }
    setLinking(true);
    setLinkError(null);
    try {
      const data = await apiRequest("/api/sync", { headers: { "X-Device-Id": cleaned } });
      if (!data?.quotes?.length) {
        setLinkError("There are no quotes backed up under that code. On your other device, open Cloud sync, press Sync now, then try again.");
        setLinking(false);
        return;
      }
    } catch (err) {
      setLinkError(err.generic ? "Couldn’t check that code just now. Try again in a moment." : err.message);
      setLinking(false);
      return;
    }
    // Persist the new code and reload — useSync reads LS_DEVICE_ID at module load,
    // so a reload is the clean way to re-point sync at the linked device.
    if (!saveString(LS_DEVICE_ID, cleaned)) {
      setLinkError("Couldn’t save the code. This browser may be blocking storage.");
      setLinking(false);
      return;
    }
    window.location.reload();
  };

  const label = { fontSize: 11, fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--cp-text-muted)", marginBottom: 6 };
  const control = { height: 34, borderRadius: 4, fontSize: 13 };
  const boxRow = { display: "flex", gap: 8, alignItems: "center" };

  return (
    <ModalShell onClose={onClose} popupStyle={{ ...styles.confirmBox, maxWidth: "min(92vw, 440px)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <div style={{ width: 36, height: 36, borderRadius: 6, background: "var(--cp-bg-tab)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Cloud size={20} style={{ color: "var(--cp-accent)" }} strokeWidth={2} />
        </div>
        <Dialog.Title render={<p />} style={{ fontSize: 15, fontWeight: 700 }}>Cloud sync</Dialog.Title>
      </div>

      <Dialog.Description style={{ fontSize: 13, color: "var(--cp-text-muted)", marginBottom: 18, lineHeight: 1.5 }}>
        Your quotes back up under an anonymous code, no account needed. Use the code to see them on another device.
      </Dialog.Description>

      {deviceId ? (
        <>
          <div style={deviceLinkStyles.status}>
            <span aria-hidden="true" style={{ ...deviceLinkStyles.dot, background: status.color }} />
            <span role="status" style={deviceLinkStyles.statusText}>
              <span style={deviceLinkStyles.statusMain}>{status.text}</span>{status.when && ` ${status.when}`}
            </span>
            {onSyncNow && (
              <button
                type="button"
                className="hdr-btn"
                disabled={syncDisabled}
                onClick={onSyncNow}
                style={{ ...deviceLinkStyles.syncNow, ...(syncDisabled ? { opacity: 0.4, cursor: "default" } : {}) }}
              >
                <RefreshCw size={12} strokeWidth={2} aria-hidden="true" className={syncStatus === "syncing" ? "spin" : undefined} /> {syncStatus === "syncing" ? "Syncing…" : "Sync now"}
              </button>
            )}
          </div>

          <div style={{ marginBottom: 18 }}>
            <div style={label}>This device's code</div>
            <div style={boxRow}>
              <code style={{ flex: 1, minWidth: 0, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", color: "var(--cp-text-secondary)", background: "var(--cp-bg-panel)", border: "1px solid var(--cp-border)", ...control, fontSize: 12, lineHeight: "32px", padding: "0 10px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {deviceId}
              </code>
              <button
                type="button"
                aria-label="Copy device code"
                className="ui-tip ui-tip-below"
                data-tip={copied ? "Copied" : "Copy"}
                style={{ ...styles.confirmCancel, ...control, width: 88, padding: 0, justifyContent: "center", display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0 }}
                onClick={copyCode}
              >
                {copied ? <Check size={14} strokeWidth={2.5} color="var(--cp-conf-high)" /> : <Copy size={14} strokeWidth={2} />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p style={deviceLinkStyles.keepPrivate}>
              <KeyRound size={13} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              Keep this private. It gives full access to your quotes.
            </p>
          </div>

          <div style={{ marginBottom: 4, paddingTop: 18, borderTop: "1px solid var(--cp-border-light)" }}>
            <div style={label}>Have a code from another device?</div>
            <div style={boxRow}>
              <input
                value={code}
                onChange={e => { setCode(e.target.value); setLinkError(null); }}
                disabled={linking}
                aria-invalid={!!linkError}
                aria-describedby="device-link-note"
                onKeyDown={e => { if (e.key === "Enter") link(); }}
                placeholder="Paste a device code…"
                aria-label="Device code to link"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                style={{ ...styles.editIn, ...control, fontSize: 12, border: `1px solid ${linkError ? "var(--cp-danger)" : "var(--cp-border)"}`, background: "var(--cp-bg-input)", color: "var(--cp-text)", flex: 1, minWidth: 0, padding: "0 10px", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}
              />
              <button
                type="button"
                disabled={!code.trim() || linking}
                style={{ ...styles.confirmYes, ...control, width: 88, padding: 0, justifyContent: "center", background: CP_ACCENT, opacity: code.trim() && !linking ? 1 : 0.4, display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0 }}
                onClick={link}
              >
                {linking ? <><Loader size={14} strokeWidth={2} className="spin" aria-hidden="true" /> Linking</> : <><Link2 size={14} strokeWidth={2} /> Link</>}
              </button>
            </div>
            <p id="device-link-note" {...(linkError ? { role: "alert" } : {})} style={{ fontSize: 12, color: linkError ? "var(--cp-danger)" : "var(--cp-text-muted)", marginTop: 8, lineHeight: 1.5 }}>
              {linkError || "Paste the code from your other device. Both sets of quotes merge and nothing is deleted. The page reloads to sync."}
            </p>
          </div>
        </>
      ) : (
        <p style={{ fontSize: 13, color: "var(--cp-warning-text)", background: "var(--cp-warning-bg)", border: "1px solid var(--cp-warning-border)", borderRadius: 4, padding: "10px 12px", lineHeight: 1.5 }}>
          Cloud sync is unavailable — this browser is blocking local storage (e.g. private mode), so no device code could be created.
        </p>
      )}

      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 20 }}>
        <button type="button" className="confirm-cancel" style={{ ...styles.confirmCancel, borderRadius: 4, padding: "8px 20px" }} onClick={onClose}>Done</button>
      </div>
    </ModalShell>
  );
}
