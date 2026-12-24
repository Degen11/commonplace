// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";

// Drive dnd-kit's per-item state for the card under test
const dnd = vi.hoisted(() => ({ isOver: false, activeId: null, draggingId: null }));
vi.mock("@dnd-kit/sortable", () => ({
  useSortable: ({ id }) => ({
    attributes: {}, listeners: {}, setNodeRef: () => {},
    isDragging: id === dnd.draggingId,
    isOver: dnd.isOver,
    active: dnd.activeId ? { id: dnd.activeId } : null,
  }),
}));

import CardItem from "../CardItem";
import { DEFAULT_CATEGORIES, getCatColor } from "../../data/constants";

const q = { id: "a", text: "A quote worth keeping", source: "Someone - Somewhere", category: "Book", confidence: "high", favorite: false };

function renderCard(props = {}) {
  const noop = vi.fn();
  const { container } = render(
    <CardItem
      q={q} col={getCatColor("Book", [])} isSel={false} isEd={false} needsAtt={false}
      showConfidence sortBy="default" isMobile={false}
      isInlineEditing={false} inlineEditField={null} isSavedPulse={false} savedPulseField={null}
      allCats={DEFAULT_CATEGORIES} customCats={[]}
      actionProps={{ onCopy: noop, onShareImage: noop, onFav: noop, onDelete: noop, onReidentify: noop, reidentifying: new Set() }}
      toggleSel={noop} startEditing={noop} startInlineEdit={noop}
      saveEdit={noop} saveInlineField={noop} setInlineEdit={noop} setEditingId={noop}
      isDeleting={false} searchTerm=""
      {...props}
    />,
  );
  return container.querySelector(".qcard");
}

beforeEach(() => { dnd.isOver = false; dnd.activeId = null; dnd.draggingId = null; });
afterEach(cleanup);

describe("CardItem drop-target highlight", () => {
  it("highlights when another card is dragged over it", () => {
    dnd.isOver = true; dnd.activeId = "b";
    expect(renderCard().style.boxShadow).toContain("inset");
  });

  it("doesn't highlight when nothing is dragged over it", () => {
    dnd.activeId = "b";
    expect(renderCard().style.boxShadow).toBe("");
  });

  it("doesn't highlight the card being dragged over its own slot", () => {
    dnd.isOver = true; dnd.activeId = "a"; dnd.draggingId = "a";
    expect(renderCard().style.boxShadow).toBe("");
  });
});

describe("CardItem touch gestures on mobile", () => {
  const at = (x, y = 100) => ({ identifier: 1, clientX: x, clientY: y });
  const start = (el, t) => fireEvent.touchStart(el, { touches: [t], targetTouches: [t], changedTouches: [t] });
  const move = (el, t) => fireEvent.touchMove(el, { touches: [t], targetTouches: [t], changedTouches: [t] });
  const end = (el, t) => fireEvent.touchEnd(el, { touches: [], targetTouches: [], changedTouches: [t] });
  const hold = (ms = 500) => act(() => { vi.advanceTimersByTime(ms); });
  const actions = () => ({ onCopy: vi.fn(), onShareImage: vi.fn(), onFav: vi.fn(), onDelete: vi.fn(), onReidentify: vi.fn(), reidentifying: new Set() });

  beforeEach(() => {
    vi.useFakeTimers();
    // The edit form's textarea measures itself; jsdom has no ResizeObserver
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("selects the card on a long press, and the click that follows does nothing else", () => {
    const toggleSel = vi.fn();
    const startInlineEdit = vi.fn();
    const card = renderCard({ isMobile: true, toggleSel, startInlineEdit });
    start(card, at(100));
    hold();
    end(card, at(100));
    expect(toggleSel).toHaveBeenCalledExactlyOnceWith("a");

    fireEvent.click(card.querySelector(".inline-cat"));
    expect(startInlineEdit).not.toHaveBeenCalled();
  });

  it("still deletes on swipe left and favorites on swipe right, without selecting", () => {
    for (const [dx, name] of [[-160, "onDelete"], [160, "onFav"]]) {
      const actionProps = actions();
      const toggleSel = vi.fn();
      const card = renderCard({ isMobile: true, toggleSel, actionProps });
      start(card, at(200));
      move(card, at(200 + dx / 2));
      move(card, at(200 + dx));
      end(card, at(200 + dx));
      hold();
      expect(actionProps[name]).toHaveBeenCalledExactlyOnceWith("a");
      expect(toggleSel).not.toHaveBeenCalled();
      cleanup();
    }
  });

  it("doesn't select when the touch turns into a scroll", () => {
    const toggleSel = vi.fn();
    const card = renderCard({ isMobile: true, toggleSel });
    start(card, at(100, 100));
    move(card, at(100, 140));
    hold();
    expect(toggleSel).not.toHaveBeenCalled();

    // The browser can take the touch over for scrolling before we see it move
    start(card, at(100, 100));
    fireEvent.touchCancel(card, { touches: [], targetTouches: [], changedTouches: [at(100, 100)] });
    hold();
    expect(toggleSel).not.toHaveBeenCalled();
  });

  it("leaves long presses alone while the card is being edited", () => {
    const toggleSel = vi.fn();
    const card = renderCard({ isMobile: true, isEd: true, toggleSel });
    start(card, at(100));
    hold();
    expect(toggleSel).not.toHaveBeenCalled();
  });
});

describe("CardItem editing on mobile", () => {
  beforeEach(() => vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }));
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the quote in the card while the editor is open in a sheet, so the list doesn't jump", () => {
    const card = renderCard({ isMobile: true, isEd: true });
    expect(card.textContent).toContain("A quote worth keeping");
    expect(card.querySelector("textarea")).toBeNull();
    expect(document.querySelector(".react-modal-sheet-container textarea")).toBeTruthy();
  });

  it("picks a category from a sheet instead of a menu hanging off the card", () => {
    const saveInlineField = vi.fn();
    const card = renderCard({ isMobile: true, isInlineEditing: true, inlineEditField: "category", saveInlineField });
    const sheet = document.querySelector(".react-modal-sheet-container");
    const option = [...sheet.querySelectorAll("button")].find(b => b.textContent.trim() === "Film");
    expect(card.contains(option)).toBe(false);
    fireEvent.click(option);
    expect(saveInlineField).toHaveBeenCalledWith("a", "category", "Film");
  });
});
