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
    expect(onAutoGroup).toHaveBeenCalledWith("courage");
  });
});
