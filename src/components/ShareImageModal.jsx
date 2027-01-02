import { useState, useEffect } from "react";
import { X, Loader, Download, Share } from "lucide-react";
import { generateShareImage, IMAGE_STYLES } from "../utils/shareImage";
import { downloadBlob } from "../utils/export";
import { canNativeShare, nativeShare } from "../utils/shareLinks";
import { Dialog } from "@base-ui/react/dialog";
import { FONT_SANS, btnSm } from "./styles";
import { shareImageStyles } from "./shareImageModalStyles";
import useLatestRef from "../hooks/useLatestRef";
import ModalShell from "./ModalShell";

const STYLE_KEYS = Object.keys(IMAGE_STYLES);
const NOT_READY = {};

export default function ShareImageModal({ quote, onClose, showToast }) {
  const [picked, setPicked] = useState(STYLE_KEYS[0]);
  // The preview is the real file, so what you see is what you save. One entry per
  // style once it's rendered: { blob, url }, or { failed: true }.
  const [images, setImages] = useState({});
  const { blob, url, failed } = images[picked] ?? NOT_READY;

  useEffect(() => {
    if (blob || failed) return;
    let stale = false;
    generateShareImage(quote, picked)
      .then(png => ({ blob: png, url: URL.createObjectURL(png) }), () => ({ failed: true }))
      .then(result => {
        if (stale) { if (result.url) URL.revokeObjectURL(result.url); return; }
        setImages(prev => ({ ...prev, [picked]: result }));
      });
    return () => { stale = true; };
  }, [blob, failed, picked, quote]);

  const imagesRef = useLatestRef(images);
  useEffect(() => () => {
    for (const shown of Object.values(imagesRef.current)) if (shown?.url) URL.revokeObjectURL(shown.url);
  }, [imagesRef]);

  const handleSave = async () => {
    const name = `commonplace-quote-${picked}.png`;
    const file = new File([blob], name, { type: "image/png" });
    if (canNativeShare({ files: [file] })) {
      try {
        // Cancelled: keep the modal open so another style can be picked
        if (await nativeShare({ files: [file] }) === "shared") onClose();
        return;
      } catch { /* sheet refused: download instead */ }
    }
    downloadBlob(blob, name);
    showToast("Image saved!", null, null, "success");
    onClose();
  };

  const canShare = canNativeShare();

  return (
    <ModalShell
      onClose={onClose}
      popupStyle={{
        background: "var(--cp-bg-card)", borderRadius: 6, padding: 0,
        maxWidth: "min(90vw, 480px)", width: "100%",
      }}
    >
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "16px 20px 12px", borderBottom: "1px solid var(--cp-border)",
      }}>
        <Dialog.Title render={<h2 />} style={{ fontSize: 16, fontWeight: 700, color: "var(--cp-text)", fontFamily: FONT_SANS }}>
          Share as image
        </Dialog.Title>
        <Dialog.Close
          className="tap-area"
          aria-label="Close"
          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--cp-text-muted)", padding: 4, borderRadius: 4 }}
        >
          <X size={16} strokeWidth={2} />
        </Dialog.Close>
      </div>
      <div style={{ padding: "16px 20px 0", display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
        <div style={shareImageStyles.preview}>
          {url
            ? <img src={url} alt={`${IMAGE_STYLES[picked].label} image of this quote`} style={shareImageStyles.previewImg} />
            : failed
              ? <>
                  <span>Couldn’t create the image.</span>
                  <button style={btnSm} onClick={() => setImages(prev => ({ ...prev, [picked]: undefined }))}>Try again</button>
                </>
              : <Loader size={20} strokeWidth={2} className="spin" aria-label="Creating image" />}
        </div>
        <div role="group" aria-label="Style" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(92px, 1fr))", gap: 8, width: "100%" }}>
          {STYLE_KEYS.map(key => {
            const t = IMAGE_STYLES[key];
            const on = key === picked;
            return (
              <button key={key} aria-pressed={on} onClick={() => setPicked(key)} style={on ? shareImageStyles.styleBtnOn : shareImageStyles.styleBtn}>
                <span aria-hidden="true" style={{ ...shareImageStyles.swatch, background: t.bg, border: `1px solid ${t.border}` }}>
                  <span style={{ width: 3, height: 12, borderRadius: 2, background: t.accent }} />
                </span>
                {t.label}
              </button>
            );
          })}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "16px 20px 20px" }}>
        <span style={{ fontSize: 13, color: "var(--cp-text-muted)" }}>PNG, 2160 px wide</span>
        <button className="hov-accent-solid" onClick={handleSave} disabled={!blob} style={{ ...shareImageStyles.saveBtn, ...(blob ? {} : { opacity: 0.5, cursor: "default" }) }}>
          {canShare ? <Share size={14} strokeWidth={2} /> : <Download size={14} strokeWidth={2} />}{canShare ? "Share" : "Download"}
        </button>
      </div>
    </ModalShell>
  );
}
