// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import NotificationBars from "../NotificationBars";

function setup(props = {}) {
  const fns = { retryFailed: vi.fn(), dismissApiError: vi.fn(), dismissStats: vi.fn() };
  render(<NotificationBars apiError={null} failedEntries={[]} stats={null} {...fns} {...props} />);
  return fns;
}

afterEach(cleanup);

describe("NotificationBars", () => {
  it("leaves zero counts out of the processing summary", () => {
    setup({ stats: { local: 0, lookup: 0, api: 3, failed: 2, dupes: 1 } });
    expect(screen.queryByText(/matched locally/)).toBeNull();
    expect(screen.queryByText(/found online/)).toBeNull();
    expect(screen.getByText(/identified by AI/).textContent).toBe("3 identified by AI");
    expect(screen.getByText(/not identified/).textContent).toBe("2 not identified");
    expect(screen.getByText(/skipped/).textContent).toBe("1 duplicate skipped");
  });

  it("shows a retry in progress and doesn't take a second click", () => {
    const fns = setup({ apiError: "Server error", failedEntries: ["a"], isRetrying: true });
    fireEvent.click(screen.getByRole("button", { name: "Retrying…" }));
    expect(fns.retryFailed).not.toHaveBeenCalled();
  });

  it("retries failed entries and dismisses the error", () => {
    const fns = setup({ apiError: "Server error", failedEntries: ["a"] });
    fireEvent.click(screen.getByText("Retry 1 entry"));
    expect(fns.retryFailed).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByLabelText("Dismiss error"));
    expect(fns.dismissApiError).toHaveBeenCalledTimes(1);
  });
});
