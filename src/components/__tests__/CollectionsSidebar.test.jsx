// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import CollectionsSidebar from "../CollectionsSidebar";

afterEach(cleanup);

function setup(props) {
  const fns = {
    setActiveCollectionId: vi.fn(), createCollection: vi.fn(), deleteCollection: vi.fn(),
    renameCollection: vi.fn(), updateCollectionIcon: vi.fn(), setCollapsed: vi.fn(), onAutoGroup: vi.fn(async () => {}),
  };
  render(
    <CollectionsSidebar
      collections={[{ id: "c1", name: "Toasts", quoteIds: ["a", "b"] }]}
      activeCollectionId={null} quoteCounts={{ c1: 2 }} totalQuotes={5} collapsed={false}
      {...fns} {...props}
    />
  );
  return fns;
}

describe("CollectionsSidebar", () => {
  it("renders with no collections yet, as every new visitor sees it", () => {
    setup({ collections: [] });
    expect(screen.getByText(/Group quotes into collections/)).toBeTruthy();
  });

  it("asks before deleting, and says the quotes stay", () => {
    const { deleteCollection } = setup();
    fireEvent.click(screen.getByLabelText("Delete collection"));
    expect(screen.getByText("Delete “Toasts”?")).toBeTruthy();
    expect(screen.getByText("Its 2 quotes stay in All quotes.")).toBeTruthy();
    expect(deleteCollection).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(deleteCollection).toHaveBeenCalledWith("c1");
  });

  it.each([
    ["Cancel", () => fireEvent.click(screen.getByRole("button", { name: "Cancel" }))],
    ["Escape", () => fireEvent.keyDown(document.activeElement, { key: "Escape" })],
  ])("%s backs out of deleting", (_, back) => {
    const { deleteCollection } = setup();
    fireEvent.click(screen.getByLabelText("Delete collection"));
    back();
    expect(screen.queryByText("Delete “Toasts”?")).toBeNull();
    expect(deleteCollection).not.toHaveBeenCalled();
  });

  it("renames with the Save button", () => {
    const { renameCollection } = setup();
    fireEvent.click(screen.getByLabelText("Rename collection"));
    fireEvent.change(screen.getByLabelText("Collection name"), { target: { value: "Speeches" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(renameCollection).toHaveBeenCalledWith("c1", "Speeches");
  });

  it("Smart group names the collection it will create", async () => {
    const { onAutoGroup } = setup();
    fireEvent.click(screen.getByText("Smart group"));
    expect(screen.getByRole("button", { name: "Group" }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Theme"), { target: { value: "courage" } });
    expect(screen.getByText(/called “Courage”/)).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Group" })); });
    expect(onAutoGroup).toHaveBeenCalledWith("courage", expect.objectContaining({ aborted: false }));
  });

  it("smart group can be cancelled while it's looking", async () => {
    const onAutoGroup = vi.fn((_theme, signal) => new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    }));
    setup({ onAutoGroup });
    fireEvent.click(screen.getByText("Smart group"));
    fireEvent.change(screen.getByLabelText("Theme"), { target: { value: "courage" } });
    fireEvent.click(screen.getByRole("button", { name: "Group" }));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Cancel" })); });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Theme").value).toBe("courage");
    expect(screen.getByLabelText("Theme").disabled).toBe(false);
  });

  describe("in the mobile sheet, where nothing can hover", () => {
    const pick = async (props, item) => {
      const fns = setup({ isMobileSheet: true, ...props });
      fireEvent.click(screen.getByRole("button", { name: "More actions for Toasts" }));
      const target = await screen.findByRole("menuitem", { name: item });
      await act(async () => { fireEvent.click(target); });
      expect(fns.setActiveCollectionId).not.toHaveBeenCalled(); // using the menu doesn't open the collection
      return fns;
    };

    it("renames from the menu", async () => {
      const { renameCollection } = await pick({}, "Rename");
      fireEvent.change(screen.getByLabelText("Collection name"), { target: { value: "Speeches" } });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      expect(renameCollection).toHaveBeenCalledWith("c1", "Speeches");
    });

    it("asks before deleting from the menu", async () => {
      const { deleteCollection } = await pick({}, "Delete");
      expect(deleteCollection).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
      expect(deleteCollection).toHaveBeenCalledWith("c1");
    });

    it("exports from the menu", async () => {
      const onExportCollection = vi.fn();
      await pick({ onExportCollection }, "Export as CSV");
      expect(onExportCollection).toHaveBeenCalledWith("c1");
    });
  });
});

describe("CollectionsSidebar — renaming to a name that's taken", () => {
  it("says so and stays open", () => {
    setup({ renameCollection: vi.fn(() => ({ error: "duplicate", name: "Speeches" })) });
    fireEvent.click(screen.getByLabelText("Rename collection"));
    fireEvent.change(screen.getByLabelText("Collection name"), { target: { value: "Speeches" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert").textContent).toBe('"Speeches" already exists');
    expect(screen.getByLabelText("Collection name").value).toBe("Speeches");
  });
});
