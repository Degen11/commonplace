// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import EditForm from "../EditForm";

vi.mock("../../data/localQuotes", () => ({ default: [] }));
afterEach(cleanup);

const renderForm = (source) => {
  const onSave = vi.fn();
  render(<EditForm q={{ id: "q1", text: "Tiny doors", source, category: "Poetic" }} allCats={["Poetic", "Book"]} onSave={onSave} onCancel={vi.fn()} inline />);
  return onSave;
};

describe("EditForm", () => {
  it("starts a missing source empty and focused, and saves it blank", () => {
    const onSave = renderForm("Unknown source");
    const source = screen.getByLabelText("Source");
    expect(source.value).toBe("");
    expect(document.activeElement).toBe(source);
    fireEvent.click(screen.getByText("Save"));
    expect(onSave).toHaveBeenCalledWith("q1", "Tiny doors", "", "Poetic");
  });

  it("keeps a known source and focuses the quote text", () => {
    renderForm("Emily Dickinson");
    expect(screen.getByLabelText("Source").value).toBe("Emily Dickinson");
    expect(document.activeElement).toBe(screen.getByLabelText("Quote text"));
  });
});
