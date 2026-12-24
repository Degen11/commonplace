import { useState, useRef } from "react";
import { smartSplit } from "../utils/textFormatting";
import { handleRichTextShortcut } from "../utils/richTextKeys";
import { pluralize, MOD_KEY } from "../utils/helpers";
import { fetchUrlPreview, NO_TEXT_MESSAGE } from "../utils/urlImport";
import { FALLBACK_CATEGORY } from "../data/constants";
import { styles, CP_ACCENT, pickOn, CP_ACCENT_ON } from "./styles";
import { sourceInputProps } from "./InlineEditors";
import { Pencil, Bot, FileText, FolderOpen, CircleCheckBig, Link, Eye, Loader } from "lucide-react";
import FormatToggle from "./FormatToggle";
import UrlPreviewModal from "./UrlPreviewModal";
import { EXTRACT_MODES } from "../data/constants";

const quickField = { ...styles.editIn, height: 34, borderRadius: 4, padding: "0 10px", fontSize: 13, border: "1px solid var(--cp-border)", background: "var(--cp-bg-card)", color: "var(--cp-text)" };

export default function AddMorePanel({
  addMoreInput, setAddMoreInput,
  addMoreFormatting, setAddMoreFormatting,
  addMoreRef,
  onAddMore,
  onQuickAdd,
  onCancel,
  allCats,
  onFileImport,
  existingCount = 0,
  isMobile = false,
}) {
  const [tab, setTab] = useState("identify");
  const [quickText, setQuickText] = useState("");
  const [quickSource, setQuickSource] = useState("");
  const [quickCategory, setQuickCategory] = useState(FALLBACK_CATEGORY);
  const [isDragOver, setIsDragOver] = useState(false);
  const [importedFileName, setImportedFileName] = useState(null);
  const [urlInput, setUrlInput] = useState("");
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState(null);
  const [extractMode, setExtractMode] = useState("all");
  const [urlPreview, setUrlPreview] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showEntryPreview, setShowEntryPreview] = useState(false);
  const fileInputRef = useRef(null);
  const lastUrlRef = useRef("");

  const handleQuickAdd = () => {
    if (!quickText.trim()) return;
    onQuickAdd(quickText.trim(), quickSource.trim(), quickCategory);
    setQuickText("");
    setQuickSource("");
    setQuickCategory(FALLBACK_CATEGORY);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && onFileImport) {
      onFileImport(file, setAddMoreInput, setImportedFileName);
      setTab("identify");
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file && onFileImport) {
      onFileImport(file, setAddMoreInput, setImportedFileName);
      setTab("identify");
    }
    e.target.value = "";
  };

  const handleUrlFetch = async () => {
    const trimmed = urlInput.trim() || lastUrlRef.current;
    if (!trimmed || urlLoading) return;
    setUrlLoading(true);
    setUrlError(null);
    try {
      const data = await fetchUrlPreview(trimmed, extractMode);
      if (!data.lines || data.lines.length === 0) throw new Error(NO_TEXT_MESSAGE);
      lastUrlRef.current = trimmed;
      setUrlPreview(data);
      setShowPreviewModal(true);
    } catch (e) {
      setUrlError(e.message);
    } finally {
      setUrlLoading(false);
    }
  };

  const handlePreviewConfirm = (selectedLines) => {
    setAddMoreInput(selectedLines.join("\n"));
    setShowPreviewModal(false);
    setUrlInput("");
    setTab("identify");
  };

  // Rejects when it fails, so the dialog can say so and keep the old lines
  const handlePreviewRefetch = async (newMode) => {
    const data = await fetchUrlPreview(lastUrlRef.current, newMode);
    setExtractMode(newMode);
    setUrlPreview(data);
  };

  const tabStyle = (active) => ({
    flex: 1, padding: "5px 0", border: "none", borderRadius: 4, fontSize: 12, fontWeight: 500,
    cursor: "pointer", fontFamily: "inherit", transition: "all .15s",
    background: active ? "var(--cp-bg-card)" : "transparent",
    color: active ? "var(--cp-text)" : "var(--cp-text-muted)",
    boxShadow: active ? "0 1px 3px rgba(0,0,0,.08)" : "none",
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5,
  });

  return (
    <div className={isMobile ? "sheet-form" : undefined}>
      {showPreviewModal && urlPreview && (
        <UrlPreviewModal
          preview={urlPreview}
          currentMode={extractMode}
          onConfirm={handlePreviewConfirm}
          onCancel={() => setShowPreviewModal(false)}
          onRefetch={handlePreviewRefetch}
        />
      )}
      <div style={{ display: "flex", gap: 2, marginBottom: 10, background: "var(--cp-bg-tab)", borderRadius: 6, padding: 2 }}>
        <button className="add-tab" style={tabStyle(tab === "identify")} onClick={() => setTab("identify")}>
          <Bot size={13} strokeWidth={1.5} /> Paste & identify
        </button>
        <button className="add-tab" style={tabStyle(tab === "import")} onClick={() => setTab("import")}>
          <FileText size={13} strokeWidth={1.5} /> Import
        </button>
        <button className="add-tab" style={tabStyle(tab === "quick")} onClick={() => setTab("quick")}>
          <Pencil size={13} strokeWidth={1.5} /> Quick add
        </button>
      </div>

      {tab === "identify" ? (
        <>
          <textarea ref={addMoreRef} aria-label="Quotes to add" style={{ ...styles.textarea, minHeight: 80, borderRadius: 4, display: "block" }} value={addMoreInput} onChange={e => setAddMoreInput(e.target.value)}
            onKeyDown={e => handleRichTextShortcut(e, addMoreInput, setAddMoreInput)}
            placeholder="Paste additional quotes, one per line. Similar entries will be flagged for review." />
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", marginTop: 8, gap: "8px 14px" }}>
            <span style={{ fontSize: 12, color: "var(--cp-text-muted)", fontVariantNumeric: "tabular-nums" }}>
              {addMoreInput.trim() ? pluralize(smartSplit(addMoreInput.trim()).length, "entry", "entries") : `Adding to your ${pluralize(existingCount, "quote")}`}
            </span>
            {!isMobile && <span aria-hidden="true" style={{ width: 1, height: 14, background: "var(--cp-border)" }} />}
            <FormatToggle on={addMoreFormatting} onChange={setAddMoreFormatting} />
            <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
              <button className="edit-cancel" style={{ ...styles.editCancel, height: 32, padding: "0 10px", borderRadius: 4, fontSize: 13 }} onClick={onCancel}>Cancel</button>
              <button className="hov-accent-solid" style={{ ...styles.editSave, height: 32, padding: "0 14px", borderRadius: 4, fontSize: 13, opacity: !addMoreInput.trim() ? .4 : 1 }} onClick={onAddMore} disabled={!addMoreInput.trim()}>Add & identify</button>
            </div>
          </div>
        </>
      ) : tab === "import" ? (
        <>
          <div
            className="drop-zone"
            style={{ ...styles.dropZone, ...(isDragOver ? styles.dropZoneActive : {}), padding: "24px 16px", minHeight: 0 }}
            onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.csv,.json,.md"
              style={{ display: "none" }}
              onChange={handleFileSelect}
            />
            <div style={{ ...styles.dropIcon, display: "flex", justifyContent: "center", marginBottom: 8 }}>
              {isDragOver
                ? <FolderOpen size={24} style={{ color: "var(--cp-info)" }} strokeWidth={1.5} />
                : <FileText size={24} color="var(--cp-text-muted)" strokeWidth={1.5} />}
            </div>
            <div style={{ ...styles.dropTitle, fontSize: 13 }}>{isDragOver ? "Drop it!" : isMobile ? "Choose a file" : "Drop a file or click to browse"}</div>
            <div style={{ ...styles.dropSub, fontSize: 12 }}>Kindle, Readwise or Notion exports, or any .txt, .csv, .json, .md file</div>
            {importedFileName && addMoreInput.trim() && (
              <div style={{ ...styles.dropFileName, marginTop: 8 }}>
                <CircleCheckBig size={13} strokeWidth={2} /> {importedFileName} — {smartSplit(addMoreInput.trim()).length} entries loaded
              </div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "14px 0", color: "var(--cp-text-muted)", fontSize: 12 }}>
            <div style={{ flex: 1, height: 1, background: "var(--cp-border-light)" }} />
            <span>or from a web page</span>
            <div style={{ flex: 1, height: 1, background: "var(--cp-border-light)" }} />
          </div>

          <div style={{ display: "flex", gap: 6 }}>
            <input
              type="url"
              value={urlInput}
              onChange={e => { setUrlInput(e.target.value); setUrlError(null); }}
              aria-label="Web page address"
              aria-invalid={!!urlError}
              onKeyDown={e => { if (e.key === "Enter") handleUrlFetch(); }}
              placeholder="https://example.com/quotes"
              enterKeyHint="go"
              style={{ flex: 1, padding: "7px 10px", borderRadius: 4, border: "1px solid var(--cp-border)", background: "var(--cp-bg-input, #fff)", color: "var(--cp-text)", fontSize: 13, fontFamily: "inherit", outline: "none" }}
            />
            <button
              onClick={handleUrlFetch}
              disabled={urlLoading || !urlInput.trim()}
              style={{ padding: "7px 16px", borderRadius: 4, border: "none", background: CP_ACCENT, opacity: urlLoading || !urlInput.trim() ? .4 : 1, color: CP_ACCENT_ON, fontSize: 13, fontWeight: 500, fontFamily: "inherit", whiteSpace: "nowrap" }}
            >
              {urlLoading ? <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Loader size={13} strokeWidth={2} className="spin" aria-hidden="true" /> Fetching…</span> : "Fetch"}
            </button>
          </div>

          {/* Extraction mode selector */}
          <div style={{ display: "flex", gap: 4, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "var(--cp-text-muted)", marginRight: 4 }}>Pull in</span>
            {EXTRACT_MODES.map(m => (
              <button
                key={m.value}
                onClick={() => setExtractMode(m.value)}
                className="ui-tip ui-tip-below sheet-chip"
                data-tip={m.desc}
                style={{
                  padding: "4px 10px",
                  borderRadius: 50,
                  border: "1px solid var(--cp-border)", background: "var(--cp-bg-card)", color: "var(--cp-text-muted)",
                  ...(extractMode === m.value ? pickOn : {}),
                  fontSize: 11,
                  fontWeight: extractMode === m.value ? 600 : 500,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  transition: "all .15s",
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          {urlError && <div role="alert" style={{ marginTop: 8, fontSize: 12, lineHeight: 1.5, color: "var(--cp-danger)" }}>{urlError}</div>}

          {addMoreInput.trim() && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 12, color: "var(--cp-text-muted)" }}>
                    {smartSplit(addMoreInput.trim()).length} entries ready to add
                  </span>
                  <button
                    onClick={() => setShowEntryPreview(p => !p)}
                    style={{
                      background: "none", border: "none", cursor: "pointer", fontFamily: "inherit",
                      fontSize: 11, color: "var(--cp-accent)", fontWeight: 500, padding: "2px 6px",
                      borderRadius: 4, display: "inline-flex", alignItems: "center", gap: 3,
                      transition: "background .12s",
                    }}
                  >
                    <Eye size={11} strokeWidth={2} />
                    {showEntryPreview ? "Hide" : "Preview"}
                  </button>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button style={styles.editCancel} onClick={onCancel}>Cancel</button>
                  <button style={styles.editSave} onClick={onAddMore}>Add & identify</button>
                </div>
              </div>

              {/* Inline entry preview */}
              {showEntryPreview && (
                <div style={{
                  marginTop: 6, maxHeight: 160, overflow: "auto", padding: "6px 8px",
                  background: "var(--cp-bg-card)", border: "1px solid var(--cp-border-light)",
                  borderRadius: 6, fontSize: 11, lineHeight: 1.5, color: "var(--cp-text-secondary)",
                  animation: "slideD .15s ease",
                }}>
                  {smartSplit(addMoreInput.trim()).slice(0, 25).map((line, i) => (
                    <div key={i} style={{ padding: "3px 0", borderBottom: "1px solid var(--cp-border-light)" }}>{line}</div>
                  ))}
                  {smartSplit(addMoreInput.trim()).length > 25 && (
                    <div style={{ padding: "3px 0", color: "var(--cp-text-faint)", fontStyle: "italic" }}>
                      …and {smartSplit(addMoreInput.trim()).length - 25} more
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <textarea
            style={{ ...styles.textarea, minHeight: 64, borderRadius: 4, display: "block" }}
            value={quickText}
            onChange={e => setQuickText(e.target.value)}
            placeholder="Type or paste a single quote…"
            onKeyDown={e => {
              if (handleRichTextShortcut(e, quickText, setQuickText)) return;
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); handleQuickAdd(); }
            }}
            autoFocus
          />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              style={{ ...quickField, flex: 1, minWidth: 140 }}
              value={quickSource}
              onChange={e => setQuickSource(e.target.value)}
              placeholder="Source (author, film, book…)"
              {...sourceInputProps}
              enterKeyHint="done"
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); handleQuickAdd(); } }}
            />
            <select
              aria-label="Category"
              style={{ ...styles.editSel, height: 34, borderRadius: 4, padding: "0 28px 0 10px", fontSize: 13 }}
              value={quickCategory}
              onChange={e => setQuickCategory(e.target.value)}
            >
              {allCats.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="kb-hint" style={{ fontSize: 12, color: "var(--cp-text-muted)" }}>
              {MOD_KEY} + Enter to add
            </span>
            <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
              <button className="edit-cancel" style={{ ...styles.editCancel, height: 32, padding: "0 10px", borderRadius: 4, fontSize: 13 }} onClick={onCancel}>Cancel</button>
              <button
                className="hov-accent-solid"
                style={{ ...styles.editSave, height: 32, padding: "0 14px", borderRadius: 4, fontSize: 13, opacity: !quickText.trim() ? .4 : 1 }}
                onClick={handleQuickAdd}
                disabled={!quickText.trim()}
              >
                Add quote
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
