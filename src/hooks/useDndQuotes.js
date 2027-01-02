import { useState, useRef } from "react";
import { PointerSensor, KeyboardSensor, useSensor, useSensors, pointerWithin, closestCenter } from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { pluralize } from "../utils/helpers";

/**
 * Encapsulates all drag-and-drop state and handlers for quote reordering
 * and drag-to-collection. Used by ResultsPhase.
 *
 * Deliberately holds no per-frame state. Which item the pointer is over is
 * read by each item from its own useSortable() (`isOver`), so a drag only
 * re-renders the sortable items dnd-kit updates, never ResultsPhase and the
 * whole list. activeDragId changes twice per drag (start and end).
 */
export default function useDndQuotes({ selected, collections, addToCollection, removeFromCollection, showToast, setQuotes }) {
  const pointerSensor = useSensor(PointerSensor, { activationConstraint: { distance: 8 } });
  const keyboardSensor = useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates });
  const sensors = useSensors(pointerSensor, keyboardSensor);

  const [activeDragId, setActiveDragId] = useState(null);
  const dndReorderRef = useRef(false);

  const collisionDetection = (args) => {
    const pointerHits = pointerWithin(args);
    const collectionHit = pointerHits.find(c => typeof c.id === "string" && c.id.startsWith("collection:"));
    if (collectionHit) return [collectionHit];
    return closestCenter(args);
  };

  const handleDndStart = ({ active }) => {
    setActiveDragId(active.id);
  };

  const anchorToCursor = ({ transform, activatorEvent, activeNodeRect }) => {
    if (!activatorEvent || !activeNodeRect) return transform;
    const offsetX = activatorEvent.clientX - activeNodeRect.left;
    const offsetY = activatorEvent.clientY - activeNodeRect.top;
    return { ...transform, x: transform.x + offsetX - 20, y: transform.y + offsetY - 16 };
  };

  const handleDndEnd = ({ active, over }) => {
    setActiveDragId(null);
    if (!over || active.id === over.id) return;

    // Drop onto a collection
    if (typeof over.id === "string" && over.id.startsWith("collection:")) {
      const collectionId = over.id.replace("collection:", "");
      const ids = selected.has(active.id) && selected.size > 1
        ? [...selected]
        : [active.id];
      const { added, skipped, addedIds } = addToCollection(collectionId, ids);
      const col = collections.find(c => c.id === collectionId);
      if (col) {
        const name = col.name;
        const msg = skipped > 0 && added === 0
          ? `${pluralize(skipped, "quote")} already in "${name}"`
          : skipped > 0
            ? `${pluralize(skipped, "quote")} already in "${name}", ${added} added`
            : `Added ${pluralize(added, "quote")} to "${name}"`;
        showToast(msg, added > 0 ? "Undo" : undefined, added > 0 ? () => removeFromCollection(collectionId, addedIds) : undefined, "success");
      }
      return;
    }

    // Sortable reorder — signal to TableView to skip the list-shuffle animation
    dndReorderRef.current = true;
    setQuotes(prev => {
      const oldIndex = prev.findIndex(q => q.id === active.id);
      const newIndex = prev.findIndex(q => q.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  return {
    sensors,
    activeDragId,
    collisionDetection,
    handleDndStart,
    handleDndEnd,
    anchorToCursor,
    dndReorderRef,
  };
}
