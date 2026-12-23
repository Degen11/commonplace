import CatDot from "./CatDot";
import { useState, useRef, useEffect } from "react";
import { Popover } from "@base-ui/react/popover";
import { makeSimilarityKey, similarityFromKeys } from "../utils/textFormatting";
import { DUPE_SIMILARITY_THRESHOLD } from "../config";
import { getCatColor, Z } from "../data/constants";
import { styles, btnXs, CP_ACCENT, CP_ACCENT_ON } from "./styles";
import { splitSource, isUnknownSource } from "../utils/quotes";
import { sourceInputProps } from "./InlineEditors";
import { TriangleAlert, ChevronDown, Plus, X } from "lucide-react";

export default function QuickAddBar({ onAdd, onClose, allCats, customCats, quotes, isMobile }) {
  const textRef = useRef(null);
  const [text, setText] = useState("");
  const [source, setSource] = useState("");
  const [category, setCategory] = useState("");
  const [showCatPicker, setShowCatPicker] = useState(false);
  const [dupeMatch, setDupeMatch] = useState(null);

  useEffect(() => { textRef.current?.focus(); }, []);

  const doAdd = () => {
    onAdd(text.trim(), source.trim() || undefined, category || undefined, { skipDupeCheck: true });
    setText("");
    setSource("");
    setDupeMatch(null);
    textRef.current?.focus();
  };

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (!text.trim()) return;
    const incomingKey = makeSimilarityKey(text.trim());
    const match = quotes.find(q => similarityFromKeys(makeSimilarityKey(q.text), incomingKey, DUPE_SIMILARITY_THRESHOLD) > DUPE_SIMILARITY_THRESHOLD);
    if (match) {
      setDupeMatch(match);
      return;
    }
    doAdd();
  };

  const catColor = category ? getCatColor(category, customCats) : null;

  return (
    <div style={{ background: "var(--cp-bg-card)", borderBottom: "1px solid var(--cp-border)" }}>
      <form
        onSubmit={handleSubmit}
        style={{
          display: "flex", alignItems: isMobile ? "stretch" : "center",
          flexDirection: isMobile ? "column" : "row",
          gap: isMobile ? 10 : 8, padding: isMobile ? "12px 16px" : "10px 16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
          <Plus size={14} strokeWidth={2} style={{ color: "var(--cp-text-muted)", flexShrink: 0 }} />
          <input
            ref={textRef}
            value={text}
            onChange={e => { setText(e.target.value); setDupeMatch(null); }}
            placeholder="Quote text…"
            enterKeyHint="done"
            style={{
              flex: 1, minWidth: 0, height: isMobile ? 44 : 32, padding: isMobile ? "0 12px" : "0 10px",
              fontSize: isMobile ? 15 : 13, fontFamily: "inherit",
              border: "1px solid var(--cp-border)", borderRadius: 4,
              background: "var(--cp-bg)", color: "var(--cp-text)", outline: "none",
            }}
            onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}
          />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, ...(isMobile ? { paddingLeft: 22 } : {}) }}>
          <input
            value={source}
            onChange={e => setSource(e.target.value)}
            placeholder="Source (optional)"
            {...sourceInputProps}
            enterKeyHint="done"
            style={{
              width: isMobile ? undefined : 160, flex: isMobile ? 1 : undefined,
              minWidth: isMobile ? 0 : undefined,
              height: isMobile ? 40 : 32, padding: isMobile ? "0 12px" : "0 10px",
              fontSize: isMobile ? 14 : 13, fontFamily: "inherit",
              border: "1px solid var(--cp-border)", borderRadius: 4,
              background: "var(--cp-bg)", color: "var(--cp-text)", outline: "none",
            }}
            onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}
          />
          <Popover.Root open={showCatPicker} onOpenChange={setShowCatPicker}>
            <Popover.Trigger
              type="button"
              style={{
                display: "flex", alignItems: "center", gap: 4,
                height: isMobile ? 40 : 32, padding: "0 10px", fontSize: 13, fontFamily: "inherit",
                border: "1px solid var(--cp-border)", borderRadius: 4,
                background: catColor ? catColor.bg : "var(--cp-bg)",
                color: category ? "var(--cp-text)" : "var(--cp-text-muted)",
                cursor: "pointer", fontWeight: category ? 500 : 400,
                whiteSpace: "nowrap", flexShrink: 0,
              }}
            >
              {category ? <><CatDot color={catColor.text} />{category}</> : "Category\u2026"}
              <ChevronDown size={12} strokeWidth={2} />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner side="bottom" align="end" sideOffset={4} style={{ zIndex: Z.DROPDOWN }}>
                <Popover.Popup
                  onClick={e => e.stopPropagation()}
                  style={{
                    background: "var(--cp-bg-card)", border: "1px solid var(--cp-border)", borderRadius: 6,
                    boxShadow: "var(--cp-shadow-md)", padding: 6,
                    display: "flex", flexWrap: "wrap", gap: 4,
                    width: "min(280px, 90vw)",
                    maxHeight: "60vh", overflowY: "auto",
                    animation: "slideD .12s ease",
                  }}
                >
                  {[...allCats].sort((a, b) => a.localeCompare(b)).map(c => {
                    const col = getCatColor(c, customCats);
                    const isActive = c === category;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => { setCategory(c); setShowCatPicker(false); }}
                        style={{
                          ...styles.tag, display: "inline-flex", alignItems: "center", gap: 6, background: col.bg,
                          border: isActive ? "1.5px solid var(--cp-text)" : "1.5px solid transparent",
                          cursor: "pointer", fontFamily: "inherit",
                          fontSize: 11, padding: isMobile ? "6px 10px" : "3px 8px", borderRadius: 4,
                        }}
                      >
                        <CatDot color={col.text} />{c}
                      </button>
                    );
                  })}
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <button
            type="submit"
            className="qa-submit"
            disabled={!text.trim()}
            style={{
              height: isMobile ? 40 : 32, padding: isMobile ? "0 18px" : "0 14px", fontSize: 13, fontWeight: 500, fontFamily: "inherit",
              background: text.trim() ? CP_ACCENT : "var(--cp-bg-tab)",
              color: text.trim() ? CP_ACCENT_ON : "var(--cp-text-muted)",
              border: "none", borderRadius: 4,
              whiteSpace: "nowrap",
            }}
          >
            Add
          </button>
          <button
            type="button"
            aria-label="Close quick add"
            onClick={onClose}
            className="hov-subtle"
            style={{
              background: "none", border: "none", cursor: "pointer",
              color: "var(--cp-text-muted)", width: 28, height: 32, borderRadius: 4, flexShrink: 0,
              display: "inline-flex", alignItems: "center", justifyContent: "center",
            }}
          >
            <X size={14} strokeWidth={2} />
          </button>
        </div>
      </form>
      {dupeMatch && (
        <div style={{
          display: "flex", alignItems: "center", gap: 8, padding: "8px 16px",
          fontSize: 13, color: "var(--cp-warning-text)",
          background: "var(--cp-warning-bg)",
          flexWrap: "wrap",
          animation: "slideD .15s ease",
        }}>
          <TriangleAlert size={14} strokeWidth={2} style={{ flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 0 }}>
            Similar to “{dupeMatch.text.length > 60 ? dupeMatch.text.slice(0, 60) + "\u2026" : dupeMatch.text}”
            {!isUnknownSource(dupeMatch.source) && <> from {splitSource(dupeMatch.source).primary}</>}
          </span>
          <button
            onClick={doAdd}
            style={{
              ...btnXs, border: "1px solid var(--cp-warning-border)", color: "var(--cp-warning-text)",
              whiteSpace: "nowrap",
            }}
          >
            Add anyway
          </button>
          <button
            onClick={() => setDupeMatch(null)}
            style={{
              ...btnXs, border: "1px solid transparent", background: "none", color: "var(--cp-warning-text)", padding: "4px 8px",
            }}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
