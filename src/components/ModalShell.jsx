import { Dialog } from "@base-ui/react/dialog";
import { Z } from "../data/constants";
import useKeyboardInset from "../hooks/useKeyboardInset";

const backdropBase = {
  position: "fixed", inset: 0,
  background: "var(--cp-overlay)",
  backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
  zIndex: Z.MODAL,
  animation: "backdropBlurIn .25s ease-out",
};

const containerBase = {
  position: "fixed", inset: 0,
  display: "flex", alignItems: "center", justifyContent: "center",
  zIndex: Z.MODAL, padding: 20,
  pointerEvents: "none",
  animation: "modalScaleIn .3s cubic-bezier(0.16,1,0.3,1)",
};

/**
 * Shared modal wrapper — eliminates duplicated Dialog.Root/Portal/Backdrop
 * boilerplate across all modal components. On phones the .modal-* classes in
 * baseCSS dock it to the bottom edge as a sheet, above the keyboard.
 *
 * @param {Function} onClose - Called when the user dismisses the modal
 * @param {Object}   [popupStyle] - Style for the Dialog.Popup container
 * @param {Object}   [containerExtra] - Extra styles merged into the centering container
 * @param {string}   [backdropBg] - Override the backdrop background color
 * @param {Object}   [backdropExtra] - Extra styles merged into the backdrop (overrides defaults)
 * @param {string}   [label] - Accessible name, for content without a Dialog.Title
 * @param {React.ReactNode} children - Modal content
 */
export default function ModalShell({ onClose, popupStyle, containerExtra, backdropBg, backdropExtra, label, children }) {
  useKeyboardInset();
  const bdStyle = (backdropBg || backdropExtra)
    ? { ...backdropBase, ...(backdropBg ? { background: backdropBg } : {}), ...backdropExtra }
    : backdropBase;

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="modal-backdrop" style={bdStyle} />
        <div className="modal-wrap" style={containerExtra ? { ...containerBase, ...containerExtra } : containerBase}>
          <Dialog.Popup className="modal-popup" aria-label={label} style={{ pointerEvents: "auto", maxHeight: "calc(100dvh - 40px)", overflowY: "auto", ...popupStyle }}>
            {children}
          </Dialog.Popup>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
