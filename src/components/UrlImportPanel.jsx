import { useState, useRef, lazy, Suspense } from "react";
import { TriangleAlert } from "lucide-react";
import { pasteStyles as S } from "./inputPhaseStyles";
import { importWithRetry } from "../utils/lazyLoad";
import { fetchUrlPreview, NO_TEXT_MESSAGE } from "../utils/urlImport";

// Lazy: the modal pulls in Base UI's Dialog (ModalShell), which the landing
// page otherwise doesn't need on first load.
const loadPreviewModal = () => importWithRetry(() => import("./UrlPreviewModal"));
const UrlPreviewModal = lazy(loadPreviewModal);

export default function UrlImportPanel({ onLoad }) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [extractMode, setExtractMode] = useState("all");
  const [showModal, setShowModal] = useState(false);
  const lastUrlRef = useRef("");

  const handleFetch = async () => {
    const target = url.trim() || lastUrlRef.current;
    if (!target || loading) return;
    setLoading(true);
    setError(null);
    try {
      // The dialog's code comes down alongside the page, so it opens at once.
      // Without it, take the whole page rather than nothing.
      const [data, canPreview] = await Promise.all([
        fetchUrlPreview(target, extractMode),
        loadPreviewModal().then(() => true, () => false),
      ]);
      if (!data.lines?.length) throw new Error(NO_TEXT_MESSAGE);
      if (canPreview) {
        lastUrlRef.current = target;
        setPreview(data);
        setShowModal(true);
      } else {
        onLoad(data.lines.join("\n"));
      }
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  };

  // Rejects when it fails, so the dialog can say so and keep the old lines
  const handleRefetch = async (newMode) => {
    const data = await fetchUrlPreview(lastUrlRef.current, newMode);
    setExtractMode(newMode);
    setPreview(data);
  };

  return (
    <div>
      {showModal && preview && (
        <Suspense fallback={null}>
        <UrlPreviewModal
          preview={preview}
          currentMode={extractMode}
          onConfirm={(selected) => {
            onLoad(selected.join("\n"));
            setShowModal(false);
          }}
          onCancel={() => setShowModal(false)}
          onRefetch={handleRefetch}
        />
        </Suspense>
      )}
      <label htmlFor="import-url" style={S.urlLabel}>Or pull quotes from a web page</label>
      <div style={S.urlRow}>
        <input
          id="import-url"
          type="url"
          value={url}
          onChange={e => { setUrl(e.target.value); setError(null); }}
          onKeyDown={e => { if (e.key === "Enter") handleFetch(); }}
          placeholder="https://"
          enterKeyHint="go"
          aria-invalid={!!error}
          style={{ ...S.urlInput, ...(error ? S.urlInputError : {}) }}
        />
        <button
          type="button"
          onClick={handleFetch}
          disabled={loading || !url.trim()}
          style={S.urlButton}
        >
          {loading ? "Fetching\u2026" : "Fetch"}
        </button>
      </div>
      {error && (
        <p role="alert" style={S.urlError}>
          <TriangleAlert size={18} strokeWidth={2.25} aria-hidden="true" style={{ flex: "none" }} />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
