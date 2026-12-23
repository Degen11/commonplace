import { useState, createElement } from "react";
import { Menu } from "@base-ui/react/menu";
import clsx from "clsx";
import { Star, Copy, Check, RefreshCw, Trash2, Share2, Ellipsis, FolderPlus, FolderMinus, ChevronRight } from "lucide-react";
import { styles, CLR_EMERALD } from "./styles";
import { getIcon } from "./collectionIcons";
import { quoteActionStyles } from "./quoteActionsStyles";
import { COPY_PULSE_MS } from "../config";
import { Z } from "../data/constants";

export function FavBtn({ q, onFav }) {
  const [animating, setAnimating] = useState(false);
  const handleClick = (e) => {
    e.stopPropagation();
    setAnimating(true);
    onFav(q.id);
    setTimeout(() => setAnimating(false), 450);
  };

  return (
    <button
      className="act-btn ui-tip"
      data-tip={q.favorite ? "Remove from favorites" : "Add to favorites"}
      aria-label={q.favorite ? "Remove from favorites" : "Add to favorites"}
      aria-pressed={q.favorite}
      style={{ ...styles.actBtn, "--hover-color": "var(--cp-star)", ...(q.favorite ? { color: "var(--cp-star)" } : {}) }}
      onClick={handleClick}
    >
      <Star
        size={16}
        fill={q.favorite ? "var(--cp-star)" : "none"}
        color={q.favorite ? "var(--cp-star)" : "currentColor"}
        strokeWidth={1.5}
        className={clsx({ "fav-pop": animating })}
      />
    </button>
  );
}

export function CopyBtn({ q, onCopy, copied }) {
  return (
    <button
      className="act-btn ui-tip"
      data-tip={copied ? "Copied" : "Copy quote"}
      aria-label="Copy quote"
      style={{ ...styles.actBtn, "--hover-color": "var(--cp-text)", ...(copied ? { color: CLR_EMERALD } : {}) }}
      onClick={e => { e.stopPropagation(); onCopy(q); }}
    >
      {copied ? <Check size={16} strokeWidth={2} /> : <Copy size={16} strokeWidth={1.5} />}
    </button>
  );
}

// showFavorite: the table's star button only shows on hover, so its menu carries the item too.
export function OverflowMenu({ q, actionProps, isOpen, onToggle, showFavorite = false }) {
  const [copyAnim, setCopyAnim] = useState(false);
  const [shareAnim, setShareAnim] = useState(false);
  const [showCollections, setShowCollections] = useState(false);
  const [localCopied, setLocalCopied] = useState(false);

  const isReidentifying = actionProps.reidentifying.has(q.id);
  const collections = actionProps.collections || [];
  const inCount = collections.filter(c => c.quoteIds.includes(q.id)).length;

  const menuItemStyle = styles.overflowMenuItem;
  const menuContentStyle = {
    background: "var(--cp-bg-card)",
    borderRadius: 6,
    boxShadow: "0 4px 16px rgba(0,0,0,.12), 0 0 0 1px rgba(0,0,0,.06)",
    minWidth: 220,
    zIndex: Z.DROPDOWN,
    padding: 4,
    animation: "menuIn .14s ease",
    transformOrigin: "var(--transform-origin)",
  };

  return (
    <div style={styles.overflowWrap}>
      <Menu.Root
        open={isOpen}
        onOpenChange={(open) => {
          if (open !== isOpen) onToggle();
          if (open) setLocalCopied(false);
          if (!open) setShowCollections(false);
        }}
      >
        <Menu.Trigger
          className="overflow-btn act-btn"
          aria-label="More actions for this quote"
          style={{ ...styles.actBtn, "--hover-color": "var(--cp-text-secondary)" }}
          onClick={e => e.stopPropagation()}
        >
          <Ellipsis size={16} strokeWidth={2} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={4} style={{ zIndex: Z.DROPDOWN }}>
            <Menu.Popup style={menuContentStyle} onClick={e => e.stopPropagation()}>
              <Menu.Item
                className="overflow-menu-item"
                closeOnClick={false}
                style={{ ...menuItemStyle, ...(localCopied ? { color: CLR_EMERALD } : {}) }}
                onClick={() => {
                  if (!localCopied) {
                    setCopyAnim(true);
                    setTimeout(() => setCopyAnim(false), 350);
                    // Only say "Copied" when the clipboard took it; a refusal shows an error toast
                    Promise.resolve(actionProps.onCopy(q)).then(ok => {
                      if (ok === false) return;
                      setLocalCopied(true);
                      setTimeout(() => setLocalCopied(false), COPY_PULSE_MS);
                    });
                  }
                }}
              >
                {localCopied ? <Check size={14} strokeWidth={2} /> : <Copy size={14} strokeWidth={1.5} className={clsx({ "copy-push": copyAnim })} />}
                <span>{localCopied ? "Copied" : "Copy"}</span>
              </Menu.Item>
              <Menu.Item
                className="overflow-menu-item overflow-share"
                closeOnClick={false}
                style={menuItemStyle}
                onClick={() => {
                  setShareAnim(true);
                  setTimeout(() => setShareAnim(false), 350);
                  actionProps.onShareImage(q);
                }}
              >
                <Share2 size={14} strokeWidth={1.5} className={clsx({ "share-lift": shareAnim })} />
                <span>Share as image</span>
              </Menu.Item>
              {showFavorite && (
                <Menu.Item className="overflow-menu-item" style={menuItemStyle} onClick={() => actionProps.onFav(q.id)}>
                  <Star size={14} fill={q.favorite ? "var(--cp-star)" : "none"} color={q.favorite ? "var(--cp-star)" : "currentColor"} strokeWidth={1.5} />
                  <span>{q.favorite ? "Unfavorite" : "Favorite"}</span>
                </Menu.Item>
              )}
              <Menu.Separator style={styles.overflowMenuDivider} />
              {collections.length > 0 && (
                <>
                  {actionProps.activeCollectionId && (
                    <Menu.Item
                      className="overflow-menu-item"
                      style={menuItemStyle}
                      onClick={() => {
                        actionProps.onRemoveFromCollection(actionProps.activeCollectionId, [q.id]);
                      }}
                    >
                      <FolderMinus size={14} strokeWidth={1.5} />
                      <span>Remove from collection</span>
                    </Menu.Item>
                  )}
                  <Menu.Item
                    className="overflow-menu-item"
                    closeOnClick={false}
                    aria-expanded={showCollections}
                    style={menuItemStyle}
                    onClick={() => setShowCollections(prev => !prev)}
                  >
                    <FolderPlus size={14} strokeWidth={1.5} />
                    <span>Collections</span>
                    {inCount > 0 && <span style={quoteActionStyles.inCount}>In {inCount}</span>}
                    <ChevronRight size={12} strokeWidth={2} style={{ ...quoteActionStyles.chevron, ...(inCount > 0 ? { marginLeft: 0 } : {}), ...(showCollections ? { transform: "rotate(90deg)" } : {}) }} />
                  </Menu.Item>
                  {showCollections && (
                    <div style={quoteActionStyles.collectionList}>
                      {collections.map(c => {
                        const on = c.quoteIds.includes(q.id);
                        return (
                          <Menu.CheckboxItem
                            key={c.id}
                            className="overflow-menu-item"
                            checked={on}
                            closeOnClick={false}
                            style={{ ...menuItemStyle, ...(on ? quoteActionStyles.collectionOn : {}) }}
                            onCheckedChange={next => (next ? actionProps.onAddToCollection : actionProps.onRemoveFromCollection)(c.id, [q.id])}
                          >
                            <span aria-hidden="true" style={{ ...styles.check, ...(on ? styles.checkOn : {}) }}>
                              {on && <Check size={10} strokeWidth={3} />}
                            </span>
                            <span style={quoteActionStyles.collectionName}>{c.name}</span>
                            {createElement(getIcon(c.icon), { size: 13, strokeWidth: 1.5, style: quoteActionStyles.collectionIcon })}
                          </Menu.CheckboxItem>
                        );
                      })}
                    </div>
                  )}
                  <Menu.Separator style={styles.overflowMenuDivider} />
                </>
              )}
              <Menu.Item
                className="overflow-menu-item overflow-reidentify"
                style={{ ...menuItemStyle, ...(isReidentifying ? { opacity: 0.5, cursor: "wait" } : {}) }}
                disabled={isReidentifying}
                onClick={() => { if (!isReidentifying) actionProps.onReidentify(q); }}
              >
                <RefreshCw size={14} strokeWidth={1.5} className={clsx({ spin: isReidentifying })} />
                <span>{isReidentifying ? "Re-identifying…" : "Re-identify"}</span>
              </Menu.Item>
              <Menu.Separator style={styles.overflowMenuDivider} />
              <Menu.Item
                className="overflow-menu-item-destructive"
                style={styles.overflowMenuItemDestructive}
                onClick={() => { actionProps.onDelete(q.id); }}
              >
                <Trash2 size={14} strokeWidth={1.5} />
                <span>Delete</span>
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  );
}
