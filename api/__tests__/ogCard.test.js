import { describe, it, expect } from "vitest";
import { renderShareCard } from "../og.js";

const QUOTE = { text: "Attention is the rarest and purest form of generosity.", source: "Simone Weil", category: "Philosophical" };

describe("shared collection card", () => {
  // The count is only in the footer, so two counts give the same picture if the footer is off the card
  it("keeps the footer on the card", async () => {
    const [a, b] = await Promise.all([12, 13].map(count => renderShareCard({ ...QUOTE, count })));
    expect(a.equals(b)).toBe(false);
  });
});
