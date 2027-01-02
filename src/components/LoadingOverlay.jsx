import { Loader } from "lucide-react";
import { Z } from "../data/constants";

// Shown while a dialog's code downloads. Fades in late, so a fast load never shows it.
export default function LoadingOverlay() {
  return (
    <div
      role="status"
      aria-label="Loading"
      style={{
        position: "fixed", inset: 0, zIndex: Z.MODAL, display: "flex", alignItems: "center", justifyContent: "center",
        background: "rgba(0,0,0,.25)", color: "#fff", animation: "overlayFade .2s ease .25s both",
      }}
    >
      <Loader size={26} strokeWidth={2} className="spin" aria-hidden="true" />
    </div>
  );
}
