import { pluralize, pluralWord } from "../utils/helpers";
import { btnSm, styles, CLR_ORANGE } from "./styles";
import { getCatColor, CONF_COLORS } from "../data/constants";
import { useEffect } from "react";
import AnimatedNumber from "./AnimatedNumber";

import {
  FileText,
  BookOpen,
  Hash,
  Star,
  Tag,
  ChartColumn,
  X
} from "lucide-react";

export default function StatsPanel({ quotes, computedStats, cc, customCats, onClose, onStartReview }) {
  // Esc to close
  useEffect(() => {
    const h = e => { if (e.key === "Escape") { document.activeElement?.blur(); onClose(); } };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [onClose]);

  const stats = (() => {
    if (!quotes.length) return null;
    const favCount = quotes.filter(q => q.favorite).length;
    const confCounts = { high: 0, medium: 0, low: 0 };
    quotes.forEach(q => {
      if (confCounts[q.confidence] !== undefined) confCounts[q.confidence]++;
    });
    const needsAttention = quotes.filter(q => q.confidence === "low" || q.category === "Unknown").length;
    return { favCount, confCounts, needsAttention };
  })();

  if (!computedStats || !stats || quotes.length < 10) {
    return <EmptyState count={quotes.length} onClose={onClose} />;
  }

  const confLabels = { high: "Confident", medium: "Unverified", low: "Needs review" };

  const kpis = [
    { value: quotes.length, label: pluralWord(quotes.length, "quote"), icon: FileText, color: "var(--cp-text-secondary)", iconColor: "var(--cp-text-muted)" },
    { value: computedStats.sourceCount, label: pluralWord(computedStats.sourceCount, "source"), icon: BookOpen, color: "var(--cp-text-secondary)", iconColor: "var(--cp-text-muted)" },
    { value: computedStats.avgWords, label: "avg words", icon: Hash, color: "var(--cp-text-secondary)", iconColor: "var(--cp-text-muted)" },
    { value: stats.favCount, label: "favorites", icon: Star, color: "var(--cp-text-secondary)", iconColor: "var(--cp-star)" },
  ];

  const catEntries = Object.entries(cc).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const restCats = Object.keys(cc).length - catEntries.length;
  const restCount = quotes.length - catEntries.reduce((n, [, c]) => n + c, 0);
  const { topSrcs } = computedStats;

  return (
    <div className="stats-panel" style={styles.statsPanel}>
      <PanelHeader onClose={onClose} />

      {/* KPI row — compact */}
      <div className="kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 16 }}>
        {kpis.map(k => {
          const Icon = k.icon;
          return (
            <div key={k.label} style={{
              background: "var(--cp-bg-card)", border: "1px solid var(--cp-border)", borderRadius: 6,
              padding: "12px", cursor: "default",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                <Icon size={14} color={k.iconColor} style={{ opacity: 0.8 }} />
                <span style={{ fontSize: 11, color: "var(--cp-text-muted)", textTransform: "uppercase", letterSpacing: 0.4, fontWeight: 500 }}>{k.label}</span>
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, color: k.color, letterSpacing: -0.5, lineHeight: 1 }}><AnimatedNumber value={k.value} duration={400} /></div>
            </div>
          );
        })}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "clamp(12px, 4vw, 32px)" }}>
        {/* Category distribution */}
        <div>
          <SectionTitle icon={Tag} title="By category" />
          {catEntries.map(([cat, count]) => {
            const pct = (count / quotes.length) * 100;
            const col = getCatColor(cat, customCats);
            return <CompactBar key={cat} label={cat} count={count} pct={pct} color={col.text} />;
          })}
          {restCats > 0 && <div style={{ fontSize: 12, color: "var(--cp-text-muted)" }}>{pluralize(restCats, "more category", "more categories")}, {pluralize(restCount, "quote")}</div>}
        </div>

        {/* Top sources */}
        <div>
          <SectionTitle icon={BookOpen} title="Top sources" />
          {topSrcs.map(([src, count]) => (
            <CompactBar key={src} label={src} count={count} pct={(count / quotes.length) * 100} color="var(--cp-accent)" />
          ))}
        </div>
      </div>

      {/* Confidence breakdown — inline */}
      <div style={{ marginTop: 14, padding: "12px 14px", background: "var(--cp-bg-card)", border: "1px solid var(--cp-border)", borderRadius: 6 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.3, color: "var(--cp-text-secondary)" }}>
            <ChartColumn size={13} color="var(--cp-text-muted)" /> Confidence
          </span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", fontSize: 12, color: "var(--cp-text-muted)" }}>
            {["high", "medium", "low"].map(level => (
              <span key={level} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: CONF_COLORS[level], flexShrink: 0 }} />
                {confLabels[level]} <strong style={{ fontWeight: 500, color: "var(--cp-text-secondary)" }}>{stats.confCounts[level]}</strong>
              </span>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", borderRadius: 6, overflow: "hidden", height: 8, background: "var(--cp-bg-tab)" }}>
          {["high", "medium", "low"].map(level => {
            const pct = (stats.confCounts[level] / quotes.length) * 100;
            return pct > 0 ? (
              <div key={level} style={{ width: `${pct}%`, background: CONF_COLORS[level], transition: "width 0.4s cubic-bezier(0.4, 0, 0.2, 1)" }} />
            ) : null;
          })}
        </div>
      </div>

      {stats.needsAttention > 0 && <AttentionBanner count={stats.needsAttention} onStartReview={onStartReview} />}
    </div>
  );
}

const EmptyState = ({ count, onClose }) => {
  useEffect(() => {
    const h = e => { if (e.key === "Escape") { document.activeElement?.blur(); onClose(); } };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <div className="stats-panel" style={styles.statsPanel}>
      <PanelHeader onClose={onClose} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "32px 24px", color: "var(--cp-text-muted)" }}>
        <ChartColumn size={40} color="var(--cp-text-faint)" style={{ marginBottom: 12, strokeWidth: 1.5 }} />
        <div style={{ fontWeight: 500, fontSize: 14, color: "var(--cp-text-muted)", marginBottom: 10, textAlign: "center" }}>
          Add at least 10 entries to unlock insights
        </div>
        <div style={{ background: "var(--cp-bg-tab)", padding: "5px 14px", borderRadius: 4, fontSize: 13, color: "var(--cp-text-muted)", display: "inline-flex", alignItems: "center" }}>
          <FileText size={14} style={{ marginRight: 6, opacity: 0.6 }} />
          {count} {count === 1 ? 'entry' : 'entries'} so far
        </div>
      </div>
    </div>
  );
};

const PanelHeader = ({ onClose }) => (
  <div style={{
    display: "flex", justifyContent: "space-between", alignItems: "center",
    borderBottom: "1px solid var(--cp-border)", paddingBottom: 12, marginBottom: 14,
  }}>
    <span style={{ fontSize: 16, fontWeight: 700, color: "var(--cp-text)" }}>
      Collection breakdown
    </span>
    <button
      style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        width: 28, height: 28, borderRadius: 6, border: "none",
        background: "transparent", color: "var(--cp-text-muted)", cursor: "pointer",
        transition: "all 0.2s ease",
      }}
      className="ui-tip hov-tab"
      data-tip="Close (Esc)"
      onClick={onClose}
      aria-label="Close panel"
    >
      <X size={16} />
    </button>
  </div>
);

const SectionTitle = ({ icon: Icon, title }) => (
  <div style={{
    display: "flex", alignItems: "center", gap: 5,
    marginBottom: 10, fontSize: 11, fontWeight: 600,
    color: "var(--cp-text-secondary)", textTransform: "uppercase", letterSpacing: 0.3,
  }}>
    {Icon && <Icon size={13} color="var(--cp-text-muted)" style={{ strokeWidth: 2 }} />}
    <span>{title}</span>
  </div>
);

const CompactBar = ({ label, count, pct, color }) => (
  <div style={{ marginBottom: 10 }}>
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 3 }}>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--cp-text-secondary)" }}>{label}</span>
      <span style={{ color: "var(--cp-text-secondary)", fontWeight: 500, flexShrink: 0, marginLeft: 8 }}>
        {count} <span style={{ display: "inline-block", width: 32, textAlign: "right", color: "var(--cp-text-muted)", fontWeight: 400 }}>{Math.round(pct)}%</span>
      </span>
    </div>
    <div style={{ height: 4, background: "var(--cp-bg-tab)", borderRadius: 2, overflow: "hidden" }}>
      <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 2, transition: "width 0.3s cubic-bezier(0.4, 0, 0.2, 1)" }} />
    </div>
  </div>
);

const AttentionBanner = ({ count, onStartReview }) => (
  <div style={{
    marginTop: 12, padding: "8px 8px 8px 14px", background: "var(--cp-bg-card)",
    border: "1px solid var(--cp-border)", borderRadius: 6, fontSize: 13,
    color: "var(--cp-text-secondary)", display: "flex", alignItems: "center", gap: 8,
  }}>
    <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: CLR_ORANGE, flexShrink: 0 }} />
    <span>
      <strong style={{ fontWeight: 600 }}>{count}</strong>{" "}
      {pluralWord(count, "quote needs", "quotes need")} review
    </span>
    <button onClick={onStartReview} style={{ ...btnSm, marginLeft: "auto", whiteSpace: "nowrap", flexShrink: 0 }}>Start review</button>
  </div>
);
