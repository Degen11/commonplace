import CatDot from "./CatDot";
import { useState, memo } from "react";
import { useSortable } from "@dnd-kit/sortable";
import useLongPress from "../hooks/useLongPress";
import useSwipe from "../hooks/useSwipe";
import { mergeHandlers } from "../utils/helpers";
import EditForm from "./EditForm";
import MobileSheet from "./MobileSheet";
import { InlineSourceInput, InlineCategorySelect } from "./InlineEditors";
import { FavBtn, OverflowMenu } from "./QuoteActions";
import { displayText } from "../utils/export";
import { splitSource, isUnknownSource } from "../utils/quotes";
import { QUOTE_TRUNCATE_CHARS } from "../config";
import clsx from "clsx";
import { styles, cardStyles } from "./styles";
import { Pencil, ChevronDown, Trash2, Heart, Check, Plus } from "lucide-react";
import HighlightText from "./HighlightText";
import ConfidenceTag from "./ConfidenceTag";

// React.memo stays on purpose, for the same reason as TableRow: the mobile
// card list is virtualized and re-renders as you scroll, and the compiler
// can't memoize items inside a .map(). The drop-target highlight comes from
// this card's own useSortable() (isOver), so no per-frame drag state is
// passed down from ResultsPhase.
const CardItem = memo(function CardItem({
  q, col, isSel, isEd, needsAtt, showConfidence, sortBy, isMobile,
  isInlineEditing, inlineEditField,
  isSavedPulse, savedPulseField,
  allCats, customCats, actionProps,
  toggleSel, startEditing, startInlineEdit,
  saveEdit, saveInlineField, setInlineEdit, setEditingId,
  isDeleting,
  searchTerm,
  isNewQuote,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    isDragging,
    isOver,
    active,
  } = useSortable({ id: q.id, transition: null });
  // Drop-target highlight: this card is under the pointer while another is dragged
  const isOverTarget = isOver && !!active && active.id !== q.id;

  const longPress = useLongPress(
    () => toggleSel(q.id),
    400
  );

  const swipeEnabled = isMobile && !isEd && !isInlineEditing;
  const { offsetX, swipeHandlers } = useSwipe({
    onSwipeLeft: () => actionProps.onDelete(q.id),
    onSwipeRight: () => actionProps.onFav(q.id),
    enabled: swipeEnabled,
  });

  const [menuOpen, setMenuOpen] = useState(false);

  const unknown = isUnknownSource(q.source);
  const { primary, secondary } = splitSource(q.source);
  const startSourceEdit = e => { e.stopPropagation(); if (!isEd) startInlineEdit(q.id, "source"); };
  const [expanded, setExpanded] = useState(false);

  // Swipe visual hints
  const isSwipingLeft = offsetX < -20;
  const isSwipingRight = offsetX > 20;
  const swipeProgress = Math.min(Math.abs(offsetX) / 60, 1);

  // On desktop, use dnd-kit listeners on the card; on mobile, use long-press + swipe.
  // Both gestures bind the same touch events, so they have to be merged, not spread.
  // Neither runs while editing, where a long press is for placing the cursor.
  const gestureProps = isMobile ? mergeHandlers(longPress, swipeHandlers) : listeners;
  const interactionProps = isEd || isInlineEditing ? {} : gestureProps;

  // ── Pieces both layouts share ──
  const editingSource = isInlineEditing && inlineEditField === "source";
  const sourcePulse = clsx({ "save-pulse": isSavedPulse && savedPulseField === "source" });

  const sourceField = editingSource
    ? <InlineSourceInput initial={unknown ? "" : q.source} onSave={val => saveInlineField(q.id, "source", val)} onCancel={() => setInlineEdit(null)} showHint={false} />
    : unknown
      ? <button className="add-src-btn" style={styles.addSrcBtn} onClick={startSourceEdit}>
          <Plus size={11} strokeWidth={2.5} aria-hidden="true" /> Add source
        </button>
      : <span className="inline-src" style={styles.srcStack} onClick={startSourceEdit}>
          <span style={styles.srcPrimary}>
            <HighlightText text={primary} term={searchTerm} />
            {showConfidence && <ConfidenceTag confidence={q.confidence} />}
          </span>
          {!isMobile && secondary && <span style={styles.srcSecondary}><HighlightText text={secondary} term={searchTerm} /></span>}
        </span>;

  const categoryField = (
    <div style={{ position: "relative", flexShrink: 0 }}>
      <span className={clsx("inline-cat", { "save-pulse": isSavedPulse && savedPulseField === "category" })} style={{ ...styles.tag, background: col.bg, display: "inline-flex", alignItems: "center", gap: 6 }} onClick={e => { e.stopPropagation(); if (!isEd) setInlineEdit({ id: q.id, field: "category" }); }} title="Click to change category"><CatDot color={col.text} />{q.category}</span>
      {!isMobile && <ChevronDown className="edit-hint" size={10} strokeWidth={2} style={{ color: "var(--cp-text-faint)", position: "absolute", left: "calc(100% + 4px)", top: "50%", marginTop: -5 }} />}
      {isInlineEditing && inlineEditField === "category" && (() => {
        const picker = <InlineCategorySelect current={q.category} allCats={allCats} customCats={customCats} onSave={val => saveInlineField(q.id, "category", val)} onCancel={() => setInlineEdit(null)} inSheet={isMobile} />;
        // On a phone a menu hung off the card runs off the bottom of the screen
        return isMobile ? <MobileSheet isOpen onClose={() => setInlineEdit(null)}>{picker}</MobileSheet> : picker;
      })()}
    </div>
  );

  const checkbox = (
    <div
      className="check-div card-chk"
      style={{ ...styles.check, ...(isSel ? styles.checkOn : {}), width: isMobile ? 22 : 16, height: isMobile ? 22 : 16 }}
      role="checkbox"
      aria-checked={isSel}
      aria-label="Select quote"
      tabIndex={0}
      onMouseDown={(e) => { if (e.shiftKey) e.preventDefault(); }}
      onClick={(e) => { e.currentTarget.blur(); toggleSel(q.id, e.shiftKey); }}
      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggleSel(q.id, e.shiftKey); } }}
    >
      {isSel && <Check size={isMobile ? 14 : 10} strokeWidth={3} />}
    </div>
  );

  const menu = (
    <OverflowMenu
      q={q}
      actionProps={actionProps}
      isOpen={menuOpen}
      onToggle={() => setMenuOpen(prev => !prev)}
    />
  );

  return (
    <div ref={setNodeRef} style={{ position: "relative", borderRadius: 6, ...(isInlineEditing && inlineEditField === "category" ? { zIndex: 1 } : {}), ...(isDragging ? { opacity: 0.35, transform: "scale(0.97)", filter: "grayscale(0.3)", transition: "opacity .2s, transform .2s, filter .2s" } : {}) }}>
      {/* Swipe hint background — only rendered during active swipe */}
      {(isSwipingLeft || isSwipingRight) && (
        <div style={{
          position: "absolute", inset: 0, borderRadius: 6,
          background: isSwipingLeft
            ? "var(--cp-error-bg)"
            : "var(--cp-warning-bg)",
          display: "flex", alignItems: "center",
          justifyContent: isSwipingLeft ? "flex-end" : "flex-start",
          padding: "0 20px",
          color: isSwipingLeft ? "var(--cp-error-text)" : "var(--cp-warning-text)",
          fontSize: 13, fontWeight: 600, gap: 6, opacity: swipeProgress,
        }}>
          {isSwipingLeft ? <><Trash2 size={15} /> Delete</> : <><Heart size={15} /> Favorite</>}
        </div>
      )}
    <div
      className={clsx("qcard", { "new-quote-pulse": isNewQuote })}
      data-id={q.id}
      {...interactionProps}
      {...attributes}
      style={{
        ...cardStyles.card,
        ...(isMobile ? cardStyles.cardMobile : {}),
        ...(isSel ? { background: "var(--cp-bg-selected)", outline: "2px solid var(--cp-info)", outlineOffset: -2 } : {}),
        ...(needsAtt && sortBy === "confidence" ? { background: "var(--cp-bg-attention)" } : {}),
        ...(isDeleting ? { animation: "exitSlideLeft .18s ease forwards" } : {}),
        ...(offsetX !== 0 ? { transform: `translateX(${offsetX}px)`, transition: "none" } : { transition: "transform .2s ease" }),
        ...(!isMobile && !isEd && !isInlineEditing ? { touchAction: "none" } : {}),
        // Horizontal swipe-to-action needs pan-y so the browser keeps vertical
        // scroll but yields horizontal movement to @use-gesture (no scroll jitter).
        ...(swipeEnabled ? { touchAction: "pan-y" } : {}),
        ...(isOverTarget ? { boxShadow: `inset 0 2px 0 var(--cp-drag-insert)` } : {}),
        ...(isOverTarget ? { transition: "box-shadow .15s ease" } : {}),
      }}
    >
      {/* Phones edit in a sheet. The card stays as it is behind it, so the list doesn't jump. */}
      {isEd && isMobile && (
        <MobileSheet isOpen onClose={() => setEditingId(null)}>
          <EditForm q={q} allCats={allCats} onSave={(...args) => { saveEdit(...args); setEditingId(null); }} onCancel={() => setEditingId(null)} inCard={false} isMobile={true} />
        </MobileSheet>
      )}
      {isEd && !isMobile
        ? <EditForm q={q} allCats={allCats} onSave={saveEdit} onCancel={() => setEditingId(null)} inCard isMobile={false} />
        : (
          <>
            {/* The quote leads; source sits under it, then category and actions */}
            <p style={{ ...cardStyles.txt, ...(isMobile ? cardStyles.txtMobile : {}), cursor: "text" }} onClick={() => { if (!isEd) startEditing(q.id); }}>
              {(() => { const full = displayText(q); const truncatable = full.length > QUOTE_TRUNCATE_CHARS; const shown = truncatable && !expanded ? full.slice(0, QUOTE_TRUNCATE_CHARS).replace(/\s+\S*$/, "") + "\u2026" : full; return (<><HighlightText text={shown} term={searchTerm} />{truncatable && (<button className="tap-area" onClick={e => { e.stopPropagation(); setExpanded(v => !v); }} style={{ background: "none", border: "none", color: "var(--cp-text-muted)", cursor: "pointer", fontSize: 12, fontFamily: "inherit", padding: "0 4px", marginLeft: 4, opacity: 0.7 }}>{expanded ? "less" : "more"}</button>)}</>); })()}
            </p>
            {!isMobile && (
              <div className={sourcePulse} style={cardStyles.srcRow}>
                {sourceField}
                {!editingSource && !unknown && <Pencil className="edit-hint" size={10} strokeWidth={1.5} color="var(--cp-text-faint)" />}
              </div>
            )}
          </>
        )
      }
      {isMobile ? (
        /* Phones: source over category and work, actions beside both, so more cards fit */
        <div style={cardStyles.metaMobile}>
          {checkbox}
          <div style={cardStyles.metaLines}>
            <div className={sourcePulse} style={cardStyles.srcRow}>{sourceField}</div>
            <div style={cardStyles.catRow}>
              {categoryField}
              {!editingSource && secondary && <span style={cardStyles.workLine}><HighlightText text={secondary} term={searchTerm} /></span>}
            </div>
          </div>
          <div style={cardStyles.actsMobile}>
            <FavBtn q={q} onFav={actionProps.onFav} />
            {menu}
          </div>
        </div>
      ) : !isEd && (
        <div style={cardStyles.foot}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            {checkbox}
            {categoryField}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 2, marginRight: -6 }}>
            {/* A saved favorite is information, so it stays at full strength */}
            <div className="ca" style={{ ...cardStyles.acts, ...(q.favorite ? { opacity: 1 } : {}) }}>
              <FavBtn q={q} onFav={actionProps.onFav} />
            </div>
            <div className="ca" style={cardStyles.acts}>{menu}</div>
          </div>
        </div>
      )}
    </div>
    </div>
  );
});

export default CardItem;
