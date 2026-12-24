import { useState, useEffect } from "react";
import { styles } from "./styles";
import { editFormStyles } from "./editFormStyles";
import { isUnknownSource } from "../utils/quotes";
import { sourceInputProps } from "./InlineEditors";
import { normalize } from "../utils/textFormatting";
import { smartRestore } from "../utils/smartRestore";
import { handleRichTextShortcut } from "../utils/richTextKeys";
import { DUPE_SIMILARITY_THRESHOLD } from "../config";
import { Lightbulb } from "lucide-react";

// Finds the closest local DB match to the current text.
// db is null until the dynamic import resolves (gracefully returns null then).
// Common words that inflate similarity scores without meaningful overlap
const STOP_WORDS = new Set([
  "the","and","but","for","are","not","you","all","can","had","her","was","one",
  "our","out","has","have","been","will","more","when","who","how","its","may",
  "did","get","him","his","let","say","she","too","use","with","just","like",
  "that","this","what","from","they","been","than","into","them","then","some",
  "could","would","should","there","their","about","which","being","where","does",
  "dont","your","were","come","make","been","know","take","want","over","such",
  "only","also","back","after","very","most","much","every","never","still",
]);

function findSuggestion(text, db) {
  if (!db || !text || text.length < 8) return null;
  const norm = normalize(text);

  // Build the input's word set ONCE — it only depends on `norm`, not on the
  // entry being compared. Previously this ran on every one of the ~3,700 entries
  // per keystroke.
  const wa = new Set(norm.split(" ").filter(w => w.length > 2 && !STOP_WORDS.has(w)));
  if (wa.size < 2) return null;

  // Score every entry by word overlap, ignoring stop words
  let best = null; let bestScore = 0;
  for (const entry of db) {
    if (entry.k === norm) return null; // exact match — no suggestion needed
    const wb = new Set(entry.k.split(" ").filter(w => w.length > 2 && !STOP_WORDS.has(w)));
    if (wb.size < 2) continue;
    let overlap = 0;
    wa.forEach(w => { if (wb.has(w)) overlap++; });
    if (overlap < 2) continue;
    const score = (overlap * 2) / (wa.size + wb.size);
    if (score > bestScore) { bestScore = score; best = entry; }
  }
  // Only suggest if similarity is meaningful but not exact
  if (bestScore >= DUPE_SIMILARITY_THRESHOLD && bestScore < 1) return best;
  return null;
}

export default function EditForm({ q, allCats, onSave, onCancel, inCard, isMobile, inline = false }) {
  const [text, setText] = useState(q.text);
  // A missing source starts as an empty field, not as the words "Unknown source" to delete first
  const missingSource = isUnknownSource(q.source);
  const [source, setSource] = useState(missingSource ? "" : q.source);
  const [category, setCategory] = useState(q.category);
  const [dismissed, setDismissed] = useState(false);
  const [localDb, setLocalDb] = useState(null);

  // Lazy-load the local DB — already cached in the module registry after
  // the first processing run, so this resolves instantly in practice.
  useEffect(() => {
    import("../data/localQuotes").then(m => setLocalDb(m.default)).catch(() => { /* editing works without suggestions */ });
  }, []);

  const suggestion = dismissed ? null : findSuggestion(text, localDb);

  const formatSuggestionText = (t) => smartRestore(t);

  const applySuggestion = () => {
    setText(formatSuggestionText(suggestion.t));
    setSource(suggestion.s);
    setCategory(suggestion.c);
    setDismissed(true);
  };

  return (
    <div
      className={isMobile ? "sheet-form" : undefined}
      style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: inCard ? 8 : 0 }}
      onClick={e => e.stopPropagation()}
    >
      <textarea
        style={{ ...styles.textarea, minHeight: isMobile ? 100 : 40, fontSize: isMobile ? 15 : 13, padding: isMobile ? 12 : "7px 10px", borderRadius: 4, display: "block", lineHeight: isMobile ? 1.7 : 1.6 }}
        value={text}
        onChange={e => { setText(e.target.value); setDismissed(false); }}
        onKeyDown={e => {
          if (handleRichTextShortcut(e, text, setText)) return;
          if (e.key === "Escape") { e.stopPropagation(); onCancel(); }
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSave(q.id, text, source, category); }
        }}
        aria-label="Quote text"
        // On a phone the keyboard would cover half the sheet before you pick a field
        autoFocus={!isMobile && !(inline && missingSource)}
      />

      <div style={{
        display:"grid",
        marginTop: suggestion ? 0 : -8, // collapsed, it shouldn't add a second gap
        gridTemplateRows: suggestion ? "1fr" : "0fr",
        transition:"grid-template-rows .15s ease",
      }}>
        <div style={{ overflow:"hidden" }}>
          <div style={{
            display:"flex",alignItems:"center",gap:8,
            padding:"8px 8px 8px 10px",
            background:"var(--cp-suggest-bg)",
            borderRadius:6,
            border:"1px solid var(--cp-suggest-border)",
            fontSize:12,
            marginTop: suggestion ? 0 : -1,
          }}>
            <div style={{ flex:1, minWidth:0, lineHeight:1.45 }}>
              <div style={{ color:"var(--cp-text-muted)", display:"flex", alignItems:"center", gap:4, fontSize:11, marginBottom:2 }}><Lightbulb size={12} strokeWidth={2} /> Did you mean</div>
              <div style={{ color:"var(--cp-text)" }}>{suggestion ? `“${formatSuggestionText(suggestion.t)}”` : ""}</div>
              <div style={{ color:"var(--cp-text-muted)" }}>{suggestion ? suggestion.s : ""}</div>
            </div>
            <button
              onClick={applySuggestion}
              style={{
                padding:"4px 10px",
                borderRadius:4,
                border:"none",
                cursor:"pointer",
                background:"var(--cp-suggest-btn)",
                color:"#fff",
                fontSize:11,
                fontWeight:600,
                fontFamily:"inherit",
                flexShrink:0,
              }}
            >
              Use this
            </button>
            <button
              onClick={() => setDismissed(true)}
              aria-label="Dismiss suggestion"
              style={{
                padding:"2px 6px",
                borderRadius:4,
                border:"none",
                cursor:"pointer",
                background:"transparent",
                color:"var(--cp-text-muted)",
                fontSize:11,
                fontFamily:"inherit",
              }}
            >
              ✕
            </button>
          </div>
        </div>
      </div>


      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <input
          style={{ ...editFormStyles.source, ...(inline ? { flex: "1 1 200px" } : {}), ...(isMobile ? { fontSize: 14, padding: "8px 10px" } : {}) }}
          value={source}
          onChange={e => setSource(e.target.value)}
          placeholder="Source (author, film, book…)"
          aria-label="Source"
          autoFocus={inline && missingSource}
          {...sourceInputProps}
          enterKeyHint="done"
          onKeyDown={e => {
            if (e.key === "Escape") { e.stopPropagation(); onCancel(); }
            if (e.key === "Enter") { e.preventDefault(); onSave(q.id, text, source, category); }
          }}
        />
        <select
          aria-label="Category"
          style={{ ...editFormStyles.category, ...(isMobile ? { flex: "1 0 100%", margin: 0 } : {}) }}
          value={category}
          onChange={e => setCategory(e.target.value)}
          onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}
        >
          {allCats.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <button className="edit-cancel" style={{ ...editFormStyles.cancel, ...(isMobile ? { flex: 1, fontSize: 15, border: "1px solid var(--cp-border)", color: "var(--cp-text)" } : {}) }} onClick={onCancel}>Cancel</button>
        <button className="edit-save" style={{ ...editFormStyles.save, ...(isMobile ? { flex: 1, fontSize: 15 } : {}) }} onClick={() => onSave(q.id, text, source, category)}>Save</button>
      </div>

    </div>
  );
}