import { useState, useRef, lazy, Suspense } from "react";
import { TriangleAlert } from "lucide-react";
import { pasteStyles as S } from "./inputPhaseStyles";
import { apiRequest } from "../utils/api";

// Lazy: the modal pulls in Base UI's Dialog (ModalShell), which the landing
// page otherwise doesn't need on first load.
const UrlPreviewModal = lazy(() => import("./UrlPreviewModal"));

export default function UrlImportPanel({ onLoad }) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [extractMode, setExtractMode] = useState("all");
  const [showModal, setShowModal] = useState(false);
  const lastUrlRef = useRef("");

  const fetchUrl = async (trimmed, mode, { showLoading = false, openModal = false } = {}) => {
    if (!trimmed) return;
    if (showLoading) { setLoading(true); setError(null); }
    try {
      const data = await apiRequest("/api/fetch-url", { body: { url: trimmed, extractMode: mode } });
      if (openModal && (!data.lines || data.lines.length === 0)) throw new Error("No text content found on that page");
      lastUrlRef.current = trimmed;
      setPreview(data);
      if (openModal) setShowModal(true);
    } catch (e) {
      setError(e.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const handleFetch = (modeOverride) => {
    const trimmed = url.trim() || lastUrlRef.current;
    fetchUrl(trimmed, modeOverride || extractMode, { showLoading: true, openModal: true });
  };

  const handleRefetch = (newMode) => {
    setExtractMode(newMode);
    fetchUrl(lastUrlRef.current, newMode);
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
          onClick={() => handleFetch()}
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
