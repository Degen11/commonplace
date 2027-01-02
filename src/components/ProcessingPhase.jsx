import { useState, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { styles, FONT_SANS, CLR_AMBER, CLR_EMERALD, CLR_VIOLET } from "./styles";
import CatDot from "./CatDot";
import { processingStyles } from "./processingPhaseStyles";
import { getCatColor } from "../data/constants";
import { ArrowRight, Bot, CircleCheckBig, Database, Globe, TriangleAlert } from "lucide-react";
import Logo from "./Logo";
import Wordmark from "./Wordmark";
import { pluralize } from "../utils/helpers";
import AnimatedNumber from "./AnimatedNumber";
import { ANIM_FAST_MS, PROCESSING_SLOW_MS } from "../config";

const RING_SIZE = 88;
const FEED_VISIBLE = 6;
const FEED_STAGGER_S = 0.035;
const FEED_SPRING = { type: "spring", stiffness: 400, damping: 28, mass: 0.8 };
const RING_STROKE = 5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function ProgressRing({ pct }) {
  const offset = RING_CIRCUMFERENCE - (pct / 100) * RING_CIRCUMFERENCE;
  return (
    <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Identification progress" style={{ position: "relative", width: RING_SIZE, height: RING_SIZE, marginBottom: 20 }}>
      <svg width={RING_SIZE} height={RING_SIZE} style={{ transform: "rotate(-90deg)" }}>
        <circle
          cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RING_RADIUS}
          fill="none" stroke="var(--cp-border)" strokeWidth={RING_STROKE}
        />
        <circle
          cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RING_RADIUS}
          fill="none"
          strokeWidth={RING_STROKE}
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ stroke: "var(--cp-accent)", transition: "stroke-dashoffset 0.4s cubic-bezier(0.16, 1, 0.3, 1)" }}
        />
      </svg>
      <span style={{
        position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 18, fontWeight: 700, fontFamily: FONT_SANS, color: "var(--cp-text)",
        letterSpacing: "-0.02em",
      }}>
        {pct}%
      </span>
    </div>
  );
}

const statChipStyle = {
  display: "inline-flex", alignItems: "center", gap: 6,
  padding: "5px 12px", borderRadius: 6,
  background: "var(--cp-bg-panel)", border: "1px solid var(--cp-border-light)",
  fontSize: 12, color: "var(--cp-text-secondary)", fontWeight: 500,
  fontFamily: FONT_SANS,
};

// Format an elapsed duration: "12s" under a minute, "1:05" at/above.
export function formatElapsed(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

// Format an estimated remaining duration: "~8s left" or "~2m left".
export function formatEta(totalSeconds) {
  const s = Math.max(1, Math.round(totalSeconds));
  if (s < 60) return `~${s}s left`;
  return `~${Math.ceil(s / 60)}m left`;
}

// Estimate remaining seconds from a baseline sample captured at the start of the
// (slow) AI phase, so the instant local-DB match jump never skews the rate.
// Returns null until there's enough signal to be trustworthy better to show
// nothing than a misleading number.
export function estimateRemaining({ now, sample, done, total }) {
  if (!sample || done <= sample.done || done >= total) return null;
  const elapsed = (now - sample.t) / 1000;
  if (elapsed < 2) return null; // need a couple seconds of data first
  const rate = (done - sample.done) / elapsed; // items per second
  if (!(rate > 0)) return null;
  const remaining = (total - done) / rate;
  if (!Number.isFinite(remaining) || remaining < 1 || remaining > 3600) return null;
  return remaining;
}

function phaseSubtitle(progress, doneCount, total) {
  if (!progress) return "Preparing\u2026";
  const remaining = total - doneCount;
  switch (progress.phase) {
    case "local":
      return `Matching ${pluralize(total, "entry", "entries")} against known quotes\u2026`;
    case "lookup":
      return doneCount > 0
        ? `${doneCount} matched. Checking online sources for ${remaining} more\u2026`
        : `Looking up sources for ${pluralize(total, "entry", "entries")}\u2026`;
    case "api":
      // Past the per-minute limit. Said out loud, or it looks stuck.
      if (progress.waiting) return "That\u2019s a lot at once. Pausing for up to a minute, then carrying on\u2026";
      return doneCount > 0
        ? `Asking AI about the last ${remaining}\u2026`
        : `AI identifying ${pluralize(total, "entry", "entries")}\u2026`;
    default:
      return "Identifying entries\u2026";
  }
}

export default function ProcessingPhase({
  progress,
  identifiedFeed,
  customCats,
  onCancel,
  onSkipToResults,
  processingDone,
  stats,
}) {
  const doneCount = progress?.done || 0;
  const total = progress?.total || 0;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
  const isComplete = processingDone || progress?.phase === "complete";
  // Newest first. Keys are each item's index in the whole feed, so an item
  // keeps its key as newer ones push it down and only new arrivals animate in.
  const feedStart = Math.max(0, identifiedFeed.length - FEED_VISIBLE);
  const visibleFeed = identifiedFeed.slice(feedStart)
    .map((item, k) => ({ item, key: feedStart + k }))
    .reverse();

  // ── Elapsed / ETA tracking ──
  // startTime: captured at mount (processing start). now: ticks every second
  // while running. apiSample: a { t, done } baseline taken when the slow AI
  // phase begins, used to estimate throughput without the local-match jump.
  const [startTime] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [apiSample, setApiSample] = useState(null);

  useEffect(() => {
    if (isComplete) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isComplete]);

  // Capture the AI-phase baseline once, the moment we enter it, using the
  // ticking `now` clock (setState-during-render pattern see useInfiniteScroll.js).
  if (progress?.phase === "api" && apiSample == null) {
    setApiSample({ t: now, done: doneCount });
  }

  // When progress last moved, so a wait that's dragging on can say so
  const step = `${progress?.phase}:${doneCount}`;
  const [lastMove, setLastMove] = useState({ step, t: startTime });
  if (lastMove.step !== step) setLastMove({ step, t: now });
  const isSlow = !isComplete && now - lastMove.t > PROCESSING_SLOW_MS;
  const failedCount = stats?.failed || 0;

  const elapsedSec = Math.floor((now - startTime) / 1000);
  const etaSec = !isComplete && progress?.phase === "api"
    ? estimateRemaining({ now, sample: apiSample, done: doneCount, total })
    : null;
  const showTimeRow = !isComplete && progress && elapsedSec >= 1;

  return (
    <div style={styles.wrap}>
      <nav className="top-bar" style={processingStyles.nav}>
        <motion.span layoutId="app-logo" style={{ ...processingStyles.navLogo, display: "flex", alignItems: "center", gap: 8 }} transition={{ type: "spring", stiffness: 350, damping: 30, mass: 0.8 }}><Logo size={22} /><Wordmark height={18} color="var(--cp-text)" /></motion.span>
        <div style={processingStyles.navRight}>
          <span style={{ color: "var(--cp-text-muted)", fontSize: 12, fontWeight: 500 }}>Step 2 of 2</span>
        </div>
      </nav>
      <div style={processingStyles.procWrap}>
        {isComplete ? (
          <>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              {failedCount > 0
                ? <TriangleAlert size={56} color={CLR_AMBER} strokeWidth={1.5} style={{ marginBottom: 16, animation: "completePop .4s ease both" }} />
                : <CircleCheckBig size={56} color={CLR_EMERALD} strokeWidth={1.5} style={{ marginBottom: 16, animation: "completePop .4s ease both" }} />}
              <h2 style={{ ...processingStyles.procTitle, color: failedCount > 0 ? "var(--cp-text)" : CLR_EMERALD, fontSize: 28, animation: "fadeUp .25s .15s ease both" }}>
                {failedCount > 0 ? "Saved, with some gaps" : "All done!"}
              </h2>
              <p style={{ ...processingStyles.procSub, animation: "fadeUp .25s .25s ease both" }}>
                {failedCount > 0
                  ? `We couldn\u2019t identify ${failedCount === total ? (total === 1 ? "it" : "any of them") : `${failedCount} of ${total}`} just now. You can retry from your library.`
                  : `${pluralize(total, "entry", "entries")} organized and ready to explore`}
              </p>
            </div>
            {stats && (
              <div style={{
                display: "flex", gap: 12, marginTop: 12, justifyContent: "center",
                flexWrap: "wrap", animation: "fadeUp .35s .35s ease both",
              }}>
                {stats.local > 0 && (
                  <div style={statChipStyle}>
                    <Database size={13} strokeWidth={1.5} color={CLR_EMERALD} />
                    {pluralize(stats.local, "match", "matches")} from local DB
                  </div>
                )}
                {stats.lookup > 0 && (
                  <div style={statChipStyle}>
                    <Globe size={13} strokeWidth={1.5} style={{ color: "var(--cp-info)" }} />
                    {stats.lookup} found online
                  </div>
                )}
                {stats.api > 0 && (
                  <div style={statChipStyle}>
                    <Bot size={13} strokeWidth={1.5} color={CLR_VIOLET} />
                    {stats.api} identified by AI
                  </div>
                )}
                {stats.failed > 0 && (
                  <div style={{ ...statChipStyle, color: CLR_AMBER, borderColor: "rgba(217,119,6,0.3)" }}>
                    <TriangleAlert size={13} strokeWidth={1.5} color={CLR_AMBER} />
                    {stats.failed} not identified
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            {total > 0 && (
              <motion.div layoutId="phase-action" transition={{ type: "spring", stiffness: 300, damping: 28, mass: 0.9 }}>
                <ProgressRing pct={pct} />
              </motion.div>
            )}
            <h2 style={processingStyles.procTitle}>Organizing your collection…</h2>
            <p style={processingStyles.procSub} role="status">
              {isSlow ? "Still working. This is taking longer than usual\u2026" : phaseSubtitle(progress, doneCount, total)}
            </p>
          </>
        )}
        {progress && (
          <div style={processingStyles.procCard}>
            <div style={processingStyles.procTop}>
              <span style={{ fontWeight: 500 }}><AnimatedNumber value={doneCount} /> of {total} done</span>
              {showTimeRow && (
                <span style={{ fontSize: 12, color: "var(--cp-text-muted)", fontVariantNumeric: "tabular-nums" }}>
                  {formatElapsed(elapsedSec)} elapsed{etaSec != null && ` · ${formatEta(etaSec)}`}
                </span>
              )}
            </div>
          </div>
        )}
        {isComplete && onSkipToResults ? (
          <div style={{ marginTop: 20, width: "100%", maxWidth: 480, textAlign: "center", animation: "fadeUp .35s .45s ease both" }}>
            <button
              style={{ ...styles.processBtn, display: "inline-flex", alignItems: "center", gap: 6 }}
              onClick={onSkipToResults}
            >
              View results <ArrowRight size={14} strokeWidth={2} />
            </button>
          </div>
        ) : !isComplete && (
          <div style={{ marginTop: 12 }}>
            <button
              className="hov-subtle"
              style={{ ...processingStyles.hdrBtn, border: "1px solid transparent", background: "none", color: "var(--cp-text-muted)", padding: "8px 14px", fontSize: 13 }}
              onClick={onCancel}
            >
              {doneCount > 0
                ? `Stop and keep ${doneCount}`
                : "Cancel"}
            </button>
          </div>
        )}
        {identifiedFeed.length > 0 && !isComplete && (
          <div style={processingStyles.feedWrap}>
            <AnimatePresence mode="popLayout">
              {visibleFeed.map(({ item, key }, i) => {
                const col = getCatColor(item.category, customCats);
                // A batch lands several items at once: cascade them top-down
                const delay = i * FEED_STAGGER_S;
                return (
                  <motion.div
                    key={key}
                    layout
                    style={processingStyles.feedItem}
                    initial={{ opacity: 0, y: -14, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96, transition: { duration: ANIM_FAST_MS / 1000 } }}
                    transition={{ default: { ...FEED_SPRING, delay }, layout: FEED_SPRING }}
                  >
                    <motion.span
                      style={{ ...processingStyles.feedItemTag, justifySelf: "start", background: col.bg }}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ ...FEED_SPRING, delay: delay + 0.06 }}
                    >
                      <CatDot color={col.text} style={{ marginRight: 5, verticalAlign: 1 }} />{item.category}
                    </motion.span>
                    <span style={processingStyles.feedItemText}>{item.text}</span>
                    <motion.span
                      style={processingStyles.feedItemSrc}
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: ANIM_FAST_MS / 1000, delay: delay + 0.12, ease: [0.16, 1, 0.3, 1] }}
                    >
                      {item.source}
                    </motion.span>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
