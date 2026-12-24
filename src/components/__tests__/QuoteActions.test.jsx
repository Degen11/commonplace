// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import { OverflowMenu } from "../QuoteActions";

// Copy resets its label on a timer that outlives the test. Fake timers keep it
// from firing after jsdom is gone ("window is not defined").
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const q = { id: "q1", text: "T", source: "S", category: "Book", favorite: false };
const renderMenu = (onCopy, props = {}) => render(
  <OverflowMenu q={q} isOpen onToggle={vi.fn()} {...props}
    actionProps={{ reidentifying: new Set(), collections: [], onCopy, onShareImage: vi.fn(), onFav: vi.fn(), onReidentify: vi.fn(), onDelete: vi.fn() }} />
);

describe("OverflowMenu", () => {
  it("says Copied once the clipboard took the text", async () => {
    renderMenu(() => Promise.resolve(true));
    await act(async () => { fireEvent.click(screen.getByText("Copy")); });
    expect(screen.getByText("Copied")).toBeDefined();
    act(() => { vi.runAllTimers(); });
    expect(screen.getByText("Copy")).toBeDefined();
  });

  it("doesn't say Copied when the copy failed", async () => {
    renderMenu(() => Promise.resolve(false));
    await act(async () => { fireEvent.click(screen.getByText("Copy")); });
    expect(screen.queryByText("Copied")).toBeNull();
  });

  it("offers Favorite only where asked, and Re-identify and Delete everywhere", () => {
    renderMenu(vi.fn());
    expect(screen.queryByText("Favorite")).toBeNull();
    cleanup();
    renderMenu(vi.fn(), { showFavorite: true });
    for (const label of ["Favorite", "Re-identify", "Delete"]) expect(screen.getByText(label)).toBeDefined();
  });
});

describe("OverflowMenu collections", () => {
  it("ticks the collections a quote is in, and a click adds or removes it", () => {
    const onAddToCollection = vi.fn(), onRemoveFromCollection = vi.fn();
    render(<OverflowMenu q={q} isOpen onToggle={vi.fn()} actionProps={{
      reidentifying: new Set(), onAddToCollection, onRemoveFromCollection,
      collections: [{ id: "c1", name: "Mornings", quoteIds: ["q1"] }, { id: "c2", name: "Films", quoteIds: [] }],
    }} />);
    expect(screen.getByText("In 1")).toBeDefined();
    fireEvent.click(screen.getByText("Collections"));

    const [mornings, films] = screen.getAllByRole("menuitemcheckbox");
    expect([mornings, films].map(x => x.getAttribute("aria-checked"))).toEqual(["true", "false"]);
    fireEvent.click(films);
    expect(onAddToCollection).toHaveBeenCalledWith("c2", ["q1"]);
    fireEvent.click(mornings);
    expect(onRemoveFromCollection).toHaveBeenCalledWith("c1", ["q1"]);
  });
});
