import { useState } from "react";
import { X, Loader, Download, Share } from "lucide-react";
import { generateShareImage, IMAGE_STYLES } from "../utils/shareImage";
import { downloadBlob } from "../utils/export";
import { canNativeShare, nativeShare } from "../utils/shareLinks";
import { Dialog } from "@base-ui/react/dialog";
import { splitSource } from "../utils/quotes";
import { FONT_SANS } from "./styles";
import ModalShell from "./ModalShell";

const STYLE_NOTES = { classic: "Cream and blue", dark: "Charcoal and gold", minimal: "White and black" };
const STYLE_KEYS = Object.keys(IMAGE_STYLES);

export default function ShareImageModal({ quote, onClose, showToast }) {
  const [generating, setGenerating] = useState(null);

  const handleSelect = async (styleKey) => {
    setGenerating(styleKey);
    try {
      const blob = await generateShareImage(quote, styleKey);
      const name = `commonplace-quote-${styleKey}.png`;
      const file = new File([blob], name, { type: "image/png" });
      if (canNativeShare({ files: [file] })) {
        try {
          // Cancelled: keep the modal open so another style can be picked
          if (await nativeShare({ files: [file] }) === "shared") onClose();
          return;
        } catch { /* sheet refused (e.g. tap too old after rendering): download instead */ }
      }
      downloadBlob(blob, name);
      showToast("Image saved!", null, null, "success");
      onClose();
    } catch {
      showToast("Couldn't generate image.", null, null, "error");
    } finally {
      setGenerating(null);
    }
  };

  const shareIcon = canNativeShare()
    ? <Share size={14} strokeWidth={2} />
    : <Download size={14} strokeWidth={2} />;

  const previewText = (quote.text || "").length > 60
    ? quote.text.slice(0, 60) + "\u2026"
    : (quote.text || "");

  return (
    <ModalShell
      onClose={onClose}
      popupStyle={{
        background: "var(--cp-bg-card)", borderRadius: 6, padding: 0,
        maxWidth: "min(90vw, 480px)", width: "100%", overflow: "hidden",
      }}
    >
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "16px 20px 12px", borderBottom: "1px solid var(--cp-border)",
      }}>
        <Dialog.Title render={<h2 />} style={{ fontSize: 16, fontWeight: 700, color: "var(--cp-text-secondary)", fontFamily: FONT_SANS }}>
          Share as image
        </Dialog.Title>
        <Dialog.Close
          aria-label="Close"
          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--cp-text-muted)", padding: 4, borderRadius: 4 }}
        >
          <X size={16} strokeWidth={2} />
        </Dialog.Close>
      </div>
      <div style={{ padding: "16px 20px 20px", display: "flex", flexDirection: "column", gap: 8 }}>
        {STYLE_KEYS.map(key => {
          const theme = IMAGE_STYLES[key];
          const isGenerating = generating === key;
          return (
            <button
              key={key}
              onClick={() => !generating && handleSelect(key)}
              disabled={!!generating}
              style={{
                display: "flex", alignItems: "center", gap: 16,
                padding: "12px 16px 12px 12px", borderRadius: 6,
                border: "1px solid var(--cp-border)",
                background: "var(--cp-bg-card)",
                cursor: generating ? (isGenerating ? "wait" : "not-allowed") : "pointer",
                opacity: generating && !isGenerating ? 0.5 : 1,
                transition: "all .15s ease",
                textAlign: "left",
                fontFamily: "inherit",
              }}
              className="dd-opt"
            >
              {/* Mini preview swatch */}
              <div style={{
                width: 88, height: 88, borderRadius: 6, flexShrink: 0,
                background: theme.bg, border: `1px solid ${theme.border}`,
                display: "flex", flexDirection: "column", justifyContent: "center",
                padding: "10px 10px 8px", overflow: "hidden", position: "relative",
              }}>
                <div style={{
                  position: "absolute", top: 0, left: 0, right: 0, height: 3,
                  background: theme.accent,
                }} />
                {isGenerating && (
                  <div style={{
                    position: "absolute", inset: 0, background: "rgba(0,0,0,0.35)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    borderRadius: 4,
                  }}>
                    <Loader size={20} strokeWidth={2} color="#fff" className="spin" />
                  </div>
                )}
                <div style={{
                  fontSize: 8, fontStyle: "italic", color: theme.text,
                  lineHeight: 1.35, overflow: "hidden", flexShrink: 0, display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 4,
                  fontFamily: "'Playfair Display', Georgia, serif",
                }}>
                  {previewText}
                </div>
                <div style={{
                  fontSize: 6, color: theme.attr, marginTop: 4, flexShrink: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                  fontFamily: FONT_SANS,
                }}>
                  — {quote.source ? splitSource(quote.source).primary : "Unknown"}
                </div>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: "var(--cp-text-secondary)" }}>
                  {theme.label}
                </div>
                <div style={{ fontSize: 12, color: "var(--cp-text-muted)", marginTop: 2 }}>
                  {isGenerating ? "Generating image…" : STYLE_NOTES[key]}
                </div>
              </div>
              <div style={{ flexShrink: 0, color: "var(--cp-accent)", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 500 }}>
                {isGenerating
                  ? <Loader size={16} strokeWidth={2} className="spin" />
                  : <>{shareIcon}{canNativeShare() ? "Share" : "Download"}</>
                }
              </div>
            </button>
          );
        })}
      </div>
    </ModalShell>
  );
}
