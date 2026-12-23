import { useState } from "react";
import clsx from "clsx";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { styles } from "./styles";
import { bulkStyles } from "./bulkBarStyles";
import { sourceInputProps } from "./InlineEditors";
import { Z, getCatColor } from "../data/constants";
import { X, RefreshCw, FolderMinus, FolderPlus, Folder, Trash2, Star, Copy, Tag, PenLine, ChevronDown } from "lucide-react";
import { useQuotesStore } from "../stores/quotesStore";
import { useResultsContext } from "../contexts/ResultsContext";

function Divider() {
  return <div aria-hidden="true" style={bulkStyles.bulkDivider} />;
}

// Bulk actions grouped by job: change fields (category, source, collection),
// quick actions (favorite, copy, re-identify), then Delete on its own. Every
// control is the same ghost button; the field changes open small menus so no
// half-filled input sits in the bar.
export default function BulkBar({ onDelete, onBatchReIdentify }) {
  const {
    selected, setSelected,
    allCats, customCats, applyBulk,
    reidentifyingIds,
    onFav,
    collections, activeCollectionId, isMobile,
    onAddToCollection, onRemoveFromCollection,
    onBulkCopy,
  } = useResultsContext();
  const [catOpen, setCatOpen] = useState(false);
  const [colOpen, setColOpen] = useState(false);
  const [srcOpen, setSrcOpen] = useState(false);
  const [srcDraft, setSrcDraft] = useState("");
  // onFav toggles, so on a mixed selection only touch the quotes that need it
  const quotes = useQuotesStore(s => s.quotes);
  const picked = quotes.filter(q => selected.has(q.id));
  const allFav = picked.length > 0 && picked.every(q => q.favorite);
  const favSelected = () => { for (const q of picked) if (allFav || !q.favorite) onFav(q.id); };
  const isReidentifying = reidentifyingIds.size > 0;
  const hasCollections = collections && collections.length > 0;
  const iconSize = isMobile ? 16 : 14;
  const iconBtn = { ...bulkStyles.bulkBtn, ...(isMobile ? bulkStyles.bulkIconBtn : {}) };

  const applySource = () => {
    if (!srcDraft.trim()) return;
    applyBulk({ source: srcDraft });
    setSrcDraft("");
    setSrcOpen(false);
  };

  const popupPositioner = { side: "top", align: "start", sideOffset: 8, collisionPadding: 16, style: { zIndex: Z.BULK_BAR + 1 } };

  return (
    <div className={clsx({ "bulk-bar-mobile": isMobile })} style={bulkStyles.bulkBar} role="toolbar" aria-label="Bulk actions">
      {/* ── Count + clear ── (phones: ✕ and the bare number, so the actions fit on one row) */}
      {isMobile && (
        <button className="bulk-btn" aria-label="Clear selection" style={iconBtn} onClick={() => setSelected(new Set())}>
          <X size={iconSize} strokeWidth={2} />
        </button>
      )}
      <span aria-label={isMobile ? `${selected.size} selected` : undefined} role={isMobile ? "status" : undefined} style={isMobile ? bulkStyles.bulkNMobile : bulkStyles.bulkN}><strong style={bulkStyles.bulkNCount}>{selected.size}</strong>{!isMobile && " selected"}</span>
      {!isMobile && (
        <button className="bulk-btn" style={bulkStyles.bulkClear} onClick={() => setSelected(new Set())}>Clear</button>
      )}

      {!isMobile && <Divider />}

      {/* ── Change fields ── */}
      <Menu.Root open={catOpen} onOpenChange={setCatOpen}>
        <Menu.Trigger className="bulk-btn" style={bulkStyles.bulkBtn}>
          <Tag size={iconSize} strokeWidth={1.75} /> Category {!isMobile && <ChevronDown size={12} strokeWidth={2} style={{ opacity: .5 }} />}
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner {...popupPositioner}>
            <Menu.Popup style={{ ...bulkStyles.bulkMenu, ...bulkStyles.bulkCatMenu, gridTemplateRows: `repeat(${Math.ceil(allCats.length / 2)}, auto)` }}>
              {allCats.map(c => (
                <Menu.Item key={c} className="dd-opt" style={bulkStyles.bulkCatOpt} onClick={() => applyBulk({ category: c })}>
                  <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: getCatColor(c, customCats).text, opacity: .6, flexShrink: 0 }} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c}</span>
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>

      {!isMobile && (
        <Popover.Root open={srcOpen} onOpenChange={setSrcOpen}>
          <Popover.Trigger className="bulk-btn" style={bulkStyles.bulkBtn}>
            <PenLine size={iconSize} strokeWidth={1.75} /> Source
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner {...popupPositioner}>
              <Popover.Popup style={{ ...bulkStyles.bulkMenu, padding: 8, display: "flex", gap: 6, width: 280 }}>
                <input
                  autoFocus
                  {...sourceInputProps}
                  enterKeyHint="done"
                  aria-label="Source for selected quotes"
                  placeholder="Author, book, film…"
                  value={srcDraft}
                  onChange={e => setSrcDraft(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") applySource(); }}
                  style={bulkStyles.bulkSrcIn}
                />
                <button className="bulk-apply" style={{ ...styles.editSave, borderRadius: 4, opacity: srcDraft.trim() ? 1 : .4 }} disabled={!srcDraft.trim()} onClick={applySource}>Apply</button>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      )}

      {hasCollections && (
        <Menu.Root open={colOpen} onOpenChange={setColOpen}>
          <Menu.Trigger className="bulk-btn" aria-label={isMobile ? "Collection" : undefined} style={iconBtn}>
            <Folder size={iconSize} strokeWidth={1.75} />{!isMobile && <> Collection <ChevronDown size={12} strokeWidth={2} style={{ opacity: .5 }} /></>}
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner {...popupPositioner}>
              <Menu.Popup style={bulkStyles.bulkMenu}>
                {collections.map(c => (
                  <Menu.Item key={c.id} className="dd-opt" style={{ ...styles.sortOpt, display: "flex", alignItems: "center", gap: 8 }} onClick={() => onAddToCollection(c.id, [...selected])}>
                    <FolderPlus size={13} strokeWidth={1.5} style={{ opacity: .6, flexShrink: 0 }} />{c.name}
                  </Menu.Item>
                ))}
                {activeCollectionId && (
                  <>
                    <div style={styles.overflowMenuDivider} />
                    <Menu.Item className="dd-opt" style={{ ...styles.sortOpt, display: "flex", alignItems: "center", gap: 8 }} onClick={() => onRemoveFromCollection(activeCollectionId, [...selected])}>
                      <FolderMinus size={13} strokeWidth={1.5} style={{ opacity: .6, flexShrink: 0 }} />Remove from this collection
                    </Menu.Item>
                  </>
                )}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      )}

      {!isMobile && <Divider />}

      {/* ── Quick actions ── */}
      <button className="bulk-btn" aria-label={isMobile ? (allFav ? "Unfavorite selected" : "Favorite selected") : undefined} style={iconBtn} onClick={favSelected}>
        <Star size={iconSize} strokeWidth={1.75} />{!isMobile && (allFav ? " Unfavorite" : " Favorite")}
      </button>
      {!isMobile && (
        <>
          <button className="bulk-btn" style={bulkStyles.bulkBtn} onClick={onBulkCopy}>
            <Copy size={iconSize} strokeWidth={1.75} /> Copy
          </button>
          <button className="bulk-btn" style={{ ...bulkStyles.bulkBtn, opacity: isReidentifying ? 0.5 : 1 }} onClick={onBatchReIdentify} disabled={isReidentifying}>
            <RefreshCw size={iconSize} strokeWidth={1.75} className={clsx({ spin: isReidentifying })} />
            {isReidentifying ? " Re-identifying…" : " Re-identify"}
          </button>
        </>
      )}

      {!isMobile && <Divider />}

      {/* ── Destructive ── */}
      <button className="bulk-btn bulk-del" aria-label={isMobile ? "Delete selected" : undefined} style={{ ...bulkStyles.bulkDelBtn, ...(isMobile ? bulkStyles.bulkIconBtn : {}) }} onClick={onDelete}>
        <Trash2 size={iconSize} strokeWidth={1.75} />{!isMobile && " Delete"}
      </button>
    </div>
  );
}
