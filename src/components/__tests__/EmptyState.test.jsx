// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import EmptyState from "../EmptyState";

afterEach(cleanup);

const lib = ["a", "b", "c", "d", "e"].map(id => ({ id, text: `Quote ${id}`, source: "Seneca", category: "Book", favorite: id === "e" }));

describe("EmptyState — empty collection", () => {
  it("offers four quotes, favorites first, and adds the ticked ones", () => {
    const onAddQuotes = vi.fn();
    render(<EmptyState activeCollectionName="Mornings" totalCount={0} libraryQuotes={lib} onAddQuotes={onAddQuotes} catFilter="All" allCats={[]} customCats={[]} />);
    const rows = screen.getAllByRole("checkbox");
    expect(rows).toHaveLength(4);
    expect(rows[0].textContent).toContain("Quote e");
    expect(screen.getByRole("button", { name: "Add quotes" }).disabled).toBe(true);

    fireEvent.click(rows[0]);
    fireEvent.click(rows[1]);
    fireEvent.click(screen.getByRole("button", { name: "Add 2 quotes" }));
    expect(onAddQuotes).toHaveBeenCalledWith(["e", "a"]);
  });
});

describe("EmptyState — empty library", () => {
  it("points at adding quotes, not at filters that aren't on", () => {
    const onAddFirst = vi.fn();
    render(<EmptyState totalCount={0} libraryQuotes={[]} onAddFirst={onAddFirst} catFilter="All" customCats={[]} />);
    expect(screen.getByText("Your library is empty")).toBeTruthy();
    expect(screen.queryByText(/filter/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add quotes" }));
    expect(onAddFirst).toHaveBeenCalledOnce();
  });
});
