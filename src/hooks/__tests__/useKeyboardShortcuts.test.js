// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, cleanup, fireEvent } from "@testing-library/react";
import useKeyboardShortcuts from "../useKeyboardShortcuts";

afterEach(() => { cleanup(); document.body.innerHTML = ""; });

function setup(over = {}) {
  const fn = () => vi.fn();
  const props = {
    phase: "results", search: "", editingId: null, inlineEdit: null, selected: new Set(["a"]),
    visible: [{ id: "a" }, { id: "b" }], filtered: [{ id: "a" }, { id: "b" }], hasMore: false,
    setSelected: fn(), setConfirmClear: fn(), setConfirmBulkDel: fn(), setShowExport: fn(), setShowSort: fn(),
    setShowShortcuts: fn(), setShowQuickInput: fn(), selAll: fn(), loadMore: fn(), onFav: fn(),
    handleDelete: fn(), onBulkDelete: fn(), setEditingId: fn(), setSearch: fn(), lastSelectedIndex: { current: null },
    ...over,
  };
  renderHook(() => useKeyboardShortcuts(props));
  return props;
}
const press = (key, opts) => fireEvent.keyDown(document.body, { key, ...opts });

describe("useKeyboardShortcuts", () => {
  it("d deletes and f favorites the selected quote", () => {
    const p = setup();
    press("d"); press("f");
    expect(p.handleDelete).toHaveBeenCalledWith("a");
    expect(p.onFav).toHaveBeenCalledWith("a");
  });

  it("leaves the browser's own shortcuts alone (Ctrl+D is bookmark, Ctrl+F is find)", () => {
    const p = setup();
    for (const mod of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) { press("d", mod); press("f", mod); press("n", mod); }
    expect(p.handleDelete).not.toHaveBeenCalled();
    expect(p.onFav).not.toHaveBeenCalled();
    expect(p.setShowQuickInput).not.toHaveBeenCalled();
  });

  it("sends a bulk delete through the same confirmation as the button, once per press", () => {
    const p = setup({ selected: new Set(["a", "b"]) });
    press("d"); press("d", { repeat: true });
    expect(p.onBulkDelete).toHaveBeenCalledTimes(1);
  });

  it("does nothing behind an open dialog", () => {
    const p = setup();
    document.body.innerHTML = '<div role="dialog"></div>';
    press("d"); press("a", { ctrlKey: true }); press("Escape");
    expect(p.handleDelete).not.toHaveBeenCalled();
    expect(p.selAll).not.toHaveBeenCalled();
    expect(p.setSelected).not.toHaveBeenCalled();
  });

  it("Ctrl+A selects all, but not behind the clear confirmation", () => {
    const open = setup({ confirmClear: true });
    press("a", { ctrlKey: true });
    expect(open.selAll).not.toHaveBeenCalled();
    cleanup();
    const plain = setup();
    press("a", { ctrlKey: true });
    expect(plain.selAll).toHaveBeenCalledTimes(1);
  });
});
