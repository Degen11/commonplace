import { useState, useRef, useEffect } from "react";
import useLatestRef from "./useLatestRef";
import { fallbackCategory, QUOTED_CATS, UNKNOWN_SOURCE } from "../data/constants";
import { smartSplit } from "../utils/textFormatting";
import { parseKindleClippings, parseReadwiseCSV, parseCSVLine, parseJSONQuotes, parseMarkdownQuotes, parseNotionCSV } from "../utils/parsers";
import { generateShareImage } from "../utils/shareImage";
import { downloadBlob } from "../utils/export";
import { DELETE_ANIM_MS, COPY_PULSE_MS, LOCAL_DB_TIMEOUT_MS, MAX_IMPORT_FILE_BYTES } from "../config";
import { withDeadline } from "../utils/lazyLoad";
import { identifyInBatches } from "../utils/identifyBatches";
import { copyWithToast } from "../utils/shareLinks";
import { describeApiError } from "../utils/apiErrors";
import { addToSet, removeFromSet, addAllToSet, removeAllFromSet, pluralize } from "../utils/helpers";

// Without the built-in database, the AI can still answer
const loadLocalLookup = () => withDeadline(import("../data/localQuotes"), LOCAL_DB_TIMEOUT_MS)
  .then(m => m.localLookup, () => () => null);

export default function useQuoteActions({ quotes, setQuotes, allCats, showToast, identifyBatch, trackDeletion, untrackDeletion, cleanCollectionRefs, collections, addToCollection }) {
  const [deletingId, setDeletingId]             = useState(null);
  const [copiedId, setCopiedId]                 = useState(null);
  const [reidentifyingIds, setReidentifyingIds] = useState(new Set());

  const reidentifyAbortRefs  = useRef(new Map());
  const quotesRef            = useLatestRef(quotes);
  const collectionsRef       = useLatestRef(collections);

  // Abort all in-flight re-identify requests on unmount
  useEffect(() => {
    const refs = reidentifyAbortRefs.current;
    return () => { for (const c of refs.values()) c.abort(); refs.clear(); };
  }, []);

  // ── Delete ──
  // Undo data is captured directly in the toast callback closure,
  // so multiple rapid deletes each get their own independent undo.
  // We capture the ID of the *preceding* quote (neighbor) so that undo can
  // re-insert relative to it — immune to index shifts from other deletes.
  const handleDelete = (id) => {
    const current = quotesRef.current;
    const idx = current.findIndex(q => q.id === id);
    const deleted = current[idx];
    const neighborId = idx > 0 ? current[idx - 1].id : null;
    setDeletingId(id);
    setTimeout(() => {
      setDeletingId(null);
      // Snapshot collection memberships before cleanup
      const collectionSnapshot = (collectionsRef.current || [])
        .filter(c => c.quoteIds.includes(id))
        .map(c => c.id);
      setQuotes(p => p.filter(q => q.id !== id));
      trackDeletion([id]);
      if (cleanCollectionRefs) cleanCollectionRefs([id]);
      showToast("Quote deleted", "Undo", () => {
        setQuotes(p => {
          const n = [...p];
          const insertAt = neighborId ? n.findIndex(q => q.id === neighborId) + 1 : 0;
          n.splice(insertAt, 0, deleted);
          return n;
        });
        untrackDeletion([id]);
        // Restore collection memberships
        collectionSnapshot.forEach(cId => addToCollection(cId, [id]));
      });
    }, DELETE_ANIM_MS);
  };

  // ── Copy single quote ──
  const copyQuote = (q) => {
    const text = QUOTED_CATS.has(q.category)
      ? `"${q.text}" \u2014 ${q.source}`
      : `${q.text} \u2014 ${q.source}`;
    return copyWithToast(text, showToast, "Quote copied").then(ok => {
      if (!ok) return false;
      setCopiedId(q.id);
      setTimeout(() => { setCopiedId(prev => prev === q.id ? null : prev); }, COPY_PULSE_MS);
      return true;
    });
  };

  // ── Share as image ──
  const shareAsImage = async (q) => {
    try {
      const blob = await generateShareImage(q);
      downloadBlob(blob, "commonplace-quote.png");
      showToast("Image saved!", null, null, "success");
    } catch {
      showToast("Couldn't generate image.", null, null, "error");
    }
  };

  // ── Re-identify ──
  const describeChanges = (oldQ, newSource, newCategory) => {
    const parts = [];
    if (newSource !== oldQ.source) parts.push(`source \u2192 ${newSource}`);
    if (newCategory !== oldQ.category) parts.push(`${oldQ.category} \u2192 ${newCategory}`);
    if (parts.length === 0) return "Re-identified \u2014 no changes";
    return `Re-identified: ${parts.join(", ")}`;
  };

  const reIdentify = async (q) => {
    const existing = reidentifyAbortRefs.current.get(q.id);
    if (existing) existing.abort();

    const controller = new AbortController();
    reidentifyAbortRefs.current.set(q.id, controller);

    setReidentifyingIds(prev => addToSet(prev, q.id));
    const clearId = () => {
      reidentifyAbortRefs.current.delete(q.id);
      setReidentifyingIds(prev => removeFromSet(prev, q.id));
    };

    try {
      const localLookup = await loadLocalLookup();
      if (controller.signal.aborted) return;

      const local = localLookup(q.text, null, { exactOnly: true });
      if (local) {
        const snapshot = { ...q };
        setQuotes(prev => prev.map(x => x.id === q.id ? {
          ...x, source: local.source, category: local.category, confidence: local.confidence, updatedAt: Date.now(),
        } : x));
        clearId();
        showToast(describeChanges(q, local.source, local.category), "Undo", () => {
          setQuotes(prev => prev.map(x => x.id === q.id ? snapshot : x));
        });
        return;
      }

      const item = { text: q.text, hint: null };
      const results = await identifyBatch([item], false, controller.signal);
      if (controller.signal.aborted) return;

      if (results.length > 0) {
        const r = results[0];
        const newSource = r.source || UNKNOWN_SOURCE;
        const newCategory = fallbackCategory(r.category, allCats);
        const snapshot = { ...q };
        setQuotes(prev => prev.map(x => x.id === q.id ? {
          ...x,
          source: newSource,
          category: newCategory,
          confidence: r.confidence || "low",
          updatedAt: Date.now(),
        } : x));
        showToast(describeChanges(q, newSource, newCategory), "Undo", () => {
          setQuotes(prev => prev.map(x => x.id === q.id ? snapshot : x));
        });
      } else {
        showToast("Couldn't re-identify this quote. Try again in a moment.", null, null, "error");
      }
    } catch (err) {
      if (err.name === "AbortError") return;
      showToast(describeApiError(err), null, null, "error");
    }
    clearId();
  };

  // ── Batch re-identify (for selected quotes) ──
  const batchReIdentify = async (quoteIds) => {
    const qs = quotesRef.current.filter(q => quoteIds.has(q.id));
    if (qs.length === 0) return;

    const controller = new AbortController();
    const ids = qs.map(q => q.id);
    ids.forEach(id => {
      const existing = reidentifyAbortRefs.current.get(id);
      if (existing) existing.abort();
      reidentifyAbortRefs.current.set(id, controller);
    });
    setReidentifyingIds(prev => addAllToSet(prev, ids));

    // Only release ids this request still owns — a newer reIdentify of the
    // same quote (which aborted us) has taken over the rest
    const clearIds = () => {
      const owned = ids.filter(id => reidentifyAbortRefs.current.get(id) === controller);
      owned.forEach(id => reidentifyAbortRefs.current.delete(id));
      setReidentifyingIds(prev => removeAllFromSet(prev, owned));
    };

    const snapshot = new Map(qs.map(q => [q.id, { ...q }]));
    const updated = new Set();
    const apply = (id, fields) => {
      updated.add(id);
      setQuotes(prev => prev.map(x => x.id === id ? { ...x, ...fields, updatedAt: Date.now() } : x));
    };
    // Only roll back quotes this run changed
    const undo = () => setQuotes(prev => prev.map(q => updated.has(q.id) ? snapshot.get(q.id) : q));

    let lastError = null;
    try {
      const localLookup = await loadLocalLookup();
      if (controller.signal.aborted) { clearIds(); return; }

      // First pass: try local matches
      const needsApi = [];
      qs.forEach(q => {
        const local = localLookup(q.text, null, { exactOnly: true });
        if (local) apply(q.id, { source: local.source, category: local.category, confidence: local.confidence });
        else needsApi.push(q);
      });

      // Second pass: AI for the rest — same batching, retry and failure
      // reporting as the processing pipeline
      const { aborted } = await identifyInBatches(
        needsApi.map(q => ({ id: q.id, text: q.text, hint: null })),
        identifyBatch,
        {
          signal: controller.signal,
          onResults: (chunk, results) => results.forEach(r => {
            const item = chunk[r.i];
            if (!item) return;
            apply(item.id, {
              source: r.source || UNKNOWN_SOURCE,
              category: fallbackCategory(r.category, allCats),
              confidence: r.confidence || "low",
            });
          }),
          onFailed: (_chunk, err) => { lastError = err; },
        },
      );
      clearIds();
      if (aborted) return;
    } catch (err) {
      clearIds();
      if (err.name === "AbortError") return;
      lastError = err;
    }

    const total = qs.length;
    const missed = total - updated.size;
    if (updated.size === 0) {
      showToast(lastError ? describeApiError(lastError) : `Couldn't re-identify ${pluralize(total, "quote")}`, null, null, "error");
    } else if (missed > 0) {
      const reason = lastError ? ` \u2014 ${describeApiError(lastError)}` : "";
      showToast(`Re-identified ${updated.size} of ${pluralize(total, "quote")}; ${missed} failed${reason}`, "Undo", undo, "error");
    } else {
      showToast(`Re-identified ${pluralize(total, "quote")}`, "Undo", undo, "success");
    }
  };

  // ── File import ──
  const entriesToContent = (entries) =>
    entries.map(en => en.hint ? `${en.text} \u2014 ${en.hint}` : en.text).join("\n");

  const handleFileImport = (file, setRawInput, setImportedFileName, onImportCollections) => {
    if (!file) return;

    // Gate: reject files that are too large to process safely in the browser
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
      showToast(`File too large (${sizeMB} MB). Maximum is ${MAX_IMPORT_FILE_BYTES / (1024 * 1024)} MB.`, null, null, "error");
      return;
    }

    const ext = file.name.split(".").pop().toLowerCase();
    if (!["txt", "csv", "json", "md"].includes(ext)) { showToast("Supported formats: .txt, .csv, .json, .md", null, null, "error"); return; }
    const reader = new FileReader();
    reader.onload = (e) => {
      let content = e.target.result;
      let formatLabel = null;
      let skippedCount = 0;

      if (ext === "json") {
        const { entries, collections } = parseJSONQuotes(content);
        if (entries.length > 0) {
          content = entriesToContent(entries);
          formatLabel = "JSON";
          if (collections.length > 0 && onImportCollections) {
            onImportCollections(collections);
          }
        } else {
          showToast("Couldn't find quotes in JSON file. Expected an array with text/quote/content fields.", null, null, "error");
          return;
        }
      } else if (ext === "md") {
        const entries = parseMarkdownQuotes(content);
        if (entries.length > 0) {
          content = entriesToContent(entries);
          formatLabel = "Markdown";
        }
        // If no blockquotes found, treat the whole file as plain text (one quote per line)
      } else if (ext === "txt" && content.includes("==========")) {
        const totalClips = content.split("==========").filter(c => c.trim()).length;
        const entries = parseKindleClippings(content);
        if (entries.length > 0) {
          skippedCount = totalClips - entries.length;
          content = entriesToContent(entries);
          formatLabel = "Kindle highlights";
        }
      } else if (ext === "csv") {
        const headerLine = content.split("\n")[0]?.toLowerCase() || "";
        if (headerLine.includes("highlight")) {
          const totalDataLines = content.split("\n").filter((l, i) => i > 0 && l.trim()).length;
          const entries = parseReadwiseCSV(content);
          if (entries.length > 0) {
            skippedCount = totalDataLines - entries.length;
            content = entriesToContent(entries);
            formatLabel = "Readwise";
          }
        } else {
          // Try Notion-style CSV (has source/author columns)
          const notionEntries = parseNotionCSV(content);
          if (notionEntries.length > 0 && notionEntries.some(e => e.hint)) {
            content = entriesToContent(notionEntries);
            formatLabel = "CSV";
          } else {
            // Generic CSV fallback
            const lines = content.split("\n");
            const headers = parseCSVLine(lines[0]).map(h => h.replace(/"/g, "").trim().toLowerCase());
            const textCol = ["text","quote","quotes","content","entry","name"].reduce((found, key) => {
              const idx = headers.indexOf(key);
              return found >= 0 ? found : idx;
            }, -1);
            const colIdx = textCol >= 0 ? textCol : 0;
            const dataLines = lines.slice(1);
            content = dataLines.map(l => {
              const fields = parseCSVLine(l);
              return fields[colIdx]?.trim() || "";
            }).filter(Boolean).join("\n");
          }
        }
      }

      const count = smartSplit(content).length;
      if (count === 0) {
        showToast(`There\u2019s no text in ${file.name}.`, null, null, "error");
        return;
      }
      setRawInput(content);
      setImportedFileName(file.name);
      let msg = formatLabel
        ? `Loaded ${pluralize(count, "quote")} from ${file.name} (${formatLabel})`
        : `Loaded ${pluralize(count, "quote")} from ${file.name}`;
      if (skippedCount > 0) msg += ` \u00b7 ${pluralize(skippedCount, "line")} skipped`;
      showToast(msg, null, null, "success");
    };
    reader.onerror = () => showToast("Couldn't read file \u2014 it may be corrupted or inaccessible.", null, null, "error");
    reader.readAsText(file);
  };

  return {
    deletingId,
    copiedId,
    reidentifyingIds,
    handleDelete, copyQuote, reIdentify, batchReIdentify,
    handleFileImport,
  };
}
