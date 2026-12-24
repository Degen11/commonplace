import { useState, useRef, useEffect, lazy, Suspense } from "react";
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "motion/react";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import useProcessing from "../hooks/useProcessing";
import useQuoteActions from "../hooks/useQuoteActions";
import useTheme from "../hooks/useTheme";

import { useToastContext } from "../contexts/ToastContext";
import { useQuotesStore } from "../stores/quotesStore";
import { DEFAULT_CATEGORIES } from "../data/constants";
import { pluralize } from "../utils/helpers";
import { loadString, saveString, removeFromStorage } from "../utils/storage";
import { smartSplit } from "../utils/textFormatting";
import { importWithRetry } from "../utils/lazyLoad";
import {
  DRAFT_SAVE_DEBOUNCE_MS,
  LS_DRAFT,
  LS_SKIP_REVIEW,
  REVIEW_MIN_ENTRIES,
  REVIEW_LONG_LINE_CHARS,
} from "../config";

import InputPhase from "./InputPhase";
import ProcessingPhase from "./ProcessingPhase";
import SectionErrorBoundary from "./SectionErrorBoundary";
import ResultsSkeleton from "./ResultsSkeleton";
import SharedLinkScreen from "./SharedLinkScreen";
import LoadingOverlay from "./LoadingOverlay";
import TooltipLayer from "./TooltipLayer";

const loadResults = () => importWithRetry(() => import("./ResultsPhase"));
const loadDupeModal = () => importWithRetry(() => import("./DupeModal"));
const loadReviewModal = () => importWithRetry(() => import("./EntryReviewModal"));
const ResultsPhase = lazy(loadResults);
const OnboardingModal = lazy(() => import("./OnboardingModal"));
const DupeModal = lazy(loadDupeModal);
const EntryReviewModal = lazy(loadReviewModal);

// Fetch code ahead of the moment it's needed. A failure here doesn't matter:
// it's asked for again when it's really wanted.
const prefetch = (...loaders) => loaders.forEach(load => load().catch(() => {}));

export default function Commonplace() {
  const { showToast } = useToastContext();

  // Direct Zustand subscriptions — each selector triggers re-render only when its slice changes
  const quotes = useQuotesStore(s => s.quotes);
  const setQuotes = useQuotesStore(s => s.setQuotes);
  const customCats = useQuotesStore(s => s.customCats);
  const setCustomCats = useQuotesStore(s => s.setCustomCats);
  const initialLoading = useQuotesStore(s => s.initialLoading);
  const sharedLink = useQuotesStore(s => s.sharedLink);
  const isSharedView = useQuotesStore(s => s.isSharedView);
  const trackDeletion = useQuotesStore(s => s.trackDeletion);
  const untrackDeletion = useQuotesStore(s => s.untrackDeletion);
  const collections = useQuotesStore(s => s.collections);
  const createCollection = useQuotesStore(s => s.createCollection);
  const addToCollection = useQuotesStore(s => s.addToCollection);
  const removeFromCollection = useQuotesStore(s => s.removeFromCollection);
  const updateCollectionIcon = useQuotesStore(s => s.updateCollectionIcon);
  const cleanCollectionRefs = useQuotesStore(s => s.cleanCollectionRefs);
  const restoreBackup = useQuotesStore(s => s.restoreBackup);
  const allCats = [...DEFAULT_CATEGORIES, ...customCats];

  const [phase, setPhase]         = useState(() => quotes.length > 0 ? "results" : "input");
  const [rawInput, setRawInput]   = useState(() => loadString(LS_DRAFT, ""));

  const processing = useProcessing({ quotes, setQuotes, allCats, goPhase: setPhase, showToast });
  const {
    isProcessing, processingDone, progress, identifiedFeed,
    apiError, failedEntries, isRetrying,
    stats,
    pendingDupes, dupeDecisions, setDupeDecision,
    formattingEnabled, setFormattingEnabled,
    processEntries, handleDupesContinue, retryFailed,
    identifyBatch, autoGroup, skipToResults, cancelProcessing, resetProcessingState,
    dismissApiError, dismissStats,
  } = processing;

  const {
    deletingId,
    copiedId,
    reidentifyingIds,
    handleDelete, copyQuote, reIdentify, batchReIdentify,
    handleFileImport,
  } = useQuoteActions({ quotes, setQuotes, allCats, showToast, identifyBatch, trackDeletion, untrackDeletion, cleanCollectionRefs, collections, addToCollection });

  // A shared link has its own loading and error screen instead of the landing page
  const openingShared = sharedLink.status !== "idle";

  const { dark, cycleTheme: toggleTheme, themeMode } = useTheme({ landing: phase === "input" && !openingShared });
  const [inputTab, setInputTab]               = useState("paste");
  const [isDragOver, setIsDragOver]           = useState(false);
  const [importedFileName, setImportedFileName] = useState(null);
  const fileInputRef        = useRef(null);

  // When quotes are loaded from sync/shared link, transition to results
  const [prevQuotesEmpty, setPrevQuotesEmpty] = useState(quotes.length === 0);
  const [carriedDraft, setCarriedDraft] = useState("");
  if (prevQuotesEmpty && quotes.length > 0 && phase === "input") {
    setPrevQuotesEmpty(false);
    // Anything already typed on the landing page moves along to "Add quotes"
    setCarriedDraft(rawInput);
    setPhase("results");
  }
  if (!prevQuotesEmpty && quotes.length === 0) {
    setPrevQuotesEmpty(true);
  }

  // Auto-save raw input draft
  useEffect(() => {
    const t = setTimeout(() => {
      if (rawInput.trim()) saveString(LS_DRAFT, rawInput);
      else removeFromStorage(LS_DRAFT);
    }, DRAFT_SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [rawInput]);

  // Warn before leaving mid-identification — a refresh discards in-flight progress.
  // Only while actively processing; the completion screen doesn't need a guard.
  useEffect(() => {
    if (phase !== "processing" || processingDone) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase, processingDone]);

  // The dialogs that can follow "Organize", once there's something to organize
  const hasDraft = !!rawInput.trim();
  useEffect(() => {
    if (hasDraft) prefetch(loadReviewModal, loadDupeModal);
  }, [hasDraft]);

  // Results come next, so have their code ready by the time the work is done
  useEffect(() => {
    if (phase === "processing") prefetch(loadResults);
  }, [phase]);

  useEffect(() => {
    if (openingShared) return; // the page already has the collection's own title
    const baseTitle = "Commonplace";
    if (phase === "processing" && progress) {
      document.title = `(${progress.done}/${progress.total}) Organizing\u2026 \u2014 ${baseTitle}`;
    } else if (quotes.length > 0) {
      document.title = `(${quotes.length}) ${baseTitle}`;
    } else if (phase === "input") {
      // Keep the full marketing title (matches index.html and the OG/schema
      // tags) on the empty landing page \u2014 this is the title search engines
      // actually index, so it shouldn't collapse to the bare app name.
      document.title = `${baseTitle} \u2014 Free AI Quote Organizer`;
    } else {
      document.title = baseTitle;
    }
  }, [quotes, phase, progress, openingShared]);

  const [pendingReview, setPendingReview] = useState(null);

  const handleProcess = () => {
    const lines = smartSplit(rawInput.trim());
    if (!lines.length) return;

    // Skip the review step unless there's actually something worth reviewing
    // (a lot of lines, or a suspiciously long one — likely a pasted paragraph
    // rather than a quote) or the user has opted out of it entirely.
    const skipReview = loadString(LS_SKIP_REVIEW) === "1";
    const needsReview = lines.length > REVIEW_MIN_ENTRIES || lines.some(l => l.length > REVIEW_LONG_LINE_CHARS);
    if (skipReview || !needsReview) {
      processEntries(rawInput, false, formattingEnabled, lines);
      return;
    }
    setPendingReview(lines);
  };

  const handleReviewConfirm = (selectedLines, dontAskAgain) => {
    setPendingReview(null);
    if (dontAskAgain) saveString(LS_SKIP_REVIEW, "1");
    processEntries(rawInput, false, formattingEnabled, selectedLines);
  };

  const handleReviewCancel = () => {
    setPendingReview(null);
  };

  const handleCancelProcessing = () => {
    const { saved, left, toResults, addRest } = cancelProcessing();
    // Back on the landing page the text is still in the box, so nothing is lost
    if (!toResults || left === 0) return;
    showToast(
      saved > 0
        ? `Stopped. Saved ${pluralize(saved, "quote")}, ${left} not identified yet.`
        : `Stopped before anything was identified.`,
      saved > 0 ? "Save the rest too" : "Save them anyway",
      addRest,
    );
  };

  const handleRetryFailed = async () => {
    const fixed = await retryFailed();
    if (fixed > 0) showToast(`Identified ${pluralize(fixed, "quote")}`, null, null, "success");
  };

  const handleRestoreBackup = (backup) => {
    const { added, collections: restored } = restoreBackup(backup);
    const parts = [
      added > 0 && pluralize(added, "quote"),
      restored > 0 && pluralize(restored, "collection"),
    ].filter(Boolean);
    if (parts.length === 0) showToast("You already have everything in this backup.");
    else showToast(`Restored ${parts.join(" and ")} from your backup`, null, null, "success");
  };

  // Called by ResultsPhase when user confirms clearing all quotes
  const clearParentState = () => {
    setPhase("input");
    setRawInput("");
    setImportedFileName(null);
    setInputTab("paste");
    resetProcessingState();
  };

  // Shared motion variants for phase transitions — spring entry, quick ease exit
  const phaseVariants = {
    initial: { opacity: 0, y: 20, scale: 0.99 },
    animate: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 380, damping: 30, mass: 0.8 } },
    exit: { opacity: 0, y: -8, scale: 0.99, transition: { duration: 0.15, ease: "easeIn" } },
  };

  return (
    <main>
      <Analytics />
      <TooltipLayer />
      <SpeedInsights />

      <SectionErrorBoundary fallback={null}>
      <Suspense fallback={null}>
        {/* Shown on first arrival at results, not on the landing page — it explains
            confidence levels and collections, which only mean something once
            there's something on screen to point at. Not over someone else's shared
            collection either. */}
        {phase === "results" && !isSharedView && <OnboardingModal />}
      </Suspense>
      </SectionErrorBoundary>

      {/* If either dialog can't load, carry on with its default answer
          (skip duplicates, take every entry) instead of dropping the paste */}
      {pendingDupes.length > 0 && (
        <SectionErrorBoundary fallback={null} onError={handleDupesContinue}>
        <Suspense fallback={<LoadingOverlay />}>
          <DupeModal
            pendingDupes={pendingDupes}
            dupeDecisions={dupeDecisions}
            setDupeDecision={setDupeDecision}
            onContinue={handleDupesContinue}
          />
        </Suspense>
        </SectionErrorBoundary>
      )}
      {pendingReview && (
        <SectionErrorBoundary fallback={null} onError={() => handleReviewConfirm(pendingReview, false)}>
        <Suspense fallback={<LoadingOverlay />}>
          <EntryReviewModal
            lines={pendingReview}
            onConfirm={handleReviewConfirm}
            onCancel={handleReviewCancel}
          />
        </Suspense>
        </SectionErrorBoundary>
      )}

      {/* reducedMotion="user" — disables motion/react transforms when the OS requests reduced motion */}
      <MotionConfig reducedMotion="user">
      <LayoutGroup>
      {/* initial={false}: no entrance animation for the first phase on page load.
          It would fade out the prerendered landing markup the moment React
          replaces it (see main.jsx); later phase changes still animate. */}
      <AnimatePresence mode="wait" initial={false}>
      {/* ── Shared link, on its way or failed ── */}
      {phase === "input" && openingShared && (
        <motion.div key="shared" variants={phaseVariants} initial="initial" animate="animate" exit="exit">
          <SharedLinkScreen sharedLink={sharedLink} />
        </motion.div>
      )}

      {/* ── Input phase ── */}
      {phase === "input" && !openingShared && (
        <motion.div key="input" variants={phaseVariants} initial="initial" animate="animate" exit="exit">
        <SectionErrorBoundary name="Input">
          <InputPhase
            rawInput={rawInput} setRawInput={setRawInput}
            inputTab={inputTab} setInputTab={setInputTab}
            isDragOver={isDragOver} setIsDragOver={setIsDragOver}
            importedFileName={importedFileName}
            formattingEnabled={formattingEnabled} setFormattingEnabled={setFormattingEnabled}
            isProcessing={isProcessing}
            initialLoading={initialLoading}
            onProcess={handleProcess}
            onFileImport={(file) => handleFileImport(file, setRawInput, setImportedFileName, handleRestoreBackup)}
            fileInputRef={fileInputRef}
          />
        </SectionErrorBoundary>
        </motion.div>
      )}

      {/* ── Processing phase ── */}
      {phase === "processing" && (
        <motion.div key="processing" variants={phaseVariants} initial="initial" animate="animate" exit="exit">
        <SectionErrorBoundary name="Processing">
          <ProcessingPhase
            progress={progress}
            identifiedFeed={identifiedFeed}
            customCats={customCats}
            processingDone={processingDone}
            onCancel={handleCancelProcessing}
            onSkipToResults={skipToResults}
            stats={stats}
          />
        </SectionErrorBoundary>
        </motion.div>
      )}

      {/* ── Results phase ── */}
      {phase === "results" && (
        <motion.div key="results" variants={phaseVariants} initial="initial" animate="animate" exit="exit">
          <SectionErrorBoundary name="Your library">
          <Suspense fallback={<ResultsSkeleton />}>
          <ResultsPhase
            apiError={apiError}
            failedEntries={failedEntries}
            stats={stats}
            retryFailed={handleRetryFailed}
            initialDraft={isSharedView ? "" : carriedDraft}
            isRetrying={isRetrying}
            dismissApiError={dismissApiError}
            dismissStats={dismissStats}
            processEntries={processEntries}
            autoGroup={autoGroup}
            deletingId={deletingId}
            copiedId={copiedId}
            reidentifyingIds={reidentifyingIds}
            handleDelete={handleDelete}
            copyQuote={copyQuote}
            reIdentify={reIdentify}
            batchReIdentify={batchReIdentify}
            handleFileImport={handleFileImport}
            dark={dark}
            toggleTheme={toggleTheme}
            themeMode={themeMode}
            onRestoreBackup={handleRestoreBackup}
            onClearReset={clearParentState}
          />
          </Suspense>
          </SectionErrorBoundary>
        </motion.div>
      )}
      </AnimatePresence>
      </LayoutGroup>
      </MotionConfig>
    </main>
  );
}
