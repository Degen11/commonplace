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
    expect(screen.getByText("1 added, 1 skipped")).toBeTruthy();
  });

  it("offers Merge sources only when the sources differ", () => {
    const setDupeDecision = setup();
    const merge = screen.getAllByRole("button", { name: "Merge sources" });
    expect(merge).toHaveLength(1);
    fireEvent.click(merge[0]);
    expect(setDupeDecision).toHaveBeenCalledWith(0, "merge");
  });

  it("uses the app font on every button", () => {
    setup();
    for (const b of screen.getAllByRole("button")) expect(b.style.fontFamily).toBe("inherit");
  });
});
