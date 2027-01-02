import { useEffect } from "react";
import useLatestRef from "./useLatestRef";

/**
 * Keyboard shortcuts for the results phase.
 * Extracted from App.jsx to reduce the god-component's complexity.
 *
 * All state is read via a ref to avoid re-registering the listener
 * on every state change.
 */
export default function useKeyboardShortcuts({
  phase,
  search, editingId, inlineEdit,
  selected, setSelected,
  confirmClear, setConfirmClear,
  confirmBulkDel, setConfirmBulkDel,
  showExport, setShowExport,
  showSort, setShowSort,
  showShortcuts, setShowShortcuts,
  showStats, showAddMore,
  showQuickInput, setShowQuickInput,
  reviewOpen,
  selAll,
  visible, filtered, hasMore, loadMore,
  onFav, handleDelete, onBulkDelete,
  setEditingId, setSearch,
  lastSelectedIndex,
}) {
  // Pack all readable state into a single ref — avoids re-registering the
  // keydown listener on every state change while keeping reads fresh.
  const stateRef = useLatestRef({
    phase, search, editingId, inlineEdit,
    selected, confirmClear, confirmBulkDel,
    showExport, showSort, showShortcuts, showStats, showAddMore, showQuickInput,
    reviewOpen, selAll, visible, filtered, hasMore, loadMore, onFav, handleDelete, onBulkDelete,
  });

  useEffect(() => {
    const handler = (e) => {
      if (e.target.matches?.("input, textarea, select")) return;
      const s = stateRef.current;

      // The review dialog has its own keys, including Escape
      if (s.reviewOpen) return;

      // Block all shortcuts except Escape when not in results phase
      if (s.phase !== "results" && e.key !== "Escape") return;

      // Any other dialog on top (sharing, sync, duplicates, the walkthrough)
      // closes itself on Escape, and what's behind it shouldn't react to keys
      const knownDialog = s.showShortcuts || s.confirmClear || s.confirmBulkDel;
      if (!knownDialog && document.querySelector('[role="dialog"], [role="alertdialog"]')) return;

      // Block navigation/action shortcuts when modals or inline edits are active
      const modalOpen = s.showShortcuts || s.showStats || s.showAddMore || s.confirmClear || s.confirmBulkDel || s.showExport || s.showSort;
      const isEditing = s.editingId || s.inlineEdit;

      if (e.key === "Escape") {
        if (s.showQuickInput) { setShowQuickInput(false); return; }
        if (s.confirmClear) { setConfirmClear(false); return; }
        if (s.confirmBulkDel) { setConfirmBulkDel(false); return; }
        if (s.showExport) { setShowExport(false); return; }
        if (s.showSort) { setShowSort(false); return; }
        if (s.selected.size > 0) {
          setSelected(new Set());
          lastSelectedIndex.current = null;
          return;
        }
        if (s.editingId) {
          setEditingId(null);
          return;
        }
        if (s.search) {
          setSearch("");
          return;
        }
      }

      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "a") {
        if (modalOpen || isEditing) return;
        e.preventDefault();
        s.selAll();
        return;
      }

      // Everything below is a plain key. Ctrl+D is "bookmark this page" and
      // Ctrl+F is "find", not ours to act on.
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "?") {
        setShowShortcuts(prev => !prev);
        return;
      }

      // Skip action/navigation shortcuts when modals or editing are active
      if (modalOpen || isEditing) return;

      if (e.key === "n") {
        e.preventDefault();
        setShowQuickInput(true);
        return;
      }

      if (e.key === "/") {
        e.preventDefault();
        const searchInput = document.querySelector("[data-search-input]");
        // The search box collapses to an icon when empty — the input isn't mounted.
        // Ask the toolbar to open it; ToolbarSection's focus effect then focuses it.
        if (searchInput) searchInput.focus();
        else window.dispatchEvent(new CustomEvent("cp:focus-search"));
        return;
      }

      if (e.key === "j" || e.key === "k") {
        const list = s.visible;
        if (!list || list.length === 0) return;
        let curIdx = -1;
        if (s.selected.size > 0) {
          const lastId = [...s.selected].pop();
          curIdx = list.findIndex(q => q.id === lastId);
        }
        let nextIdx = e.key === "j" ? curIdx + 1 : curIdx - 1;
        // Load more items when navigating past the current page
        if (e.key === "j" && nextIdx >= list.length && s.hasMore) {
          s.loadMore();
          // Select from the full filtered list — the item will render after loadMore
          const fullIdx = s.filtered.findIndex(q => q.id === list[list.length - 1]?.id);
          const nextItem = s.filtered[fullIdx + 1];
          if (nextItem) {
            setSelected(new Set([nextItem.id]));
            requestAnimationFrame(() => {
              const el = document.querySelector(`[data-id="${nextItem.id}"]`);
              if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
            });
          }
          return;
        }
        nextIdx = Math.max(0, Math.min(nextIdx, list.length - 1));
        setSelected(new Set([list[nextIdx].id]));
        const el = document.querySelector(`[data-id="${list[nextIdx].id}"]`);
        if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
        return;
      }

      if (e.key === "f") {
        if (s.selected.size === 0 || e.repeat) return;
        for (const id of s.selected) s.onFav(id);
        return;
      }

      if (e.key === "d" || e.key === "Delete" || e.key === "Backspace") {
        if (s.selected.size === 0) return;
        e.preventDefault();
        if (e.repeat) return;
        if (s.selected.size === 1) {
          s.handleDelete([...s.selected][0]);
        } else {
          s.onBulkDelete();
        }
        return;
      }
    };

    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [stateRef, setEditingId, setSelected, setSearch,
      setConfirmBulkDel, setConfirmClear, setShowExport, setShowSort,
      setShowShortcuts, setShowQuickInput, lastSelectedIndex]);
}
