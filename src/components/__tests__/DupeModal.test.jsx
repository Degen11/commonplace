// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import DupeModal from "../DupeModal";

afterEach(cleanup);

const dupe = (hint) => ({
  matchedText: "Not all those who wander are lost.",
  matchedSource: "J.R.R. Tolkien",
  incoming: { text: "Not all those who wander are lost", hint },
});

function setup(props) {
  const setDupeDecision = vi.fn();
  render(<DupeModal pendingDupes={[dupe("Tolkien"), dupe("J.R.R. Tolkien")]} dupeDecisions={{ 0: "keep", 1: "skip" }} setDupeDecision={setDupeDecision} onContinue={() => {}} {...props} />);
  return setDupeDecision;
}

describe("DupeModal", () => {
  it("marks the picked option and counts what will happen", () => {
    setup();
    const [keepFirst, keepSecond] = screen.getAllByRole("button", { name: "Keep both" });
    expect(keepFirst.getAttribute("aria-pressed")).toBe("true");
    expect(keepSecond.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText("1 entry will be skipped")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add 1 entry" })).toBeTruthy();
  });

  it("offers Merge sources only when the sources differ", () => {
    const setDupeDecision = setup();
    const merge = screen.getAllByRole("button", { name: "Merge sources" });
    expect(merge).toHaveLength(1);
    fireEvent.click(merge[0]);
    expect(setDupeDecision).toHaveBeenCalledWith(0, "merge");
  });

  it("says so on the button when every new entry is skipped", () => {
    setup({ dupeDecisions: { 0: "skip", 1: "skip" } });
    expect(screen.getByRole("button", { name: "Skip and continue" })).toBeTruthy();
  });

  it("shows the source a merge will produce", () => {
    setup({ dupeDecisions: { 0: "merge", 1: "skip" } });
    expect(screen.getByText("Will be added with the source “Tolkien / J.R.R. Tolkien”")).toBeTruthy();
  });

  it("marks only the words that differ, ignoring curly quotes", () => {
    setup({
      pendingDupes: [{
        matchedText: "Don't panic; carry on", matchedSource: "Douglas Adams",
        incoming: { text: "Don’t panic, carry on", hint: "Stephen Fry" },
      }],
      dupeDecisions: { 0: "skip" },
    });
    expect([...document.querySelectorAll("mark")].map(m => m.textContent)).toEqual(["panic,", "Stephen", "Fry"]);
  });

  it("uses the app font on every button", () => {
    setup();
    for (const b of screen.getAllByRole("button")) expect(b.style.fontFamily).toBe("inherit");
  });
});
