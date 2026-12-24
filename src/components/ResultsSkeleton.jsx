import { motion } from "motion/react";
import Logo from "./Logo";
import Wordmark from "./Wordmark";
import { MOBILE_BREAKPOINT_PX } from "../config";
import { styles } from "./styles";
import { headerStyles } from "./headerBarStyles";
import { skeletonStyles as S } from "./resultsSkeletonStyles";

const ROWS = 7;

// The bar across the top, as HeaderBar draws it, for screens shown in place of the results
export function PlainTopBar() {
  return (
    <div className="top-bar" style={{ ...headerStyles.headerTop, ...(window.innerWidth < MOBILE_BREAKPOINT_PX ? S.topBarPhone : S.topBar) }}>
      <motion.span layoutId="app-logo" style={S.logo} transition={{ type: "spring", stiffness: 350, damping: 30, mass: 0.8 }}>
        <Logo size={22} color="var(--cp-text)" />
        <Wordmark height={20} color="var(--cp-text)" />
      </motion.span>
    </div>
  );
}

// Stands in for the results screen while its code or quotes are on the way.
// Same bar, title and row positions, so nothing jumps when the real one lands.
// Everything under the bar fades in late, so a fast load never flashes it.
export default function ResultsSkeleton({ title, label = "Loading your quotes…" }) {
  return (
    <div className="cp-wrap" style={styles.wrap} role="status" aria-label={title || label}>
      <PlainTopBar />
      <div style={S.body}>
        <div style={headerStyles.collectionHead}>
          {title
            ? <h1 style={headerStyles.collectionTitle}>{title}</h1>
            : <div className="skeleton-bar" style={S.title} />}
        </div>
        <div className="skeleton-bar" style={S.toolbar} />
        {Array.from({ length: ROWS }, (_, i) => (
          <div key={i} className="skeleton-row" style={{ padding: "18px 0", opacity: 1 - i * 0.12 }}>
            <div style={S.quote}>
              <div className="skeleton-bar" style={{ height: 12, width: `${70 + (i % 3) * 10}%` }} />
              <div className="skeleton-bar" style={{ height: 10, width: `${40 + (i % 2) * 20}%` }} />
            </div>
            <div className="skeleton-bar" style={S.source} />
            <div className="skeleton-bar" style={S.category} />
          </div>
        ))}
      </div>
    </div>
  );
}
