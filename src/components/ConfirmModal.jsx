import { Dialog } from "@base-ui/react/dialog";
import { styles } from "./styles";
import ModalShell from "./ModalShell";

// One padding, radius and no-wrap rule for every button in the row
const btn = { ...styles.confirmCancel, padding: "8px 14px", borderRadius: 4, whiteSpace: "nowrap" };

export default function ConfirmModal({
  icon,
  iconBg,
  title,
  description,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  secondaryLabel,
  secondaryIcon,
  onSecondary,
}) {
  return (
    <ModalShell
      onClose={onCancel}
      popupStyle={{ ...styles.confirmBox, ...(secondaryLabel ? { maxWidth: "min(90vw, 440px)" } : {}) }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <div style={{ width: 36, height: 36, borderRadius: 6, background: iconBg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          {icon}
        </div>
        <Dialog.Title render={<p />} style={{ fontSize: 16, fontWeight: 700, color: "var(--cp-text)" }}>{title}</Dialog.Title>
      </div>
      <Dialog.Description style={{ fontSize: 13, color: "var(--cp-text-muted)", marginBottom: 20, lineHeight: 1.5 }}>{description}</Dialog.Description>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        {secondaryLabel && (
          <button className="confirm-cancel" style={{ ...btn, border: "1px solid transparent", background: "none", color: "var(--cp-accent)", padding: "8px 0", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={onSecondary}>{secondaryIcon}{secondaryLabel}</button>
        )}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginLeft: "auto" }}>
          <button className="confirm-cancel" style={btn} onClick={onCancel}>{cancelLabel}</button>
          <button className="confirm-yes" style={{ ...styles.confirmYes, padding: btn.padding, borderRadius: btn.borderRadius, whiteSpace: btn.whiteSpace }} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </ModalShell>
  );
}
