import { useState } from "react";
import { Menu } from "@base-ui/react/menu";
import {
  ClipboardCopy, ClipboardList, Link, Globe, FileText, Table2, FileDown, Braces,
  TriangleAlert, Loader, Layers,
} from "lucide-react";
import {
  exportCSV, exportMD, exportJSON, exportTXT, exportAnki,
  copyToClipboard, richCopyToClipboard, encodeShareData,
} from "../utils/export";
import { styles } from "./styles";
import { pluralize } from "../utils/helpers";
import { publicShareUrl, canNativeShare, nativeShare, copyWithToast } from "../utils/shareLinks";
import { SHARE_URL_WARN_LENGTH, SHARE_URL_MAX_LENGTH, TOAST_LINK_MS } from "../config";
import { apiRequest } from "../utils/api";
import { Z } from "../data/constants";

const SHARE_TITLE = "Quotes from my Commonplace";

const menuPopupStyle = {
  background: "var(--cp-bg-card)",
  borderRadius: 6,
  boxShadow: "var(--cp-shadow-md)",
  border: "1px solid var(--cp-border)",
  minWidth: 300,
  padding: 4,
  animation: "slideD .15s ease",
  maxHeight: "min(70vh, 480px)",
  overflowY: "auto",
};

const itemStyle = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  width: "100%",
  textAlign: "left",
  border: "none",
  background: "transparent",
  padding: "8px 12px",
  fontSize: 13,
  color: "var(--cp-text-secondary)",
  cursor: "pointer",
  borderRadius: 4,
  fontFamily: "inherit",
  lineHeight: 1,
};

const sectionLabel = { padding: "6px 12px 4px", fontSize: 11, fontWeight: 500, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--cp-text-muted)" };
const divider = { height: 1, background: "var(--cp-border)", margin: "4px 0" };
const scopeLabel = { padding: "8px 12px 6px", fontSize: 13, fontWeight: 700, color: "var(--cp-text)" };
const scopeGroup = { display: "flex", gap: 2, padding: 2, margin: "4px 4px 6px", background: "var(--cp-bg-tab)", borderRadius: 6 };
const scopeOpt = {
  flex: "1 1 0", minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
  padding: "7px 10px", borderRadius: 4, fontSize: 13, fontWeight: 500, lineHeight: 1.2,
  color: "var(--cp-text-muted)", cursor: "pointer", userSelect: "none",
};
const scopeOptOn = { background: "var(--cp-bg-card)", color: "var(--cp-text)", boxShadow: "0 1px 2px rgba(0,0,0,.08)" };
const scopeName = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const scopeCount = { fontWeight: 400, color: "var(--cp-text-muted)" };
const itemDesc = { display: "block", marginTop: 4, fontSize: 11, lineHeight: 1.35, color: "var(--cp-text-muted)" };
const hint = { marginLeft: "auto", paddingLeft: 16, fontSize: 11, color: "var(--cp-text-muted)" };

export default function ExportDropdown({
  quotes: allQuotes, activeCollection, filtered, selected, hasActiveFilters,
  showToast, open, onOpenChange, collections: allCollections,
  triggerStyle, triggerClassName, triggerTip,
  triggerContent, triggerLabel,
}) {
  const [publishing, setPublishing] = useState(false);

  const [wholeLibrary, setWholeLibrary] = useState(false);

  // Inside a collection the menu exports that collection, unless switched to
  // "All quotes". An empty one has nothing to export, so it starts on all.
  const collectionQuotes = activeCollection
    ? (() => { const ids = new Set(activeCollection.quoteIds); return allQuotes.filter(q => ids.has(q.id)); })()
    : [];
  const scopedToCollection = collectionQuotes.length > 0 && !wholeLibrary;
  const quotes = scopedToCollection ? collectionQuotes : allQuotes;
  // Backups and labels only mention the collection being exported
  const collections = scopedToCollection ? [activeCollection] : allCollections;

  const handleOpenChange = (next) => {
    if (next) setWholeLibrary(false);
    onOpenChange(next);
  };
  const close = () => onOpenChange(false);

  const handleShare = () => {
    const encoded = encodeShareData(quotes);
    const url = `${window.location.origin}${window.location.pathname}#s=${encoded}`;

    if (url.length > SHARE_URL_MAX_LENGTH) {
      showToast(`Link is too long for most browsers (${url.length} chars, ${pluralize(quotes.length, "quote")}). Export a file instead.`, null, null, "error");
      close();
      return;
    }

    close();
    const copyLink = () => navigator.clipboard.writeText(url).then(() => {
      if (url.length <= SHARE_URL_WARN_LENGTH) showToast("Share link copied to clipboard!", null, null, "success");
      else showToast(`Link copied, but at ${url.length} characters some apps will cut it off. A public page link is shorter.`);
    }).catch(() => {
      showToast("Couldn't copy the link to your clipboard.", "Retry", handleShare, "error");
    });
    if (canNativeShare({ url })) {
      nativeShare({ title: SHARE_TITLE, url }).catch(copyLink);
      return;
    }
    copyLink();
  };

  const handlePublicLink = () => {
    if (publishing) return;
    setPublishing(true);
    const toastId = showToast("Creating share link\u2026", null, null, "loading");
    const minimal = quotes.map(q => [q.text || "", q.source || "", q.category || "", q.favorite ? 1 : 0]);

    apiRequest("/api/share", { body: { quotes: minimal } })
      .then(data => {
        const url = publicShareUrl(data.id);
        const leftOut = quotes.length - data.count;
        const included = pluralize(data.count, "quote") + (leftOut > 0 ? `, ${leftOut} too long to include` : "");
        const copyLink = () => navigator.clipboard.writeText(url)
          .then(() => showToast(`Public page link copied! Expires in 30 days (${included}).`, null, null, "success", { id: toastId }))
          // Too long after the click for the browser to allow it. A fresh click works.
          .catch(() => showToast(`Your public page is ready: ${url}`, "Copy link", () => copyWithToast(url, showToast, "Public page link copied"), "success", { id: toastId, duration: TOAST_LINK_MS }));
        close();
        if (!canNativeShare({ url })) return copyLink();
        // A cancelled sheet still falls back to copying, so the link isn't lost
        nativeShare({ title: SHARE_TITLE, url })
          .then(result => result === "shared"
            ? showToast(`Public page link shared! Expires in 30 days (${included}).`, null, null, "success", { id: toastId })
            : copyLink())
          .catch(copyLink);
      })
      .catch(err => {
        const msg = err.name === "TimeoutError"
          ? "Creating the page took too long. Try again."
          : (err.message || "Couldn't create public page.");
        showToast(msg, "Retry", handlePublicLink, "error", { id: toastId });
      })
      .finally(() => {
        setPublishing(false);
      });
  };

  return (
    <Menu.Root open={open} onOpenChange={handleOpenChange}>
      <Menu.Trigger
        className={triggerClassName}
        {...(triggerTip ? { "data-tip": triggerTip } : {})}
        {...(triggerLabel ? { "aria-label": triggerLabel } : {})}
        style={triggerStyle}
      >
        {triggerContent ?? <>Export &darr;</>}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={4} style={{ zIndex: Z.DROPDOWN }}>
          <Menu.Popup className="export-menu" style={menuPopupStyle}>
            {activeCollection ? (
              <Menu.RadioGroup aria-label="What to export" value={scopedToCollection ? "collection" : "all"} onValueChange={v => setWholeLibrary(v === "all")} style={scopeGroup}>
                <Menu.RadioItem className="export-scope" value="collection" closeOnClick={false} disabled={collectionQuotes.length === 0} style={{ ...scopeOpt, ...(scopedToCollection ? scopeOptOn : {}), ...(collectionQuotes.length === 0 ? { opacity: 0.5, cursor: "default" } : {}) }}>
                  <span style={scopeName}>{activeCollection.name}</span> <span style={scopeCount}>{collectionQuotes.length}</span>
                </Menu.RadioItem>
                <Menu.RadioItem className="export-scope" value="all" closeOnClick={false} style={{ ...scopeOpt, ...(scopedToCollection ? {} : scopeOptOn) }}>
                  <span style={scopeName}>All quotes</span> <span style={scopeCount}>{allQuotes.length}</span>
                </Menu.RadioItem>
              </Menu.RadioGroup>
            ) : (
              <div style={scopeLabel}>Export all {pluralize(quotes.length, "quote")}</div>
            )}
            <Menu.Group>
            <Menu.GroupLabel style={sectionLabel}>Copy</Menu.GroupLabel>
            <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { copyWithToast(() => copyToClipboard(quotes, collections), showToast, `Copied ${pluralize(quotes.length, "quote")}`); close(); }}>
              <ClipboardCopy size={14} strokeWidth={1.5} /> Copy to clipboard
            </Menu.Item>
            <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { copyWithToast(() => richCopyToClipboard(quotes, collections), showToast, `Rich text copied (${pluralize(quotes.length, "quote")}) \u2014 paste into Notion, Notes, etc.`); close(); }}>
              <ClipboardList size={14} strokeWidth={1.5} /> Copy formatted<span style={hint}>Notion, Notes</span>
            </Menu.Item>
            </Menu.Group>
            <Menu.Separator style={divider} />
            <Menu.Group>
            <Menu.GroupLabel style={sectionLabel}>Share</Menu.GroupLabel>
            <Menu.Item className="dd-opt" style={itemStyle} onClick={handleShare}>
              <Link size={14} strokeWidth={1.5} style={{ flexShrink: 0 }} /> <span>Share link<span style={itemDesc}>Never expires. Long URL, best for a few quotes</span></span>
            </Menu.Item>
            {quotes.length > 80 && <span style={styles.expOptNote}><TriangleAlert size={11} strokeWidth={2} style={{verticalAlign:"middle", marginRight:3}} /> Links may break above ~80 entries — use a public page instead</span>}
            <Menu.Item className="dd-opt" style={{ ...itemStyle, opacity: publishing ? 0.5 : 1 }} closeOnClick={false} disabled={publishing} onClick={handlePublicLink}>
              {publishing ? <Loader size={14} strokeWidth={1.5} className="spin" style={{ flexShrink: 0 }} /> : <Globe size={14} strokeWidth={1.5} style={{ flexShrink: 0 }} />} <span>Public page{publishing ? "…" : ""}<span style={itemDesc}>Short link with a preview card. Lasts 30 days</span></span>
            </Menu.Item>
            </Menu.Group>
            <Menu.Separator style={divider} />
            <Menu.Group>
            <Menu.GroupLabel style={sectionLabel}>Download</Menu.GroupLabel>
            <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { exportTXT(quotes, collections); showToast(`Exported ${pluralize(quotes.length, "quote")} as TXT`, null, null, "success"); close(); }}>
              <FileText size={14} strokeWidth={1.5} /> Plain text<span style={hint}>.txt</span>
            </Menu.Item>
            <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { exportCSV(quotes, collections); showToast(`Exported ${pluralize(quotes.length, "quote")} as CSV`, null, null, "success"); close(); }}>
              <Table2 size={14} strokeWidth={1.5} /> CSV<span style={hint}>.csv</span>
            </Menu.Item>
            <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { exportMD(quotes, collections); showToast(`Exported ${pluralize(quotes.length, "quote")} as Markdown`, null, null, "success"); close(); }}>
              <FileDown size={14} strokeWidth={1.5} /> Markdown<span style={hint}>.md</span>
            </Menu.Item>
            <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { exportJSON(quotes, collections); showToast(`Exported ${pluralize(quotes.length, "quote")} as JSON`, null, null, "success"); close(); }}>
              <Braces size={14} strokeWidth={1.5} /> JSON<span style={hint}>.json</span>
            </Menu.Item>
            <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { exportAnki(quotes); showToast(`Exported ${pluralize(quotes.length, "quote")} as Anki cards`, null, null, "success"); close(); }}>
              <Layers size={14} strokeWidth={1.5} /> Anki flashcards<span style={hint}>.csv</span>
            </Menu.Item>
            </Menu.Group>
            {hasActiveFilters && (<>
              <Menu.Separator style={divider} />
              <Menu.Group>
              <Menu.GroupLabel style={scopeLabel}>
                Export {pluralize(filtered.length, "filtered quote")}
              </Menu.GroupLabel>
              <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { copyWithToast(() => copyToClipboard(filtered, collections), showToast, `Copied ${pluralize(filtered.length, "filtered quote")}`); close(); }}>
                <ClipboardCopy size={14} strokeWidth={1.5} /> Copy to clipboard
              </Menu.Item>
              <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { exportTXT(filtered, collections); showToast(`Exported ${pluralize(filtered.length, "quote")} as TXT`, null, null, "success"); close(); }}>
                <FileText size={14} strokeWidth={1.5} /> Plain text<span style={hint}>.txt</span>
              </Menu.Item>
              <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { exportCSV(filtered, collections); showToast(`Exported ${pluralize(filtered.length, "quote")} as CSV`, null, null, "success"); close(); }}>
                <Table2 size={14} strokeWidth={1.5} /> CSV<span style={hint}>.csv</span>
              </Menu.Item>
              <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { exportMD(filtered, collections); showToast(`Exported ${pluralize(filtered.length, "quote")} as Markdown`, null, null, "success"); close(); }}>
                <FileDown size={14} strokeWidth={1.5} /> Markdown<span style={hint}>.md</span>
              </Menu.Item>
              <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { exportAnki(filtered); showToast(`Exported ${pluralize(filtered.length, "quote")} as Anki cards`, null, null, "success"); close(); }}>
                <Layers size={14} strokeWidth={1.5} /> Anki flashcards<span style={hint}>.csv</span>
              </Menu.Item>
              </Menu.Group>
            </>)}
            {selected.size > 0 && (<>
              <Menu.Separator style={divider} />
              <Menu.Group>
              <Menu.GroupLabel style={scopeLabel}>
                Export {pluralize(selected.size, "selected quote")}
              </Menu.GroupLabel>
              <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { const sel = allQuotes.filter(q => selected.has(q.id)); copyWithToast(() => copyToClipboard(sel, collections), showToast, `Copied ${pluralize(sel.length, "selected quote")}`); close(); }}>
                <ClipboardCopy size={14} strokeWidth={1.5} /> Copy to clipboard
              </Menu.Item>
              <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { const sel = allQuotes.filter(q => selected.has(q.id)); exportCSV(sel, collections); showToast(`Exported ${pluralize(sel.length, "quote")} as CSV`, null, null, "success"); close(); }}>
                <Table2 size={14} strokeWidth={1.5} /> CSV<span style={hint}>.csv</span>
              </Menu.Item>
              <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { const sel = allQuotes.filter(q => selected.has(q.id)); exportMD(sel, collections); showToast(`Exported ${pluralize(sel.length, "quote")} as Markdown`, null, null, "success"); close(); }}>
                <FileDown size={14} strokeWidth={1.5} /> Markdown<span style={hint}>.md</span>
              </Menu.Item>
              <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { const sel = allQuotes.filter(q => selected.has(q.id)); exportJSON(sel, collections); showToast(`Exported ${pluralize(sel.length, "quote")} as JSON`, null, null, "success"); close(); }}>
                <Braces size={14} strokeWidth={1.5} /> JSON<span style={hint}>.json</span>
              </Menu.Item>
              <Menu.Item className="dd-opt" style={itemStyle} onClick={() => { const sel = allQuotes.filter(q => selected.has(q.id)); exportAnki(sel); showToast(`Exported ${pluralize(sel.length, "quote")} as Anki cards`, null, null, "success"); close(); }}>
                <Layers size={14} strokeWidth={1.5} /> Anki flashcards<span style={hint}>.csv</span>
              </Menu.Item>
              </Menu.Group>
            </>)}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
