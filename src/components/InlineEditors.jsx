import CatDot from "./CatDot";
import { useState, useRef, useEffect } from "react";
import { getCatColor, Z } from "../data/constants";
import { styles } from "./styles";
import { Check } from "lucide-react";

// Mobile keyboard setup for source fields: capitalize names, and stop iOS
// autocorrect from "fixing" authors and titles it doesn't know (Nietzsche, Gatsby).
export const sourceInputProps = { autoCapitalize: "words", autoCorrect: "off", spellCheck: false };

// ── Inline source text input (shared by TableView and CardItem) ──
export function InlineSourceInput({ initial, onSave, onCancel, showHint = true }) {
  const [val, setVal] = useState(initial);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, animation: "slideD .12s ease" }}>
      <input
        {...sourceInputProps}
        enterKeyHint="done"
        style={styles.inlineSrcInput}
        value={val}
        onChange={e => setVal(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); onSave(val); }
          if (e.key === "Escape") { e.stopPropagation(); onCancel(); }
        }}
        onBlur={() => {
          if (val !== initial) onSave(val); else onCancel();
        }}
        onClick={e => e.stopPropagation()}
        onFocus={e => e.target.select()}
        autoFocus
      />
      {showHint && <span style={{ fontSize: 10, color: "var(--cp-text-faint)", userSelect: "none", animation: "fadeUp .15s ease .05s both" }}>Enter to save · Esc to cancel</span>}
    </div>
  );
}

// Grid rows for the two-column category menu, so it fills down, then across
export const catMenuRows = count => `repeat(${Math.ceil(count / 2)}, auto)`;

// Dot + name (+ check when current): one option in either category menu
export function CategoryOption({ name, customCats, isCurrent }) {
  return (
    <>
      <CatDot color={getCatColor(name, customCats).text} />
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
      {isCurrent && <Check size={14} strokeWidth={2} aria-hidden="true" style={{ marginLeft: "auto", color: "var(--cp-accent)", flexShrink: 0 }} />}
    </>
  );
}

// ── Inline category picker. `align` is the edge it lines up with: the table's
// category column is on the right, so it opens inward from there. `inSheet`
// drops the menu box: the bottom sheet around it is the box, and closes itself ──
export function InlineCategorySelect({ current, allCats, onSave, onCancel, customCats, align = "left", inSheet = false }) {
  const boxRef = useRef(null);

  useEffect(() => {
    const handleKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } };
    const handleClick = (e) => { if (!inSheet && boxRef.current && !boxRef.current.contains(e.target)) onCancel(); };
    document.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleClick);
    return () => { document.removeEventListener("keydown", handleKey); document.removeEventListener("mousedown", handleClick); };
  }, [onCancel, inSheet]);

  return (
    <div
      ref={boxRef}
      onClick={e => e.stopPropagation()}
      style={{
        ...styles.catMenu, gridTemplateRows: catMenuRows(allCats.length),
        ...(inSheet ? { width: "100%", maxWidth: "none", maxHeight: "none", padding: "4px 0" } : {
          position: "absolute", top: "calc(100% + 4px)", [align]: 0, zIndex: Z.DROPDOWN,
          background: "var(--cp-bg-card)", border: "1px solid var(--cp-border)", borderRadius: 6,
          boxShadow: "var(--cp-shadow-md)", padding: 4, animation: "slideD .12s ease",
        }),
      }}
    >
      {[...allCats].sort((a, b) => a.localeCompare(b)).map(c => (
        <button
          key={c}
          className="dd-opt"
          aria-current={c === current ? "true" : undefined}
          onClick={() => onSave(c)}
          style={{ ...styles.catOpt, ...(inSheet ? { fontSize: 15 } : {}), ...(c === current ? { fontWeight: 500, color: "var(--cp-text)" } : {}) }}
        >
          <CategoryOption name={c} customCats={customCats} isCurrent={c === current} />
        </button>
      ))}
    </div>
  );
}
