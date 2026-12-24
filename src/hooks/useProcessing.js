import { pluralize } from "../utils/helpers";
import { useReducer, useRef, useEffect } from "react";
import useLatestRef from "./useLatestRef";
import { buildValidCats, fallbackCategory, UNKNOWN_SOURCE } from "../data/constants";
import {
  makeSimilarityKey, similarityFromKeys, smartParse, smartSplit, basicFormat,
  initProperNouns,
} from "../utils/textFormatting";
import { initNlp } from "../utils/smartRestore";
import { makeQuote } from "../utils/quotes";
import { removeFromStorage } from "../utils/storage";
import { apiRequest } from "../utils/api";
import { importWithRetry, withDeadline } from "../utils/lazyLoad";
import { describeApiError } from "../utils/apiErrors";
import { identifyInBatches, makeBatches, toIdentifyItem, isCutForAI } from "../utils/identifyBatches";
import {
  AUTO_GROUP_TIMEOUT_MS, AUTO_GROUP_BATCH_SIZE, LOOKUP_BATCH_SIZE, LOOKUP_CONCURRENCY,
  LOOKUP_TIMEOUT_MS, LOCAL_DB_TIMEOUT_MS, NLP_TIMEOUT_MS,
  PROCESSING_DONE_MS, DUPE_SIMILARITY_THRESHOLD, LS_DRAFT,
} from "../config";

// Strip outer ** wrapping that the AI sometimes adds to cleanText
const stripOuterBold = t => t && t.startsWith("**") && t.endsWith("**") ? t.slice(2, -2) : t;

// `err` is null when the AI answered but left some entries out
const failureMessage = (err, count) =>
  `${err ? describeApiError(err) : "AI didn't have an answer for everything."} (${pluralize(count, "entry", "entries")} affected)`;

// ── State machine ──
// idle → dupes → processing → done → idle
//                    ↓
//                  error (partial)

export const INITIAL_STATE = {
  isProcessing: false,
  processingDone: false,
  progress: null,
  identifiedFeed: [],
  apiError: null,
  failedEntries: [],
  isRetrying: false,
  pendingDupes: [],
  dupeDecisions: {},
  formattingEnabled: true,
  stats: null,
};

export function processingReducer(state, action) {
  switch (action.type) {
    case "START":
      return {
        ...state,
        isProcessing: true,
        processingDone: false,
        progress: null,
        identifiedFeed: [],
        apiError: null,
        failedEntries: [],
        isRetrying: false,
        stats: { dupes: action.dupes ?? 0, total: action.total ?? 0 },
      };
    case "PROGRESS":
      return { ...state, progress: action.progress };
    case "FEED":
      return { ...state, identifiedFeed: action.feed };
    case "FEED_APPEND":
      return { ...state, identifiedFeed: [...state.identifiedFeed, ...action.items] };
    case "API_ERROR":
      return { ...state, apiError: action.error };
    case "FAILED_ENTRIES":
      return { ...state, failedEntries: action.entries };
    case "RETRY_START":
      return { ...state, isRetrying: true };
    case "RETRY_END":
      return {
        ...state,
        isRetrying: false,
        apiError: action.error,
        failedEntries: action.entries,
        stats: state.stats && { ...state.stats, api: (state.stats.api || 0) + action.fixed, failed: action.entries.length },
      };
    case "DONE":
      return {
        ...state,
        processingDone: true,
        progress: { total: action.total, done: action.total, current: "Done!", phase: "complete" },
        stats: { ...(state.stats || {}), ...action.stats },
      };
    case "FINISH":
      return { ...state, isProcessing: false, processingDone: false, progress: null };
    case "CANCEL":
      return { ...state, isProcessing: false, processingDone: false, progress: null };
    case "SHOW_DUPES":
      return { ...state, pendingDupes: action.dupes, dupeDecisions: action.decisions };
    case "SET_DUPE_DECISION":
      return { ...state, dupeDecisions: { ...state.dupeDecisions, [action.index]: action.decision } };
    case "CLEAR_DUPES":
      return { ...state, pendingDupes: [], dupeDecisions: {} };
    case "DISMISS_ERROR":
      return { ...state, apiError: null };
    case "DISMISS_STATS":
      return { ...state, stats: null };
    case "SET_FORMATTING":
      return { ...state, formattingEnabled: action.enabled };
    case "RESET":
      return { ...INITIAL_STATE, formattingEnabled: state.formattingEnabled };
    default:
      return state;
  }
}

export default function useProcessing({ quotes, setQuotes, allCats, goPhase, showToast }) {
  const [state, dispatch] = useReducer(processingReducer, INITIAL_STATE);
  const autoTransitionRef = useRef(null);
  const pendingContinuationRef = useRef(null);
  const abortRef = useRef(null);
  const runRef = useRef(null);

  // Abort in-flight requests and clear timers on unmount
  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
      if (autoTransitionRef.current) clearTimeout(autoTransitionRef.current);
    };
  }, []);

  // Refs for latest values — so callbacks never read stale closures
  const quotesRef = useLatestRef(quotes);
  const stateRef = useLatestRef(state);

  // ── API: batch identification ──
  const identifyBatch = async (items, withFormatting = false, externalSignal) => {
    if (items.length === 0) return [];
    // The server builds the prompt from these (and caches the results itself)
    // apiRequest throws the server's own error message (e.g. the daily AI
    // cap) with .status attached, so describeApiError can show it.
    const d = await apiRequest("/api/identify", {
      body: { formatting: withFormatting, items: items.map(toIdentifyItem) },
      signal: externalSignal,
    });
    if (!Array.isArray(d?.results)) throw new Error("Invalid API response structure");
    // For an entry the AI only saw the start of, its cleaned-up text would
    // replace the whole thing with that start
    return d.results.map(r => (r?.cleanText && items[r.i] && isCutForAI(items[r.i]) ? { ...r, cleanText: undefined } : r));
  };

  // ── Processing pipeline — sub-functions ──

  // Phase 1: Match entries against the local quote database
  const handleLocalLookup = async (unique, useFormatting) => {
    // The database is a big download. If it doesn't arrive, everything goes on
    // to the online lookup and AI instead of waiting on it.
    let localLookup = () => null;
    try {
      const db = await withDeadline(importWithRetry(() => import("../data/localQuotes")), LOCAL_DB_TIMEOUT_MS);
      initProperNouns(db.default);
      localLookup = db.localLookup;
    } catch (err) {
      console.warn("[Commonplace] Quote database didn't load, using online lookup only.", err);
    }

    const localMatches = [];
    const needsApi = [];
    unique.forEach((p, i) => {
      const match = localLookup(p.text, p.hint);
      if (match) localMatches.push({ ...p, idx: i, result: match });
      else needsApi.push({ ...p, idx: i });
    });

    if (localMatches.length > 0) {
      dispatch({ type: "FEED", feed: localMatches.map(m => ({
        text: useFormatting ? basicFormat(m.text) : m.text,
        source: m.result.source, category: m.result.category,
      })) });
    }
    dispatch({ type: "PROGRESS", progress: { total: unique.length, done: localMatches.length, current: `${localMatches.length} identified locally, ${needsApi.length} need lookup…`, phase: "local" } });

    return { localMatches, needsApi };
  };

  // Phase 2: Check external sources (Wikiquote, Open Library, server cache)
  // "high" confidence results are trusted outright and skip the AI step below.
  // "medium" confidence results are only a lead — they're carried forward as a
  // candidate for the AI to confirm or correct, rather than accepted as-is.
  const handleExternalLookup = async (unique, needsApi, localCount, signal) => {
    const lookupResults = new Map();
    const lookupCandidates = new Map();
    if (needsApi.length === 0) return { lookupResults, lookupCandidates, stillNeedsApi: [] };

    try {
      dispatch({ type: "PROGRESS", progress: { total: unique.length, done: localCount, current: "Checking online databases…", phase: "lookup" } });
      // One deadline for the whole step, however many requests it takes. A
      // request that fails or runs out of time leaves its entries to the AI.
      const deadline = Date.now() + LOOKUP_TIMEOUT_MS;
      let next = 0;
      const worker = async () => {
        while (next < needsApi.length && !signal.aborted && Date.now() < deadline) {
          const chunk = needsApi.slice(next, next += LOOKUP_BATCH_SIZE);
          const { results } = await apiRequest("/api/lookup", {
            body: { quotes: chunk.map(p => ({ text: p.text, hint: p.hint || null })) },
            timeoutMs: deadline - Date.now(), signal,
          }).catch(() => ({}));
          (Array.isArray(results) ? results : []).forEach(r => {
            const item = r?.found && chunk[r.i];
            if (item) (r.confidence === "high" ? lookupResults : lookupCandidates).set(item.idx, r);
          });
        }
      };
      await Promise.all(Array.from({ length: LOOKUP_CONCURRENCY }, worker));
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    } catch (err) {
      if (signal.aborted) throw err;
      // Lookup is optional — fall through to AI
    }

    const stillNeedsApi = needsApi
      .filter(p => !lookupResults.has(p.idx))
      .map(p => {
        const candidate = lookupCandidates.get(p.idx);
        return candidate ? { ...p, lookupCandidate: candidate } : p;
      });
    if (lookupResults.size > 0) {
      dispatch({ type: "FEED_APPEND", items: [...lookupResults].map(([idx, r]) => (
        { text: unique[idx].text, source: r.source, category: r.category }
      )) });
      dispatch({ type: "PROGRESS", progress: { total: unique.length, done: localCount + lookupResults.size, current: `${lookupResults.size} found online, ${stillNeedsApi.length} need AI…`, phase: "lookup" } });
    }

    return { lookupResults, lookupCandidates, stillNeedsApi };
  };

  // Phase 3: Send remaining entries to Claude for AI identification in batches
  // (pipelined, each failed batch retried once — see utils/identifyBatches.js)
  // Fills `apiResults` as answers arrive; returns the last batch error, if any.
  const handleApiBatch = async (unique, stillNeedsApi, preAiDone, useFormatting, signal, apiResults) => {
    let lastError = null, failedCount = 0;

    // Several batches run at once (see API_BATCH_CONCURRENCY), so progress
    // counts batches as they finish rather than as they start
    const totalBatches = makeBatches(stillNeedsApi).length;
    let finishedBatches = 0, finishedItems = 0;
    const reportProgress = (waiting = false) => {
      dispatch({ type: "PROGRESS", progress: {
        total: unique.length, done: preAiDone + finishedItems,
        current: totalBatches > 1 ? `AI identifying… ${finishedBatches}/${totalBatches} batches done` : "AI identifying…",
        phase: "api", waiting,
      } });
    };
    const finishBatch = (chunk) => { finishedBatches++; finishedItems += chunk.length; reportProgress(); };
    reportProgress();

    await identifyInBatches(stillNeedsApi, identifyBatch, {
      withFormatting: useFormatting,
      signal,
      onWait: () => reportProgress(true),
      onResults: (chunk, results) => {
        results.forEach(r => { const item = chunk[r.i]; if (item) apiResults.set(item.idx, r); });
        dispatch({ type: "FEED_APPEND", items: results.map(r => {
          const item = chunk[r.i];
          return { text: (useFormatting && r.cleanText) ? stripOuterBold(r.cleanText) : (item?.text || ""), source: r.source || UNKNOWN_SOURCE, category: fallbackCategory(r.category, allCats) };
        }) });
        finishBatch(chunk);
      },
      onFailed: (chunk, err) => {
        lastError = err;
        failedCount += chunk.length;
        finishBatch(chunk);
        dispatch({ type: "API_ERROR", error: failureMessage(err, failedCount) });
      },
    });

    return lastError;
  };

  // Turn entry `i` into a quote from whatever has been found for it so far
  const toQuote = ({ unique, useFormatting, found }, i) => {
    const p = unique[i];
    const fmt = (t) => useFormatting ? basicFormat(t) : t;
    const local = found.local.get(i);
    if (local) return makeQuote(fmt(p.text), local.result.source, local.result.category, local.result.confidence);
    const lookup = found.lookup.get(i);
    if (lookup) return makeQuote(fmt(p.text), lookup.source, fallbackCategory(lookup.category, allCats), lookup.confidence || "medium");
    const api = found.api.get(i);
    if (api) return makeQuote((useFormatting && api.cleanText) ? stripOuterBold(api.cleanText) : p.text, api.source || p.hint, fallbackCategory(api.category, allCats), api.confidence);
    // Not identified. An unverified lookup candidate beats losing it entirely.
    const candidate = found.candidates.get(i);
    if (candidate) return makeQuote(fmt(p.text), candidate.source, fallbackCategory(candidate.category, allCats), "medium");
    return makeQuote(fmt(p.text), p.hint);
  };
  const isIdentified = ({ found }, i) => found.local.has(i) || found.lookup.has(i) || found.api.has(i);
  const hasText = q => q.text && q.text.trim();

  // ── Processing pipeline — orchestrator ──
  const runProcessing = async (unique, useFormatting = false) => {
    if (abortRef.current) abortRef.current.abort();
    const abortController = new AbortController();
    abortRef.current = abortController;
    const signal = abortController.signal;

    // Everything found so far, so stopping halfway (or something breaking) keeps it
    const run = {
      unique, useFormatting,
      found: { local: new Map(), lookup: new Map(), candidates: new Map(), api: new Map() },
    };
    runRef.current = run;
    const { found } = run;
    dispatch({ type: "PROGRESS", progress: { total: unique.length, done: 0, current: "Checking known quotes…", phase: "local" } });

    let apiError = null;
    try {
      // Kick off the compromise (NLP) load in parallel with the local-DB import.
      // Only formatting paths need it, so only block on it when useFormatting is
      // set, and not for long: without it, formatting falls back to simpler rules.
      const nlpReady = initNlp();
      if (useFormatting) await withDeadline(nlpReady, NLP_TIMEOUT_MS).catch(() => {});

      const { localMatches, needsApi } = await handleLocalLookup(unique, useFormatting);
      localMatches.forEach(m => found.local.set(m.idx, m));
      if (signal.aborted) return;

      const { lookupResults, lookupCandidates, stillNeedsApi } = await handleExternalLookup(unique, needsApi, localMatches.length, signal);
      found.lookup = lookupResults;
      found.candidates = lookupCandidates;
      if (signal.aborted) return;

      if (stillNeedsApi.length > 0) {
        apiError = await handleApiBatch(unique, stillNeedsApi, localMatches.length + lookupResults.size, useFormatting, signal, found.api);
      }
    } catch (err) {
      if (signal.aborted) return;
      // Never leave someone on this screen: save what there is and offer a retry
      console.error("[Commonplace] Processing failed:", err);
      apiError = err;
    }
    if (signal.aborted) return;

    const quotesByIdx = unique.map((_, i) => toQuote(run, i));
    const validQuotes = quotesByIdx.filter(hasText);
    // Entries nothing identified, including ones the AI left out of its answer.
    // They're saved as they are, and "Retry" fills them in by quote ID.
    const failed = unique.flatMap((p, i) => {
      const q = quotesByIdx[i];
      if (isIdentified(run, i) || !hasText(q)) return [];
      return [{ ...p, lookupCandidate: found.candidates.get(i), id: q.id, source: q.source, category: q.category, useFormatting }];
    });
    // Always added on, never swapped in: a backup or another tab may have filled
    // the library while this ran
    setQuotes(prev => [...prev, ...validQuotes]);
    if (failed.length > 0) {
      dispatch({ type: "FAILED_ENTRIES", entries: failed });
      dispatch({ type: "API_ERROR", error: failureMessage(apiError, failed.length) });
    }
    dispatch({ type: "DONE", total: unique.length, stats: { local: found.local.size, lookup: found.lookup.size, api: found.api.size, failed: failed.length, total: unique.length } });
    removeFromStorage(LS_DRAFT);
    // Auto-transition after processing completes
    if (autoTransitionRef.current) clearTimeout(autoTransitionRef.current);
    autoTransitionRef.current = setTimeout(() => {
      if (abortRef.current?.signal?.aborted) return;
      autoTransitionRef.current = null;
      dispatch({ type: "FINISH" });
      goPhase("results");
    }, PROCESSING_DONE_MS);
  };

  const processEntries = async (inputText, appendMode = false, useFormatting = false, preSplitLines = null) => {
    const lines = preSplitLines || smartSplit(inputText.trim());
    if (!lines.length) return;

    const parsed = lines.map(l => smartParse(l));

    const unique = [];
    const seen = [];
    const seenExact = new Map();
    const addSeen = (entry) => { seen.push(entry); seenExact.set(entry.norm, entry); };
    // Store the precomputed word Set alongside each seen entry so the fuzzy
    // comparison below never rebuilds it — the seen list is scanned once per
    // incoming entry (O(new × existing)).
    const makeSeen = (text, source) => { const k = makeSimilarityKey(text); return { norm: k.norm, words: k.words, text, source }; };
    if (appendMode) {
      for (const q of quotesRef.current) addSeen(makeSeen(q.text, q.source));
    }
    if (appendMode && pendingContinuationRef.current) {
      for (const p of pendingContinuationRef.current.unique) {
        addSeen(makeSeen(p.text, p.hint));
      }
    }
    const nearDupes = [];

    parsed.forEach(p => {
      const key = makeSimilarityKey(p.text);
      const norm = key.norm;
      let match = seenExact.get(norm);
      if (!match) {
        match = seen.find(s => similarityFromKeys(s, key, DUPE_SIMILARITY_THRESHOLD) > DUPE_SIMILARITY_THRESHOLD);
      }

      if (match) {
        nearDupes.push({
          incoming: p,
          matchedText: match.text || match.norm,
          matchedSource: match.source || null
        });
      } else {
        unique.push(p);
        addSeen({ norm, words: key.words, text: p.text, source: p.hint });
      }
    });

    if (nearDupes.length > 0) {
      dispatch({ type: "SHOW_DUPES", dupes: nearDupes, decisions: Object.fromEntries(nearDupes.map((_, i) => [i, "skip"])) });
      pendingContinuationRef.current = { unique, seen, appendMode, totalParsed: parsed.length, useFormatting };
      return;
    }

    dispatch({ type: "START", dupes: 0, total: unique.length });
    goPhase("processing");
    await runProcessing(unique, useFormatting);
  };

  const handleDupesContinue = async () => {
    if (!pendingContinuationRef.current) return;
    const { unique, appendMode, useFormatting } = pendingContinuationRef.current;
    const finalUnique = [...unique];
    let keptCount = 0;

    const currentState = stateRef.current;
    currentState.pendingDupes.forEach((dupe, i) => {
      const decision = currentState.dupeDecisions[i];

      if (decision === "keep") {
        finalUnique.push(dupe.incoming);
        keptCount++;
      } else if (decision === "merge") {
        const mergedSource = dupe.matchedSource && dupe.incoming.hint
          ? `${dupe.incoming.hint} / ${dupe.matchedSource}`
          : dupe.incoming.hint || dupe.matchedSource || "Unknown";
        finalUnique.push({ ...dupe.incoming, hint: mergedSource });
        keptCount++;
      }
    });

    const dupes = currentState.pendingDupes.length - keptCount;
    dispatch({ type: "CLEAR_DUPES" });
    pendingContinuationRef.current = null;

    // Everything was already saved: say so, rather than run an empty job
    if (finalUnique.length === 0 && appendMode) {
      showToast?.(`Nothing new to add. ${pluralize(dupes, "duplicate")} skipped.`);
      return;
    }

    dispatch({ type: "START", dupes, total: finalUnique.length });
    goPhase("processing");
    await runProcessing(finalUnique, useFormatting);
  };

  // Identify the entries that failed, in place: they're already in the library.
  // Skips any that were deleted or edited by hand since. Returns how many it fixed.
  const retryFailed = async () => {
    const { failedEntries, isRetrying } = stateRef.current;
    if (!failedEntries.length || isRetrying) return 0;
    const byId = new Map(quotesRef.current.map(q => [q.id, q]));
    const todo = failedEntries.filter(e => {
      const q = byId.get(e.id);
      return q && q.source === e.source && q.category === e.category;
    });

    const controller = new AbortController();
    abortRef.current = controller;
    dispatch({ type: "RETRY_START" });

    const fixed = new Map();
    let error = null;
    const { aborted } = await identifyInBatches(todo, identifyBatch, {
      withFormatting: !!todo[0]?.useFormatting,
      signal: controller.signal,
      onResults: (chunk, results) => results.forEach(r => {
        const entry = chunk[r.i];
        if (!entry) return;
        fixed.set(entry.id, {
          ...(entry.useFormatting && r.cleanText ? { text: stripOuterBold(r.cleanText) } : {}),
          source: r.source || entry.source,
          category: fallbackCategory(r.category, allCats),
          confidence: r.confidence || "low",
          updatedAt: Date.now(),
        });
      }),
      onFailed: (_chunk, err) => { error = err; },
    });
    if (aborted) return 0;

    if (fixed.size > 0) setQuotes(prev => prev.map(q => fixed.has(q.id) ? { ...q, ...fixed.get(q.id) } : q));
    const left = todo.filter(e => !fixed.has(e.id));
    dispatch({
      type: "RETRY_END", entries: left, fixed: fixed.size,
      error: left.length > 0 ? failureMessage(error, left.length) : null,
    });
    return fixed.size;
  };

  // Skip the auto-transition timer and go directly to results
  const skipToResults = () => {
    if (autoTransitionRef.current) {
      clearTimeout(autoTransitionRef.current);
      autoTransitionRef.current = null;
    }
    dispatch({ type: "FINISH" });
    goPhase("results");
  };

  // Cancel processing: abort in-flight requests and keep what was identified.
  // Returns the counts, and `addRest` to save the others as they were written.
  const cancelProcessing = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (autoTransitionRef.current) {
      clearTimeout(autoTransitionRef.current);
      autoTransitionRef.current = null;
    }
    const run = runRef.current;
    runRef.current = null;
    const all = (run?.unique ?? []).map((_, i) => ({ quote: toQuote(run, i), done: isIdentified(run, i) })).filter(x => hasText(x.quote));
    const saved = all.filter(x => x.done).map(x => x.quote);
    const rest = all.filter(x => !x.done).map(x => x.quote);
    if (saved.length > 0) setQuotes(prev => [...prev, ...saved]);
    dispatch({ type: "CANCEL" });
    const toResults = saved.length > 0 || quotesRef.current.length > 0;
    goPhase(toResults ? "results" : "input");
    return { saved: saved.length, left: rest.length, toResults, addRest: () => setQuotes(prev => [...prev, ...rest]) };
  };

  // Reset processing-specific state (called by handleClear in App)
  const resetProcessingState = () => {
    if (abortRef.current) { abortRef.current.abort(); abortRef.current = null; }
    if (autoTransitionRef.current) { clearTimeout(autoTransitionRef.current); autoTransitionRef.current = null; }
    dispatch({ type: "RESET" });
    pendingContinuationRef.current = null;
  };

  // ── AI auto-group: find quotes matching a theme ──
  const autoGroup = async (theme, quotesList, externalSignal) => {
    if (!theme || quotesList.length === 0) return [];

    // The server takes a limited number at a time
    const chunks = [];
    for (let i = 0; i < quotesList.length; i += AUTO_GROUP_BATCH_SIZE) chunks.push(quotesList.slice(i, i + AUTO_GROUP_BATCH_SIZE));
    const matches = await Promise.all(chunks.map(async (chunk) => {
      const { indices } = await apiRequest("/api/auto-group", {
        body: { theme, quotes: chunk.map(q => q.text) },
        timeoutMs: AUTO_GROUP_TIMEOUT_MS,
        signal: externalSignal,
      });
      if (!Array.isArray(indices)) throw new Error("Invalid API response structure");
      return indices.map(i => chunk[i]?.id).filter(Boolean);
    }));
    return matches.flat();
  };

  // Expose setters for individual fields still needed by App.jsx
  const setDupeDecision = (index, decision) => {
    dispatch({ type: "SET_DUPE_DECISION", index, decision });
  };

  const setFormattingEnabled = (enabled) => {
    dispatch({ type: "SET_FORMATTING", enabled });
  };

  const dismissApiError = () => {
    dispatch({ type: "DISMISS_ERROR" });
  };

  const dismissStats = () => {
    dispatch({ type: "DISMISS_STATS" });
  };

  const actions = {
    identifyBatch, autoGroup,
    processEntries, handleDupesContinue, retryFailed,
    skipToResults, cancelProcessing, resetProcessingState,
    setDupeDecision, setFormattingEnabled,
    dismissApiError, dismissStats,
  };

  return { ...state, ...actions };
}
