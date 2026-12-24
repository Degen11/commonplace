import { useState, useRef, useEffect, createElement } from "react";
import { motion } from "motion/react";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { useDroppable } from "@dnd-kit/core";
import {
  Plus, Trash2, ChevronLeft, ChevronRight, Library, Pencil, X,
  Bookmark, Shapes, Loader2, Copy, Download, Ellipsis,
} from "lucide-react";
import { FONT_SANS, styles } from "./styles";
import { ICON_OPTIONS, getIcon } from "./collectionIcons";
import { sidebarStyles } from "./collectionsSidebarStyles";
import AnimatedNumber from "./AnimatedNumber";
import { capitalize, pluralize } from "../utils/helpers";
import { Z } from "../data/constants";

// ── Icon picker grid — rendered inside a Popover.Popup by CollectionRow ──
function IconPickerGrid({ current, onSelect, onClose }) {
  return ICON_OPTIONS.map(({ name, Component }) => (
    <button
      key={name}
      className="ui-tip"
      data-tip={name}
      aria-label={name}
      onClick={() => { onSelect(name); onClose(); }}
      style={{
        background: current === name ? "var(--cp-bg-hover)" : "transparent",
        border: current === name ? "1.5px solid var(--cp-accent)" : "1.5px solid transparent",
        borderRadius: 6, padding: 6, cursor: "pointer",
        display: "flex", alignItems: "center", justifyContent: "center",
        color: current === name ? "var(--cp-accent)" : "var(--cp-text-muted)",
        transition: "all .1s",
      }}
    >
      <Component size={16} strokeWidth={1.5} />
    </button>
  ));
}

// ── ··· menu: the row's hover actions, for screens you can't hover on ──
function CollectionMenu({ name, onExport, onRename, onDelete, zIndex }) {
  return (
    <Menu.Root>
      <Menu.Trigger
        className="overflow-btn act-btn"
        aria-label={`More actions for ${name}`}
        style={{ ...styles.actBtn, color: "var(--cp-text-muted)", margin: "-4px -5px -4px 0" }}
        onClick={e => e.stopPropagation()}
      >
        <Ellipsis size={16} strokeWidth={2} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={4} style={{ zIndex }}>
          {/* Rename and Delete swap the row for a field or a question that takes focus
              itself, so closing the menu mustn't pull focus back */}
          <Menu.Popup finalFocus={false} style={sidebarStyles.menuPopup} onClick={e => e.stopPropagation()}>
            {onExport && (
              <Menu.Item className="overflow-menu-item" style={styles.overflowMenuItem} onClick={onExport}>
                <Download size={14} strokeWidth={1.5} />
                <span>Export as CSV</span>
              </Menu.Item>
            )}
            <Menu.Item className="overflow-menu-item" style={styles.overflowMenuItem} onClick={onRename}>
              <Pencil size={14} strokeWidth={1.5} />
              <span>Rename</span>
            </Menu.Item>
            <Menu.Separator style={styles.overflowMenuDivider} />
            <Menu.Item className="overflow-menu-item-destructive" style={styles.overflowMenuItemDestructive} onClick={onDelete}>
              <Trash2 size={14} strokeWidth={1.5} />
              <span>Delete</span>
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

const nameError = (result) => (result.error === "duplicate" ? `"${result.name}" already exists` : "Invalid collection name");

// ── Single collection row ──
function CollectionRow({
  c, isActive, isEditing, editName, setEditName, handleRename, renameError, stopRenaming, setEditingId,
  confirmDeleteId, setConfirmDeleteId, deleteCollection, setActiveCollectionId,
  iconPickerId, setIconPickerId, updateCollectionIcon, quoteCounts,
  onExportCollection, isMobileSheet,
}) {
  const count = quoteCounts[c.id] || 0;
  const icon = getIcon(c.icon);
  const [hovered, setHovered] = useState(false);
  const { setNodeRef, isOver: dragOver } = useDroppable({ id: `collection:${c.id}` });
  const popupZ = isMobileSheet ? Z.SHEET_POPUP : Z.DROPDOWN;
  const startRename = () => { setHovered(false); setEditingId(c.id); setEditName(c.name); };
  const askDelete = () => setConfirmDeleteId(c.id);
  const exportCsv = onExportCollection && count > 0 ? () => onExportCollection(c.id) : null;

  if (isEditing) {
    return (
      <div style={{ padding: "2px 0" }}>
        <div style={sidebarStyles.field}>
          <input
            aria-label="Collection name"
            value={editName}
            onChange={e => setEditName(e.target.value)}
            enterKeyHint="done"
            onKeyDown={e => { if (e.key === "Enter") handleRename(c.id); if (e.key === "Escape") stopRenaming(); }}
            style={{ ...sidebarStyles.fieldInput, paddingRight: 0 }}
            autoFocus
          />
          <button onClick={stopRenaming} aria-label="Cancel rename" style={{ display: "flex", background: "none", border: "none", cursor: "pointer", color: "var(--cp-text-muted)", padding: 5 }}>
            <X size={14} strokeWidth={2} />
          </button>
          <button onClick={() => handleRename(c.id)} className="sidebar-field-btn" style={sidebarStyles.fieldBtn}>Save</button>
        </div>
        {renameError && <span role="alert" style={{ fontSize: 11, color: "var(--cp-danger)", paddingLeft: 2 }}>{renameError}</span>}
      </div>
    );
  }

  if (confirmDeleteId === c.id) {
    const cancel = () => { setHovered(false); setConfirmDeleteId(null); };
    return (
      <div
        role="group"
        aria-label={`Delete ${c.name}?`}
        style={sidebarStyles.deleteBox}
        onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); cancel(); } }}
      >
        <div style={{ fontWeight: 500, color: "var(--cp-text)", overflowWrap: "anywhere" }}>Delete “{c.name}”?</div>
        {count > 0 && <div style={sidebarStyles.deleteNote}>{count === 1 ? "Its quote stays" : `Its ${count} quotes stay`} in All quotes.</div>}
        <div style={{ display: "flex", gap: 4, marginTop: 8 }}>
          <button className="sidebar-field-btn" onClick={() => { deleteCollection(c.id); setConfirmDeleteId(null); }} style={{ ...sidebarStyles.boxBtn, background: "var(--cp-destructive)", color: "#fff" }}>Delete</button>
          <button className="sidebar-field-btn" autoFocus onClick={cancel} style={{ ...sidebarStyles.boxBtn, background: "transparent", color: "var(--cp-text-secondary)" }}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      className={isMobileSheet ? "sidebar-row" : undefined}
      style={{
        display: "flex", alignItems: "center", gap: 8,
        padding: "7px 8px", borderRadius: 6, cursor: "pointer",
        background: dragOver ? "var(--cp-pick)" : isActive ? "var(--cp-select)" : "transparent",
        transition: "background .12s, transform .15s ease",
        position: "relative",
        ...(dragOver ? { transform: "scale(1.03)", outline: "2px solid var(--cp-drag-insert)", outlineOffset: -2, animation: "dropGlow .8s ease infinite" } : {}),
      }}
      onClick={() => setActiveCollectionId(c.id)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <Popover.Root open={iconPickerId === c.id} onOpenChange={(open) => { if (!open) setIconPickerId(null); }}>
        <Popover.Trigger
          render={<span />}
          nativeButton={false}
          className="ui-tip tap-area"
          data-tip="Change icon"
          aria-label="Change icon"
          style={{ display: "flex", alignItems: "center", flexShrink: 0, cursor: "pointer" }}
          onClick={e => { e.stopPropagation(); setIconPickerId(prev => prev === c.id ? null : c.id); }}
        >
          {createElement(icon, { size: 14, strokeWidth: 1.5, color: isActive ? "var(--cp-select-text)" : "var(--cp-text-muted)" })}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner side="top" align="start" sideOffset={6} style={{ zIndex: popupZ }}>
            <Popover.Popup style={{
              background: "var(--cp-bg-card)", border: "1px solid var(--cp-border)", borderRadius: 6,
              boxShadow: "var(--cp-shadow-md)", padding: 8,
              display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 2,
              width: 180, animation: "slideD .12s ease",
            }}>
              <IconPickerGrid
                current={c.icon || "FolderOpen"}
                onSelect={iconName => updateCollectionIcon(c.id, iconName)}
                onClose={() => setIconPickerId(null)}
              />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <span style={{
        flex: 1, fontSize: 13, color: isActive ? "var(--cp-select-text)" : "var(--cp-text-secondary)",
        fontWeight: isActive ? 500 : 400,
        overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
      }}>
        {c.name}
      </span>
      {/* Count — always in the same spot */}
      <span className="coll-count" style={{
        fontSize: 11, color: "var(--cp-text-muted)", flexShrink: 0, minWidth: 20, textAlign: "right",
        opacity: hovered && !isMobileSheet ? 0 : 1, transition: "opacity .1s",
      }}>
        {count}
      </span>
      {/* Always there in the mobile sheet; in the sidebar, only on touch tablets */}
      <span className={isMobileSheet ? undefined : "coll-menu"}>
        <CollectionMenu name={c.name} onExport={exportCsv} onRename={startRename} onDelete={askDelete} zIndex={popupZ} />
      </span>
      {/* Edit/delete overlay — appears on hover in same position as count */}
      {!isMobileSheet && <div className="coll-hover" style={{
        position: "absolute", right: 0, top: 0, bottom: 0,
        display: "flex", alignItems: "center", gap: 2,
        paddingLeft: 12, paddingRight: 6,
        background: dragOver || isActive ? "inherit" : "var(--cp-bg)",
        opacity: hovered ? 1 : 0, pointerEvents: hovered ? "auto" : "none",
        transition: "opacity .1s",
      }}>
        {exportCsv && (
          <button
            className="ui-tip ui-tip-left"
            data-tip="Export as CSV"
            aria-label={`Export ${c.name} as CSV`}
            onClick={e => { e.stopPropagation(); exportCsv(); }}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--cp-text-muted)", padding: 2 }}
          >
            <Download size={12} strokeWidth={1.5} />
          </button>
        )}
        <button
          className="ui-tip ui-tip-left"
          data-tip="Rename"
          aria-label="Rename collection"
          onClick={e => { e.stopPropagation(); startRename(); }}
          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--cp-text-muted)", padding: 2 }}
        >
          <Pencil size={12} strokeWidth={1.5} />
        </button>
        <button
          className="ui-tip ui-tip-left"
          data-tip="Delete"
          aria-label="Delete collection"
          onClick={e => { e.stopPropagation(); askDelete(); }}
          style={{ background: "none", border: "none", cursor: "pointer", color: "var(--cp-text-muted)", padding: 2 }}
        >
          <Trash2 size={12} strokeWidth={1.5} />
        </button>
      </div>}
    </div>
  );
}

// ── Collapsed icon with drop target ──
function CollapsedDropTarget({ c, isActive, setActiveCollectionId, Icon }) {
  const { setNodeRef, isOver: dragOver } = useDroppable({ id: `collection:${c.id}` });
  return (
    <button
      ref={setNodeRef}
      className="ui-tip ui-tip-right"
      data-tip={c.name}
      aria-label={c.name}
      onClick={() => setActiveCollectionId(c.id)}
      style={{
        background: dragOver ? "var(--cp-pick)" : isActive ? "var(--cp-select)" : "none",
        border: "none", cursor: "pointer",
        color: isActive ? "var(--cp-select-text)" : "var(--cp-text-muted)",
        padding: 6, borderRadius: 6,
        transition: "transform .15s ease",
        ...(dragOver ? { transform: "scale(1.1)", outline: "2px solid var(--cp-drag-insert)", outlineOffset: -2, animation: "dropGlow .8s ease infinite" } : {}),
      }}
    >
      <Icon size={16} strokeWidth={1.5} />
    </button>
  );
}

export default function CollectionsSidebar({
  collections,
  activeCollectionId,
  setActiveCollectionId,
  createCollection,
  deleteCollection,
  renameCollection,
  updateCollectionIcon,
  quoteCounts,
  totalQuotes,
  collapsed,
  setCollapsed,
  onAutoGroup,
  onFindDupes,
  toolbarHeight = 44,
  isMobileSheet = false,
  onExportCollection,
}) {
  const [newName, setNewName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [renameError, setRenameError] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [iconPickerId, setIconPickerId] = useState(null);
  const inputRef = useRef(null);
  const [isSmartGrouping, setIsSmartGrouping] = useState(false);
  const [smartTheme, setSmartTheme] = useState("");
  const [smartGroupLoading, setSmartGroupLoading] = useState(false);
  const [smartGroupError, setSmartGroupError] = useState(null);
  const smartInputRef = useRef(null);
  const smartAbortRef = useRef(null);
  const createWrapRef = useRef(null);
  const smartWrapRef = useRef(null);

  useEffect(() => {
    if (isCreating && inputRef.current) inputRef.current.focus();
  }, [isCreating]);

  useEffect(() => {
    if (isSmartGrouping && smartInputRef.current) smartInputRef.current.focus();
  }, [isSmartGrouping]);

  // Close input fields on outside click
  useEffect(() => {
    const handler = (e) => {
      if (isCreating && createWrapRef.current && !createWrapRef.current.contains(e.target)) {
        setIsCreating(false); setNewName(""); setCreateError(null);
      }
      if (isSmartGrouping && !smartGroupLoading && smartWrapRef.current && !smartWrapRef.current.contains(e.target)) {
        setIsSmartGrouping(false); setSmartTheme(""); setSmartGroupError(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isCreating, isSmartGrouping, smartGroupLoading]);

  // Reset input fields when sidebar collapses. Uses the setState-during-render
  // pattern (keyed on prevCollapsed) instead of a setState-in-effect to avoid a
  // cascading re-render and keep the component React Compiler-compatible.
  const [prevCollapsed, setPrevCollapsed] = useState(collapsed);
  if (prevCollapsed !== collapsed) {
    setPrevCollapsed(collapsed);
    if (collapsed) {
      setIsCreating(false); setNewName(""); setCreateError(null);
      setIsSmartGrouping(false); setSmartTheme(""); setSmartGroupError(null);
    }
  }

  // Leaving mid-search (closing the mobile sheet, say) shouldn't make a collection later
  useEffect(() => () => smartAbortRef.current?.abort(), []);

  const handleSmartGroup = async () => {
    const theme = smartTheme.trim();
    if (!theme || !onAutoGroup) return;
    const controller = new AbortController();
    smartAbortRef.current = controller;
    setSmartGroupLoading(true);
    setSmartGroupError(null);
    try {
      await onAutoGroup(theme, controller.signal);
      setSmartTheme("");
      setIsSmartGrouping(false);
    } catch (err) {
      if (!controller.signal.aborted) setSmartGroupError(err.message || "Couldn’t group your quotes. Try again.");
    } finally {
      setSmartGroupLoading(false);
    }
  };

  const handleCreate = () => {
    const result = createCollection(newName);
    if (result?.error) {
      setCreateError(nameError(result));
      return;
    }
    if (result) {
      setNewName("");
      setIsCreating(false);
      setCreateError(null);
    }
  };

  const stopRenaming = () => { setEditingId(null); setEditName(""); setRenameError(null); };

  const handleRename = (id) => {
    const result = renameCollection(id, editName);
    if (result?.error) {
      setRenameError(nameError(result));
      return;
    }
    stopRenaming();
  };

  if (collapsed && !isMobileSheet) {
    return (
      <motion.div
        key="collapsed"
        className="sidebar-rail"
        initial={{ width: 220, opacity: 0 }}
        animate={{ width: 48, opacity: 1, transition: { width: { type: "spring", stiffness: 400, damping: 30 }, opacity: { duration: 0.15, delay: 0.1 } } }}
        style={{
          flexShrink: 0, paddingRight: 8,
          display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 12, gap: 8,
          position: "sticky", top: toolbarHeight, alignSelf: "flex-start",
          overflow: "hidden",
        }}
      >
        <button
          className="ui-tip ui-tip-right"
          data-tip="Expand sidebar"
          onClick={() => setCollapsed(false)}
          aria-expanded={false}
          aria-label="Expand sidebar"
          style={{
            background: "none", border: "none", cursor: "pointer",
            color: "var(--cp-text-muted)", padding: 4, borderRadius: 4,
          }}
        >
          <ChevronRight size={16} strokeWidth={2} />
        </button>
        {/* Collapsed entry count badge */}
        <div
          className="ui-tip ui-tip-right"
          data-tip={pluralize(totalQuotes, "quote")}
          style={{
            fontSize: 10, fontWeight: 700, color: "var(--cp-text-muted)",
            background: "var(--cp-bg-tab)", borderRadius: 4, padding: "2px 5px",
            lineHeight: 1.2, textAlign: "center", cursor: "default",
          }}
        >
          <AnimatedNumber value={totalQuotes} />
        </div>
        <button
          className="ui-tip ui-tip-right"
          data-tip="All quotes"
          aria-label="All quotes"
          onClick={() => setActiveCollectionId(null)}
          style={{
            background: activeCollectionId === null ? "var(--cp-select)" : "none",
            border: "none", cursor: "pointer",
            color: activeCollectionId === null ? "var(--cp-select-text)" : "var(--cp-text-muted)",
            padding: 6, borderRadius: 6,
          }}
        >
          <Library size={16} strokeWidth={1.5} />
        </button>
        {collections.map(c => {
          const Icon = getIcon(c.icon);
          return (
            <CollapsedDropTarget key={c.id} c={c} isActive={activeCollectionId === c.id} setActiveCollectionId={setActiveCollectionId} Icon={Icon} />
          );
        })}
      </motion.div>
    );
  }

  const expandedStyle = isMobileSheet
    ? { display: "flex", flexDirection: "column", fontFamily: FONT_SANS, width: "100%" }
    : {
        flexShrink: 0, padding: "0 12px 0 4px",
        display: "flex", flexDirection: "column",
        fontFamily: FONT_SANS,
        overflow: "visible",
        position: "sticky", top: toolbarHeight, alignSelf: "flex-start",
      };

  return (
    <motion.div
      key="expanded"
      className={isMobileSheet ? "coll-sheet" : undefined}
      initial={isMobileSheet ? false : { width: 48, opacity: 0 }}
      animate={isMobileSheet ? { opacity: 1 } : { width: 220, opacity: 1, transition: { width: { type: "spring", stiffness: 400, damping: 30 }, opacity: { duration: 0.15, delay: 0.05 } } }}
      style={expandedStyle}
    >
      {/* Header — label, new-collection button, collapse */}
      <div style={sidebarStyles.sidebarHead}>
        <span style={sidebarStyles.sidebarLabel}>Collections</span>
        <span style={{ display: "flex", alignItems: "center", gap: 2 }}>
          <button
            className="ui-tip ui-tip-below sidebar-icon-btn"
            data-tip="New collection"
            aria-label="New collection"
            onClick={() => setIsCreating(true)}
            style={sidebarStyles.sidebarIconBtn}
          >
            <Plus size={14} strokeWidth={2} />
          </button>
          {!isMobileSheet && (
          <button
            className="ui-tip ui-tip-below sidebar-icon-btn"
            data-tip="Collapse sidebar"
            onClick={() => setCollapsed(true)}
            aria-expanded={true}
            aria-label="Collapse sidebar"
            style={sidebarStyles.sidebarIconBtn}
          >
            <ChevronLeft size={14} strokeWidth={2} />
          </button>
          )}
        </span>
      </div>

      {/* New collection name input — opened from the + button */}
      {isCreating && (
      <div ref={createWrapRef} style={{ padding: "0 8px 6px 0" }}>
        {(
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <div style={{ ...sidebarStyles.field, ...(createError ? { borderColor: "var(--cp-danger)" } : {}) }}>
              <input
                ref={inputRef}
                value={newName}
                onChange={e => { setNewName(e.target.value); setCreateError(null); }}
                onKeyDown={e => { if (e.key === "Enter") handleCreate(); if (e.key === "Escape") { setIsCreating(false); setNewName(""); setCreateError(null); } }}
                aria-label="Collection name"
                placeholder="Collection name…"
                enterKeyHint="done"
                style={sidebarStyles.fieldInput}
                autoFocus
              />
              <button
                onClick={handleCreate}
                className="sidebar-field-btn"
                style={sidebarStyles.fieldBtn}
              >
                Add
              </button>
            </div>
            {createError && (
              <span style={{ fontSize: 11, color: "var(--cp-danger)", paddingLeft: 2 }}>{createError}</span>
            )}
          </div>
        )}
      </div>
      )}

      {/* All Quotes */}
      <div style={{ padding: "2px 8px 2px 0" }}>
        <button
          className={isMobileSheet ? "sidebar-row" : undefined}
          onClick={() => setActiveCollectionId(null)}
          style={{
            display: "flex", alignItems: "center", gap: 8, width: "100%",
            padding: "7px 8px", border: "none", borderRadius: 6,
            background: activeCollectionId === null ? "var(--cp-select)" : "transparent",
            color: activeCollectionId === null ? "var(--cp-text)" : "var(--cp-text-secondary)",
            cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: activeCollectionId === null ? 500 : 400,
            textAlign: "left", transition: "background .12s",
          }}
        >
          <Library size={14} strokeWidth={1.5} style={{ flexShrink: 0, color: activeCollectionId === null ? "var(--cp-select-text)" : "var(--cp-text-muted)" }} />
          <span style={{ flex: 1 }}>All quotes</span>
          <span style={{ fontSize: 11, color: "var(--cp-text-muted)", minWidth: 20, textAlign: "right" }}><AnimatedNumber value={totalQuotes} /></span>
        </button>
      </div>

      {/* Empty state when no collections exist */}
      {collections.length === 0 && (
        <div style={{
          padding: "16px 12px", textAlign: "center",
          color: "var(--cp-text-faint)", fontSize: 12, lineHeight: 1.5,
        }}>
          <Bookmark size={20} strokeWidth={1.2} style={{ margin: "0 auto 8px", display: "block", opacity: 0.5 }} />
          <span>Group quotes into collections to keep things organized</span>
        </div>
      )}

      {/* Collections list — overflow:visible when short so row tooltips can escape; clips only when scrollable */}
      {collections.length > 0 && (
      <div style={{
        padding: "0 8px 8px 0",
        overflowX: collections.length > 12 ? "hidden" : "visible",
        overflowY: collections.length > 12 ? "auto" : "visible",
        maxHeight: collections.length > 12 ? 420 : "none",
      }}>
        {collections.map((c, i) => (
          <motion.div
            key={c.id}
            initial={isMobileSheet ? false : { opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: Math.min(i * 0.03, 0.3), duration: 0.2, ease: "easeOut" }}
          >
            <CollectionRow
              c={c}
              isActive={activeCollectionId === c.id}
              isEditing={editingId === c.id}
              editName={editName}
              setEditName={setEditName}
              handleRename={handleRename}
              renameError={renameError}
              stopRenaming={stopRenaming}
              setEditingId={setEditingId}
              confirmDeleteId={confirmDeleteId}
              setConfirmDeleteId={setConfirmDeleteId}
              deleteCollection={deleteCollection}
              setActiveCollectionId={setActiveCollectionId}
              iconPickerId={iconPickerId}
              setIconPickerId={setIconPickerId}
              updateCollectionIcon={updateCollectionIcon}
              quoteCounts={quoteCounts}
              onExportCollection={onExportCollection}
              isMobileSheet={isMobileSheet}
            />
          </motion.div>
        ))}
      </div>
      )}

      {/* Tools */}
      {(onAutoGroup || onFindDupes) && (
        <>
          <div style={sidebarStyles.sidebarDivider} />
          <span style={{ ...sidebarStyles.sidebarLabel, padding: "0 8px 6px" }}>Tools</span>
        {/* Smart Group — AI auto-collection */}
        {onAutoGroup && (
          <div ref={smartWrapRef} style={{ padding: "0 8px 2px 0" }}>
            {isSmartGrouping ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <div style={{ ...sidebarStyles.field, ...(smartGroupError ? { borderColor: "var(--cp-danger)" } : {}), opacity: smartGroupLoading ? 0.6 : 1 }}>
                  <input
                    ref={smartInputRef}
                    value={smartTheme}
                    onChange={e => { setSmartTheme(e.target.value); setSmartGroupError(null); }}
                    onKeyDown={e => {
                      if (e.key === "Enter" && !smartGroupLoading) handleSmartGroup();
                      if (e.key === "Escape") { setIsSmartGrouping(false); setSmartTheme(""); setSmartGroupError(null); }
                    }}
                    aria-label="Theme"
                    placeholder="A theme, like love"
                    enterKeyHint="go"
                    disabled={smartGroupLoading}
                    style={sidebarStyles.fieldInput}
                  />
                  <button
                    onClick={handleSmartGroup}
                    disabled={smartGroupLoading || !smartTheme.trim()}
                    className="sidebar-field-btn"
                    style={{ ...sidebarStyles.fieldBtn, minWidth: 48, cursor: smartGroupLoading ? "wait" : "pointer", opacity: smartTheme.trim() ? 1 : 0.5 }}
                  >
                    {smartGroupLoading ? <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> : "Group"}
                  </button>
                </div>
                {!smartGroupError && (
                  <span role="status" style={sidebarStyles.fieldHint}>
                    {smartGroupLoading
                      ? <>Looking through your quotes… <button type="button" onClick={() => smartAbortRef.current?.abort()} style={sidebarStyles.hintBtn}>Cancel</button></>
                      : `AI finds quotes that fit and puts them in a new collection${smartTheme.trim() ? ` called “${capitalize(smartTheme.trim())}”` : ""}.`}
                  </span>
                )}
                {smartGroupError && (
                  <span role="alert" style={{ fontSize: 11, lineHeight: 1.4, color: "var(--cp-danger)", paddingLeft: 2 }}>{smartGroupError}</span>
                )}
              </div>
            ) : (
              <button
                className="sidebar-row"
                onClick={() => setIsSmartGrouping(true)}
                style={sidebarStyles.sidebarToolBtn}
              >
                <Shapes size={14} strokeWidth={1.75} style={sidebarStyles.sidebarToolIcon} /> Smart group
              </button>
            )}
          </div>
        )}
          {onFindDupes && (
            <div style={{ padding: "0 8px 2px 0" }}>
              <button className="sidebar-row" style={sidebarStyles.sidebarToolBtn} onClick={onFindDupes}>
                <Copy size={14} strokeWidth={1.75} style={sidebarStyles.sidebarToolIcon} /> Find duplicates
              </button>
            </div>
          )}
        </>
      )}

    </motion.div>
  );
}
