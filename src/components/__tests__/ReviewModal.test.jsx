// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import ReviewModal from "../ReviewModal";
import { DEFAULT_CATEGORIES } from "../../data/constants";

afterEach(cleanup);

const quote = (id, extra = {}) => ({ id, text: `Quote ${id}`, source: "Unknown", category: "Unknown", confidence: "low", ...extra });

function setup(quotes, extra = {}) {
  const props = {
    ids: quotes.map(q => q.id), quotes, allCats: DEFAULT_CATEGORIES, customCats: [],
    onSave: vi.fn(), onLookUp: vi.fn(), lookingUp: new Set(), onClose: vi.fn(), showToast: vi.fn(), isMobile: false, ...extra,
  };
  const view = render(<ReviewModal {...props} />);
  return { props, update: next => view.rerender(<ReviewModal {...props} {...next} />) };
}
const input = () => screen.getByLabelText("Who said it, or where is it from?");
const button = name => screen.getByRole("button", { name });

describe("ReviewModal", () => {
  it("saves with Enter, moves on, and finishes", () => {
    const { props } = setup([quote("a"), quote("b")]);
    expect(screen.getByText("Review 1 of 2")).toBeDefined();
    expect(input().value).toBe("");
    fireEvent.change(input(), { target: { value: "Seneca" } });
    fireEvent.click(button("Book"));
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(props.onSave).toHaveBeenCalledWith("a", "Seneca", "Book");

    expect(screen.getByText("Review 2 of 2")).toBeDefined();
    expect(input().value).toBe("");
    fireEvent.change(input(), { target: { value: "Didion" } });
    fireEvent.click(button("Save"));
    expect(props.onClose).toHaveBeenCalledOnce();
    expect(props.showToast.mock.calls[0][0]).toContain("Review complete");
  });

  it("skipping saves nothing and doesn't claim the review is complete", () => {
    const { props } = setup([quote("a"), quote("b")]);
    fireEvent.click(button("Skip"));
    fireEvent.click(button("Skip"));
    expect(props.onSave).not.toHaveBeenCalled();
    expect(props.showToast).not.toHaveBeenCalled();
    expect(props.onClose).toHaveBeenCalledOnce();
  });

  it("can't save a quote that still has nothing filled in, but can confirm a guess", () => {
    setup([quote("a")]);
    expect(button("Save").disabled).toBe(true);
    cleanup();
    const { props } = setup([quote("b", { source: "Seneca", category: "Book" })]);
    fireEvent.click(button("Looks right"));
    expect(props.onSave).toHaveBeenCalledWith("b", "Seneca", "Book");
  });

  it("a look-up's answer replaces what was typed", () => {
    const { props, update } = setup([quote("a")]);
    fireEvent.change(input(), { target: { value: "Sen" } });
    fireEvent.click(button("Look it up again"));
    expect(props.onLookUp).toHaveBeenCalledWith(props.quotes[0]);
    update({ lookingUp: new Set(["a"]) });
    expect(button("Save").disabled).toBe(true);
    update({ quotes: [quote("a", { source: "Marcus Aurelius", category: "Philosophical" })] });
    expect(input().value).toBe("Marcus Aurelius");
  });

  it("steps over a quote deleted meanwhile, and closes when none are left", () => {
    const { props, update } = setup([quote("a"), quote("b")]);
    update({ quotes: [quote("b")] });
    expect(screen.getByText("Quote b")).toBeDefined();
    update({ quotes: [] });
    expect(props.onClose).toHaveBeenCalled();
  });
});
