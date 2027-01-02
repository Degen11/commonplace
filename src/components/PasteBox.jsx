import { motion } from "motion/react";
import { ArrowRight, Check, Loader, Pencil, RefreshCw, Upload } from "lucide-react";
import FormatToggle from "./FormatToggle";
import UrlImportPanel from "./UrlImportPanel";
import { pasteStyles as S, textButton } from "./inputPhaseStyles";
import { EXAMPLE_QUOTES } from "../data/constants";
import { smartSplit, basicFormat } from "../utils/textFormatting";
import { handleRichTextShortcut } from "../utils/richTextKeys";
import { pluralize } from "../utils/helpers";
import { useQuotesStore } from "../stores/quotesStore";

const BIG_PASTE_ENTRIES = 50;
const FIXES_SCANNED = 5;
const FIXES_SHOWN = 2;

const TABS = [
  { value: "paste", label: "Paste", Icon: Pencil, corner: S.tabFirst },
  { value: "import", label: "Import", Icon: Upload, corner: S.tabLast },
];

function SmallFixes({ entries }) {
  const fixes = entries.slice(0, FIXES_SCANNED)
    .map(before => ({ before, after: basicFormat(before) }))
    .filter(f => f.before !== f.after)
    .slice(0, FIXES_SHOWN);
  if (fixes.length === 0) return null;
  return (
    <div style={S.fixes}>
      <p style={S.fixesTitle}>Small fixes we&rsquo;ll make</p>
      {fixes.map((f, i) => (
        <p key={i} style={S.fix}>
          <span style={S.fixBefore}>{f.before}</span>
          <span style={S.fixAfter}>{f.after}</span>
        </p>
      ))}
    </div>
  );
}

// The landing page's paste / import card
export default function PasteBox({
  rawInput, setRawInput,
  inputTab, setInputTab,
  isDragOver, setIsDragOver,
  importedFileName,
  formattingEnabled, setFormattingEnabled,
  isProcessing,
  initialLoading,
  onProcess,
  onEmptySubmit,
  onFileImport,
  fileInputRef,
  textareaRef,
}) {
  const entries = rawInput.trim() ? smartSplit(rawInput.trim()) : [];
  const count = entries.length;
  const restoring = initialLoading && count === 0;
  const restoreFailed = useQuotesStore(s => s.restoreFailed);
  const retryRestore = useQuotesStore(s => s.retryRestore);

  const submit = () => (count > 0 ? onProcess() : onEmptySubmit());

  // File drops go to the importer instead of the browser default (which
  // navigates away). Text dragged into the box keeps its native behavior.
  const isFileDrag = (e) => e.dataTransfer.types.includes("Files");
  const dropHandlers = {
    onDragOver: (e) => { if (isFileDrag(e)) { e.preventDefault(); setIsDragOver(true); } },
    onDragLeave: () => setIsDragOver(false),
    onDrop: (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      setIsDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) onFileImport(file);
    },
  };

  let placeholder = "One per line. Messy is fine.";
  if (isDragOver) placeholder = "Drop it here and we\u2019ll read it.";
  else if (restoring) placeholder = "";

  const loaded = importedFileName && count > 0;

  return (
    <div className="lp-paste" style={S.card}>
      <div role="tablist" aria-label="Add quotes by" style={S.tabs}>
        {TABS.map(({ value, label, Icon, corner }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={inputTab === value}
            style={{ ...S.tab, ...corner, ...(inputTab === value ? S.tabOn : {}) }}
            onClick={() => setInputTab(value)}
          >
            <Icon size={17} strokeWidth={2.25} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      {inputTab === "paste" && (
        <>
          <div style={S.textWrap}>
            <textarea
              ref={textareaRef}
              style={{ ...S.textarea, ...(isDragOver ? S.textareaDrop : {}) }}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              onKeyDown={e => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && count > 0 && !isProcessing) {
                  e.preventDefault();
                  onProcess();
                  return;
                }
                handleRichTextShortcut(e, rawInput, setRawInput);
              }}
              aria-label="Your quotes"
              placeholder={placeholder}
              rows={4}
              {...dropHandlers}
            />
            {restoring && !isDragOver && (
              <div role="status" style={S.restoring}>
                <RefreshCw size={17} strokeWidth={2.25} className="spin" aria-hidden="true" /> Restoring your quotes&hellip;
              </div>
            )}
          </div>
          {restoreFailed && count === 0 && (
            <p role="status" style={S.restoreFailed}>
              We couldn&rsquo;t check for quotes you saved before. <button type="button" style={textButton} onClick={retryRestore}>Try again</button>
            </p>
          )}
          {formattingEnabled && count > 0 && <SmallFixes entries={entries} />}
          {count > BIG_PASTE_ENTRIES && <p style={S.bigPaste}>That&rsquo;s a lot of quotes. This one may take a minute.</p>}
        </>
      )}

      {inputTab === "import" && (
        <div style={S.importPane}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.csv,.json,.md"
            aria-label="Choose a file"
            style={{ display: "none" }}
            onChange={(e) => { onFileImport(e.target.files[0]); e.target.value = ""; }}
          />
          <button
            type="button"
            style={{ ...S.drop, ...(loaded ? S.dropLoaded : {}), ...(isDragOver ? S.dropOver : {}) }}
            onClick={() => fileInputRef.current?.click()}
            {...dropHandlers}
          >
            <span style={S.dropTitle}>
              {loaded && !isDragOver ? <Check size={20} strokeWidth={2.25} aria-hidden="true" /> : <Upload size={20} strokeWidth={2.25} aria-hidden="true" />}
              {isDragOver ? "Drop it here" : loaded ? importedFileName : "Choose a file, or drop one here"}
            </span>
            <span style={S.dropSub}>
              {loaded
                ? `${pluralize(count, "entry", "entries")} ready. Choose another file to swap it.`
                : "Kindle, Readwise or Notion exports. Any .txt, .csv, .json or .md up to 5 MB."}
            </span>
          </button>
          <UrlImportPanel onLoad={(text) => { setRawInput(text); setInputTab("paste"); }} />
        </div>
      )}

      <div style={S.foot}>
        <div style={S.footRow}>
          {count > 0
            ? <span style={S.count}>{pluralize(count, "entry", "entries")}</span>
            : <button type="button" style={textButton} onClick={() => { setRawInput(EXAMPLE_QUOTES); setInputTab("paste"); }}>Try some samples</button>}
          <FormatToggle on={formattingEnabled} onChange={setFormattingEnabled} style={S.toggle} />
        </div>
        <motion.button
          layoutId="phase-action"
          type="button"
          className="lp-press ui-tip ui-tip-below"
          data-tip="⌘/Ctrl + Enter"
          style={{ ...S.submit, ...(isProcessing ? { opacity: 0.6 } : {}) }}
          onClick={submit}
          disabled={isProcessing}
          transition={{ type: "spring", stiffness: 300, damping: 28, mass: 0.9 }}
        >
          {isProcessing
            ? <><Loader size={18} strokeWidth={2.5} className="spin" aria-hidden="true" /> Organizing&hellip;</>
            : <>{count > 1 ? `Organize ${count} quotes` : "Organize my quotes"} <ArrowRight size={18} strokeWidth={2.5} aria-hidden="true" /></>}
        </motion.button>
      </div>
    </div>
  );
}
