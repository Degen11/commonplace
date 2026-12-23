import { Fragment } from "react";
import { AnimatePresence, motion } from "motion/react";
import { styles } from "./styles";
import { notifStyles } from "./notificationBarsStyles";
import { TriangleAlert, Zap, Bot, Globe, CircleX, RefreshCw, Eye, X } from "lucide-react";
import { pluralize, pluralWord } from "../utils/helpers";

// Shared animation variants for notification bars (slide down in, slide up out)
const barVariants = {
  initial: { opacity: 0, height: 0, marginTop: 0, marginBottom: 0 },
  animate: { opacity: 1, height: "auto", marginTop: 12, marginBottom: 0, transition: { duration: 0.25, ease: "easeOut" } },
  exit: { opacity: 0, height: 0, marginTop: 0, marginBottom: 0, transition: { duration: 0.15, ease: "easeIn" } },
};

/**
 * All notification/status bars in the results phase:
 * - Shared view banner
 * - API error bar
 * - Processing stats bar
 *
 * The attention/review notice lives in AttentionNotice below, rendered under
 * the header title rather than above it.
 */
export default function NotificationBars({
  // Shared view
  isSharedView, setIsSharedView, quotesLength,
  // API error
  apiError, failedEntries, retryFailed, dismissApiError,
  // Stats
  stats, dismissStats,
}) {
  return (
    <AnimatePresence initial={false}>
      {isSharedView && (
        <motion.div key="shared" className="notif-bar-wrapper" variants={barVariants} initial="initial" animate="animate" exit="exit" style={{ overflow: "hidden" }}>
          <div style={{ ...notifStyles.shareBanner, margin: 0 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Eye size={15} strokeWidth={1.5} /> You're viewing a shared collection ({pluralize(quotesLength, "quote")})</span>
            <button style={notifStyles.shareBannerBtn} onClick={() => { setIsSharedView(false); try { window.history.replaceState(null, "", "/"); } catch {} }}>Make it yours</button>
          </div>
        </motion.div>
      )}

      {apiError && (
        <motion.div key="error" className="notif-bar-wrapper" variants={barVariants} initial="initial" animate="animate" exit="exit" style={{ overflow: "hidden" }}>
          <div style={{ ...notifStyles.errorBar, margin: 0 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "var(--cp-text-secondary)" }}><TriangleAlert size={15} strokeWidth={2} style={{ color: "var(--cp-danger)", flexShrink: 0 }} /> {apiError}</span>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto" }}>
              {failedEntries.length > 0 && <button style={notifStyles.retryBtn} onClick={retryFailed}>Retry {pluralize(failedEntries.length, "entry", "entries")}</button>}
              <button className="bar-dismiss" style={notifStyles.barDismiss} aria-label="Dismiss error" onClick={dismissApiError}><X size={14} strokeWidth={2} /></button>
            </div>
          </div>
        </motion.div>
      )}

      {stats && (
        <motion.div key="stats" className="notif-bar-wrapper" variants={barVariants} initial="initial" animate="animate" exit="exit" style={{ overflow: "hidden" }}>
          <div style={{ ...notifStyles.statsBar, ...(stats.failed > 0 ? { background: "var(--cp-bg-card)", border: "1px solid var(--cp-border)" } : {}), margin: 0 }}>
            {[
              { key: "local", count: stats.local, icon: <Zap size={13} strokeWidth={2} />, text: "matched locally" },
              { key: "lookup", count: stats.lookup, icon: <Globe size={13} strokeWidth={2} />, text: "found online" },
              { key: "api", count: stats.api, icon: <Bot size={13} strokeWidth={2} />, text: "identified by AI" },
              { key: "failed", count: stats.failed, icon: <CircleX size={13} strokeWidth={2} />, text: "not identified", color: "var(--cp-danger)" },
              { key: "dupes", count: stats.dupes, icon: <RefreshCw size={13} strokeWidth={2} />, text: `${pluralWord(stats.dupes, "duplicate")} skipped` },
            ].filter(item => item.count > 0).map((item, i) => (
              <Fragment key={item.key}>
                {i > 0 && <span style={notifStyles.statDot} />}
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: item.color }}>
                  {item.icon} <span><strong style={notifStyles.statNum}>{item.count}</strong> {item.text}</span>
                </span>
              </Fragment>
            ))}
            <button className="bar-dismiss" style={{ ...notifStyles.barDismiss, marginLeft: "auto" }} aria-label="Dismiss processing summary" onClick={dismissStats}><X size={14} strokeWidth={2} /></button>
          </div>
        </motion.div>
      )}

    </AnimatePresence>
  );
}

// Quiet one-line notice for quotes missing a source or category, and the
// in-progress review state. Deliberately low-key: a dot, a sentence and a
// text button, not a colored banner.
const noticeVariants = {
  initial: { opacity: 0, height: 0, marginTop: 0 },
  animate: { opacity: 1, height: "auto", marginTop: 10, transition: { duration: 0.25, ease: "easeOut" } },
  exit: { opacity: 0, height: 0, marginTop: 0, transition: { duration: 0.15, ease: "easeIn" } },
};

export function AttentionNotice({
  unknownCount, reviewQueue, setReviewQueue, setEditingId,
  sortBy, dismissedAtCount, setDismissedAtCount,
  handleStartReview,
}) {
  // Whether to show the "needs attention" notice (not in review mode)
  const showAttention = unknownCount > 0 && reviewQueue.length === 0
    && sortBy !== "confidence"
    && (dismissedAtCount === null || unknownCount > dismissedAtCount);

  const showReview = unknownCount > 0 && reviewQueue.length > 0;

  return (
    <AnimatePresence initial={false}>
      {showReview && (
        <motion.div key="review" className="notif-bar-wrapper" variants={noticeVariants} initial="initial" animate="animate" exit="exit" style={{ overflow: "hidden" }}>
          <div style={notifStyles.attentionBar}>
            <span style={notifStyles.attentionDot} />
            <span>{pluralize(reviewQueue.length, "quote")} left to review.</span>
            <button style={notifStyles.attentionLink} onClick={() => { setReviewQueue([]); setEditingId(null); }}>Exit review</button>
          </div>
        </motion.div>
      )}

      {showAttention && (
        <motion.div key="attention" className="notif-bar-wrapper" variants={noticeVariants} initial="initial" animate="animate" exit="exit" style={{ overflow: "hidden" }}>
          <div style={notifStyles.attentionBar}>
            <span style={notifStyles.attentionDot} />
            <span>{pluralize(unknownCount, "quote")} {unknownCount === 1 ? "is" : "are"} missing a source or category.</span>
            <button className="ui-tip" data-tip="Step through quotes that need attention" style={notifStyles.attentionLink} onClick={handleStartReview}>Review</button>
            <button className="ui-tip attention-dismiss" data-tip="Dismiss" aria-label="Dismiss review reminder" style={notifStyles.attentionDismiss} onClick={() => setDismissedAtCount(unknownCount)}><X size={12} strokeWidth={2} /></button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
