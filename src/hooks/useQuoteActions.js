import { useState, useRef, useEffect } from "react";
import useLatestRef from "./useLatestRef";
import { fallbackCategory, QUOTED_CATS, UNKNOWN_SOURCE } from "../data/constants";
import { smartSplit } from "../utils/textFormatting";
import { parseKindleClippings, parseReadwiseCSV, parseCSVRows, parseBackup, parseJSONQuotes, parseMarkdownQuotes, parseNotionCSV } from "../utils/parsers";
import { generateShareImage } from "../utils/shareImage";
import { downloadBlob } from "../utils/export";
import { DELETE_ANIM_MS, COPY_PULSE_MS, LOCAL_DB_TIMEOUT_MS, MAX_IMPORT_FILE_BYTES } from "../config";
import { withDeadline } from "../utils/lazyLoad";
import { identifyInBatches } from "../utils/identifyBatches";
import { copyWithToast } from "../utils/shareLinks";
import { describeApiError } from "../utils/apiErrors";
import { snapshotMemberships, revertIdentity } from "../utils/quotes";
import { touch } from "../utils/sync";
import { addToSet, removeFromSet, addAllToSet, removeAllFromSet, pluralize } from "../utils/helpers";

// Without the built-in database, the AI can still answer
const loadLocalLookup = () => withDeadline(import("../data/localQuotes"), LOCAL_DB_TIMEOUT_MS)
  .then(m => m.localLookup, () => () => null);

// Same text, source and category, i.e. nobody has edited it
const sameIdentity = (a, b) => a.text === b.text && a.source === b.source && a.category === b.category;

export default function useQuoteActions({ quotes, setQuotes, allCats, showToast, identifyBatch, trackDeletion, untrackDeletion, cleanCollectionRefs, collections, addToCollection }) {
  const [deletingId, setDeletingId]             = useState(null);
  const [copiedId, setCopiedId]                 = useState(null);
  const [reidentifyingIds, setReidentifyingIds] = useState(new Set());

  const deletingRef          = useRef(new Set());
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
    // Asked again during the fade-out: one delete, one undo
    if (deletingRef.current.has(id)) return;
    deletingRef.current.add(id);
    setDeletingId(id);
    setTimeout(() => {
      deletingRef.current.delete(id);
      setDeletingId(prev => prev === id ? null : prev);
      const current = quotesRef.current;
      const idx = current.findIndex(q => q.id === id);
      if (idx < 0) return; // already gone (another tab, a bulk delete)
      const deleted = current[idx];
      const neighborId = idx > 0 ? current[idx - 1].id : null;
      // Snapshot collection memberships before cleanup
      const collectionSnapshot = snapshotMemberships(collectionsRef.current, [id]);
      setQuotes(p => p.filter(q => q.id !== id));
      trackDeletion([id]);
      if (cleanCollectionRefs) cleanCollectionRefs([id]);
      showToast("Quote deleted", "Undo", () => {
        setQuotes(p => {
          if (p.some(q => q.id === id)) return p;
          const n = [...p];
          const insertAt = neighborId ? n.findIndex(q => q.id === neighborId) + 1 : 0;
          n.splice(insertAt, 0, touch(deleted));
          return n;
        });
        untrackDeletion([id]);
        // Restore collection memberships
        collectionSnapshot.forEach(c => addToCollection(c.id, [id]));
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

    // The answer is for the quote as it was. One edited or deleted by hand
    // while the request was out keeps what the person did.
    const apply = (source, category, confidence) => {
      const now = quotesRef.current.find(x => x.id === q.id);
      if (!now) return;
      if (!sameIdentity(now, q)) {
        showToast("You changed this quote while it was being looked up, so your version was kept.");
        return;
      }
      setQuotes(prev => prev.map(x => x.id === q.id && sameIdentity(x, q) ? { ...x, source, category, confidence, updatedAt: Date.now() } : x));
      showToast(describeChanges(q, source, category), "Undo", () => {
        setQuotes(prev => revertIdentity(prev, new Map([[q.id, q]])));
      });
    };

    try {
      const localLookup = await loadLocalLookup();
      if (controller.signal.aborted) return;

      const local = localLookup(q.text, null, { exactOnly: true });
      if (local) {
        clearId();
        apply(local.source, local.category, local.confidence);
        return;
      }

      const item = { text: q.text, hint: null };
      const results = await identifyBatch([item], false, controller.signal);
      if (controller.signal.aborted) return;

      if (results.length > 0) {
        const r = results[0];
        apply(r.source || UNKNOWN_SOURCE, fallbackCategory(r.category, allCats), r.confidence || "low");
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

    const before = new Map(qs.map(q => [q.id, q]));
    const updated = new Map();
    const answered = new Set();
    const apply = (id, fields) => {
      const q = before.get(id);
      answered.add(id);
      // Edited by hand or deleted since the run started: that stays
      const now = quotesRef.current.find(x => x.id === id);
      if (!now || !sameIdentity(now, q)) return;
      updated.set(id, q);
      setQuotes(prev => prev.map(x => x.id === id && sameIdentity(x, q) ? { ...x, ...fields, updatedAt: Date.now() } : x));
    };
    // Only roll back quotes this run changed
    const undo = () => setQuotes(prev => revertIdentity(prev, updated));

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
    const missed = total - answered.size;
    if (updated.size === 0) {
      showToast(lastError ? describeApiError(lastError) : `Couldn't re-identify ${pluralize(total, "quote")}`, null, null, "error");
    } else if (missed > 0) {
      const reason = lastError ? ` \u2014 ${describeApiError(lastError)}` : "";
      showToast(`Re-identified ${updated.size} of ${pluralize(total, "quote")}; ${missed} failed${reason}`, "Undo", undo, "error");
    } else {
      showToast(`Re-identified ${pluralize(updated.size, "quote")}`, "Undo", undo, "success");
    }
  };

  // ── File import ──
  // One entry per line, so a quote with line breaks has to be joined into one
  const oneLine = (text) => text.replace(/\s*\r?\n\s*/g, " ");
  const entriesToContent = (entries) =>
    entries.map(en => oneLine(en.hint ? `${en.text} \u2014 ${en.hint}` : en.text)).join("\n");

  const handleFileImport = (file, setRawInput, setImportedFileName, onRestoreBackup) => {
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
        const backup = onRestoreBackup && parseBackup(content);
        if (backup) {
          onRestoreBackup(backup);
          return;
        }
        const { entries } = parseJSONQuotes(content);
        if (entries.length > 0) {
          content = entriesToContent(entries);
          formatLabel = "JSON";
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
        const rows = parseCSVRows(content);
        const headers = (rows[0] || []).map(h => h.toLowerCase());
        const readwise = headers.includes("highlight") ? parseReadwiseCSV(content) : [];
        // Notion and similar: has source/author columns
        const withSources = readwise.length > 0 ? [] : parseNotionCSV(content);
        if (readwise.length > 0) {
          skippedCount = rows.length - 1 - readwise.length;
          content = entriesToContent(readwise);
          formatLabel = "Readwise";
        } else if (withSources.some(e => e.hint)) {
          content = entriesToContent(withSources);
          formatLabel = "CSV";
        } else {
          // Any other CSV: the column named like text, or the first one. With no
          // such name there may be no header row, so the first row is kept.
          const textCol = ["text", "quote", "quotes", "content", "entry", "name"]
            .map(key => headers.indexOf(key)).find(i => i >= 0) ?? -1;
          content = (textCol >= 0 ? rows.slice(1) : rows)
            .map(fields => oneLine(fields[Math.max(textCol, 0)] || "")).filter(Boolean).join("\n");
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
