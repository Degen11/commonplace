// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import ExportDropdown from "../ExportDropdown";

afterEach(cleanup);

const quotes = ["a", "b", "c"].map(id => ({ id, text: `Quote ${id}`, source: "Seneca", category: "Book" }));
const setup = activeCollection => render(
  <ExportDropdown open onOpenChange={vi.fn()} showToast={vi.fn()} quotes={quotes} filtered={quotes} selected={new Set()} hasActiveFilters={false} collections={[activeCollection].filter(Boolean)} activeCollection={activeCollection} />);
const checked = () => screen.getAllByRole("menuitemradio").map(x => [x.textContent, x.getAttribute("aria-checked")]);

describe("ExportDropdown — what to export", () => {
  it("starts on the open collection and switches to all quotes", () => {
    setup({ id: "c1", name: "Mine", quoteIds: ["a"] });
    expect(checked()).toEqual([["Mine 1", "true"], ["All quotes 3", "false"]]);
    fireEvent.click(screen.getByText("All quotes"));
    expect(checked()).toEqual([["Mine 1", "false"], ["All quotes 3", "true"]]);
  });

  it("starts on all quotes when the collection is empty, and shows no switch outside one", () => {
    setup({ id: "c1", name: "Mine", quoteIds: [] });
    expect(checked()[1]).toEqual(["All quotes 3", "true"]);
    cleanup();
    setup(null);
    expect(screen.queryAllByRole("menuitemradio")).toHaveLength(0);
  });
});
