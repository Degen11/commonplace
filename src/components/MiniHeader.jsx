import { ChevronDown, Ellipsis, Search } from "lucide-react";
import Logo from "./Logo";
import Wordmark from "./Wordmark";
import SyncPill from "./SyncPill";
import { styles, syncPillStyles } from "./styles";
import { headerStyles } from "./headerBarStyles";
import { Z } from "../data/constants";
import { ThemeToggleButton, ViewToggle, HeaderOverflowMenu, HeaderOverflowItems } from "./HeaderControls";

const pillStyles = syncPillStyles.mini;

export default function MiniHeader({
  view, setView, compact, setCompact,
  showStats, setShowStats,
  showAddMore, setShowAddMore,
  addMoreRef,
  exportDropdownContent,
  preserveScroll,
  syncStatus,
  lastSynced,
  onManualSync,
  onOpenSync,
  dark,
  toggleTheme,
  themeMode,
  showConfidence,
  setShowConfidence,
  setConfirmClear,
  onShowShortcuts,
  isMobile,
  collectionTitle,
  onOpenCollections,
  onSearch,
}) {
  return (
    <div className="mini-header-glass" style={{
      position: "fixed", top: 0, left: 0, right: 0, zIndex: Z.MINI_HEADER,
      display: "flex", alignItems: "center", justifyContent: "center",
      background: "var(--cp-mini-bg)", borderBottom: "1px solid var(--cp-border)",
      backdropFilter: "blur(16px) saturate(180%)", WebkitBackdropFilter: "blur(16px) saturate(180%)",
      boxShadow: "0 1px 12px rgba(0,0,0,0.06), 0 0 0 0.5px rgba(0,0,0,0.04)",
      transition: "box-shadow 0.3s ease",
      animation: "miniHeaderIn .4s cubic-bezier(0.16, 1, 0.3, 1)",
    }}>
      <div style={{ maxWidth: 1120, width: "100%", padding: isMobile ? "4px max(4px,env(safe-area-inset-right)) 4px max(16px,env(safe-area-inset-left))" : "10px 32px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        {/* Phones: the page title moves up here once it scrolls away, still switching collection */}
        {isMobile ? (
          <button className="hdr-btn hdr-ghost" style={{ ...headerStyles.collectionSwitch, ...headerStyles.miniTitle }} onClick={onOpenCollections} aria-label={`${collectionTitle}, switch collection`}>
            <span style={headerStyles.miniTitleText}>{collectionTitle}</span>
            <ChevronDown size={16} strokeWidth={2} aria-hidden="true" style={{ color: "var(--cp-text-muted)", flexShrink: 0 }} />
          </button>
        ) : (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Logo size={16} />
            <Wordmark height={14} color="var(--cp-text)" />
          </span>
        )}
        <div style={{ display: "flex", gap: isMobile ? 0 : 6, alignItems: "center", flexShrink: 0 }}>
          {(!isMobile || syncStatus === "error") && <SyncPill syncStatus={syncStatus} lastSynced={lastSynced} onManualSync={onManualSync} onOpenSync={onOpenSync} pillStyles={pillStyles} />}
          {!isMobile && (
            <ThemeToggleButton dark={dark} themeMode={themeMode} toggleTheme={toggleTheme} withTip={false} iconSize={14} style={{ fontSize: 11, padding: "4px 8px" }} />
          )}
          {!isMobile && (
            <ViewToggle view={view} compact={compact} setView={setView} setCompact={setCompact} iconSize={14} withTips={false} onSwitch={preserveScroll} />
          )}
          {isMobile && (
            <button className="hdr-btn hdr-ghost" aria-label="Search" style={styles.hdrIconBtn} onClick={onSearch}><Search size={18} strokeWidth={2} /></button>
          )}
          {exportDropdownContent}
          {/* On mobile, Add is the floating button ResultsPhase renders */}
          {!isMobile && (
            <button className="hdr-btn hdr-primary" style={{ ...styles.addMoreBtn, fontSize: 11, padding: "4px 10px", display: "inline-flex", alignItems: "center", gap: 3 }} onClick={() => { preserveScroll(); setShowAddMore(!showAddMore); setTimeout(() => addMoreRef.current?.focus(), 100); }}>+ Add</button>
          )}
          {/* Overflow menu */}
          <HeaderOverflowMenu
            triggerClassName={isMobile ? "hdr-ghost" : undefined}
            triggerStyle={isMobile ? styles.hdrIconBtn : { ...styles.statsBtn, fontSize: 11, padding: "4px 8px" }}
            trigger={<Ellipsis size={isMobile ? 19 : 14} strokeWidth={isMobile ? 1.75 : 1.5} />}
          >
            <HeaderOverflowItems
              isMobile={isMobile}
              dark={dark} themeMode={themeMode} toggleTheme={toggleTheme} themeInline
              view={view} compact={compact} setView={setView} setCompact={setCompact} onLayoutChange={preserveScroll}
              showStats={showStats} onToggleStats={() => { preserveScroll(); setShowStats(s => !s); }}
              showConfidence={showConfidence} setShowConfidence={setShowConfidence}
              onShowShortcuts={isMobile ? undefined : onShowShortcuts}
              setConfirmClear={setConfirmClear}
            />
          </HeaderOverflowMenu>
        </div>
      </div>
    </div>
  );
}
