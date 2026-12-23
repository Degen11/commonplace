import CatDot from "./CatDot";
import { pickOn } from "./styles";
import { useState, useEffect } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Check, Search, Loader, X } from "lucide-react";
import ModalShell from "./ModalShell";
import { reviewStyles } from "./reviewModalStyles";
import { sourceInputProps } from "./InlineEditors";
import { getCatColor } from "../data/constants";
import { countBy, pluralize, MOD_KEY } from "../utils/helpers";
import { isUnknownSource } from "../utils/quotes";
import { displayText } from "../utils/export";

const CHIP_COUNT = 7;
// Past this many, one segment per quote is too thin to read
const MAX_SEGMENTS = 20;

function Progress({ at, total }) {
  return (
    <div role="progressbar" aria-label="Review progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={at} style={reviewStyles.progress}>
      {total <= MAX_SEGMENTS
        ? Array.from({ length: total }, (_, i) => (
            <span key={i} style={{ ...reviewStyles.segment, ...(i < at ? reviewStyles.segmentDone : i === at ? reviewStyles.segmentNow : {}) }} />
          ))
        : <span style={reviewStyles.segment}><span style={{ ...reviewStyles.barFill, width: `${(at / total) * 100}%` }} /></span>}
    </div>
  );
}

// The categories used most, topped up with the standard ones, always including the quote's own
function suggestCategories(quotes, allCats, current) {
  const counts = countBy(quotes, "category");
  const known = allCats.filter(c => c !== "Unknown");
  const byUse = [...known].sort((a, b) => (counts[b] || 0) - (counts[a] || 0));
  const top = byUse.slice(0, CHIP_COUNT);
  if (known.includes(current) && !top.includes(current)) return [current, ...top.slice(0, CHIP_COUNT - 1)];
  return top;
}

// One quote. Mounted fresh for each (keyed by ID), so nothing typed carries over.
function ReviewStep({ q, nextQuote, quotes, allCats, customCats, onSave, onLookUp, busy, onNext, isMobile }) {
  const savedSource = q.source === "Unknown" || isUnknownSource(q.source) ? "" : q.source;
  const [draft, setDraft] = useState({});
  const [allShown, setAllShown] = useState(false);

  // A look-up that found something replaces what was typed; one that didn't leaves it alone
  const answer = `${q.source}\n${q.category}`;
  const [seenAnswer, setSeenAnswer] = useState(answer);
  if (seenAnswer !== answer) {
    setSeenAnswer(answer);
    setDraft({});
  }

  const source = draft.source ?? savedSource;
  const category = draft.category ?? q.category;
  const changed = source.trim() !== savedSource || category !== q.category;
  const hasSource = !!source.trim();
  // A new category alone is worth saving; an unchanged quote needs both to be called right
  const canSave = !busy && (changed ? hasSource || category !== q.category : hasSource && category !== "Unknown");

  const save = () => {
    if (!canSave) return;
    onSave(q.id, source, category);
    onNext(true);
  };

  const onKeyDown = (e) => {
    if (e.key !== "Enter" || e.repeat || e.nativeEvent.isComposing) return;
    if (e.metaKey || e.ctrlKey || e.target.tagName === "INPUT") { e.preventDefault(); save(); }
  };

  const text = displayText(q);
  // Chips keep their order when one is picked
  const chips = allShown ? allCats.filter(c => c !== "Unknown") : suggestCategories(quotes, allCats, q.category);
  const inputId = `review-source-${q.id}`;

  return (
    <div onKeyDown={onKeyDown} style={reviewStyles.step}>
      <div style={reviewStyles.scroll}>
        <blockquote style={{ ...reviewStyles.quote, ...(text.length > 220 ? reviewStyles.quoteLong : {}) }}>{text}</blockquote>
        <div style={reviewStyles.fields}>
          <label htmlFor={inputId} style={reviewStyles.label}>Who said it, or where is it from?</label>
          <div style={reviewStyles.sourceRow}>
            <input
              id={inputId}
              {...sourceInputProps}
              enterKeyHint="next"
              // On a phone the keyboard would cover the quote before it's been read
              autoFocus={!isMobile}
              readOnly={busy}
              aria-busy={busy}
              value={source}
              onChange={e => setDraft(d => ({ ...d, source: e.target.value }))}
              placeholder="Author, book, film…"
              style={reviewStyles.input}
            />
            <button type="button" className="hdr-btn review-btn" disabled={busy} onClick={() => onLookUp(q)} style={{ ...reviewStyles.button, ...(busy ? { opacity: 0.6, cursor: "wait" } : {}) }}>
              {busy ? <Loader size={13} strokeWidth={2} className="spin" aria-hidden="true" /> : <Search size={13} strokeWidth={2} aria-hidden="true" />}
              {busy ? "Looking it up…" : "Look it up again"}
            </button>
          </div>

          <div id={`${inputId}-cat`} style={{ ...reviewStyles.label, marginTop: 18 }}>Category</div>
          <div role="group" aria-labelledby={`${inputId}-cat`} style={reviewStyles.chips}>
            {chips.map(c => {
              const on = c === category;
              const col = getCatColor(c, customCats);
              return (
                <button key={c} type="button" className="review-chip" aria-pressed={on} disabled={busy} onClick={() => setDraft(d => ({ ...d, category: c }))}
                  style={{ ...reviewStyles.chip, ...(on ? pickOn : {}) }}>
                  {on ? <Check size={12} strokeWidth={2.5} aria-hidden="true" /> : <CatDot color={col.text} />}{c}
                </button>
              );
            })}
            {!allShown && <button type="button" className="review-chip" onClick={() => setAllShown(true)} style={{ ...reviewStyles.chip, ...reviewStyles.moreChip }}>More…</button>}
          </div>
        </div>
      </div>

      <div style={reviewStyles.footer}>
        <span style={{ ...reviewStyles.next, ...(isMobile ? reviewStyles.nextMobile : {}) }}>
          {nextQuote ? `Next: ${displayText(nextQuote)}` : "Last one"}
        </span>
        <button type="button" className="hdr-btn review-btn" onClick={() => onNext(false)} style={{ ...reviewStyles.button, marginLeft: "auto" }}>Skip</button>
        <button type="button" className="hov-accent-solid review-btn" disabled={!canSave} onClick={save} style={{ ...reviewStyles.button, ...reviewStyles.save, ...(canSave ? {} : { opacity: 0.4, cursor: "default" }) }}>
          {!changed && canSave ? "Looks right" : nextQuote ? "Save and next" : "Save"}
          {!isMobile && <kbd aria-hidden="true" style={reviewStyles.kbd}>{MOD_KEY}↵</kbd>}
        </button>
      </div>
    </div>
  );
}

/**
 * Steps through quotes that need a source or category, one at a time.
 * The list is fixed when it opens, so a saved quote doesn't shift the count.
 */
export default function ReviewModal({ ids, quotes, allCats, customCats, onSave, onLookUp, lookingUp, onClose, showToast, isMobile }) {
  const [at, setAt] = useState(0);
  const [savedCount, setSavedCount] = useState(0);

  // Quotes deleted meanwhile (another tab, a sync) are stepped over
  const byId = new Map(quotes.map(q => [q.id, q]));
  const nextFrom = i => { while (i < ids.length && !byId.has(ids[i])) i++; return i; };
  const current = nextFrom(at);
  const following = nextFrom(current + 1);
  const q = byId.get(ids[current]);

  useEffect(() => { if (!q) onClose(); }, [q, onClose]);

  const next = (saved) => {
    const total = savedCount + (saved ? 1 : 0);
    setSavedCount(total);
    if (following < ids.length) { setAt(following); return; }
    if (total === ids.length) showToast("Review complete. All quotes updated!", null, null, "success");
    else if (total > 0) showToast(`Updated ${total} of ${pluralize(ids.length, "quote")}`, null, null, "success");
    onClose();
  };

  if (!q) return null;

  return (
    <ModalShell onClose={onClose} popupStyle={reviewStyles.popup}>
      <div style={reviewStyles.header}>
        <Dialog.Title render={<div />} style={reviewStyles.title}>Review {current + 1} of {ids.length}</Dialog.Title>
        <Progress at={current} total={ids.length} />
        <Dialog.Close className="hov-tab check-div" aria-label="Close review" style={reviewStyles.close}><X size={16} strokeWidth={2} /></Dialog.Close>
      </div>
      <ReviewStep
        key={q.id}
        q={q}
        nextQuote={byId.get(ids[following])}
        quotes={quotes}
        allCats={allCats}
        customCats={customCats}
        onSave={onSave}
        onLookUp={onLookUp}
        busy={lookingUp.has(q.id)}
        onNext={next}
        isMobile={isMobile}
      />
    </ModalShell>
  );
}
