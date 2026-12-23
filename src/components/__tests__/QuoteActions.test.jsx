// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import { OverflowMenu } from "../QuoteActions";

afterEach(cleanup);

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
