// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import InputPhase from "../InputPhase";

// ── Browser API stubs not present in jsdom ────────────────────────────────────

Element.prototype.scrollIntoView = vi.fn();

// ── Mocks ─────────────────────────────────────────────────────────────────────

vi.mock("motion/react", async () => {
  const React = await import("react");
  return {
    motion: new Proxy({}, {
      get(_, key) {
        return function MockMotion({ children, layoutId, initial, animate, exit, transition, variants, whileHover, whileTap, ...props }) {
          return React.createElement(key || "div", props, children);
        };
      },
    }),
    AnimatePresence: ({ children }) => children ?? null,
    LayoutGroup: ({ children }) => children ?? null,
  };
});

vi.mock("../UrlImportPanel", () => ({
  default: function UrlImportPanel({ onLoad }) {
    return React.createElement("button", {
      "data-testid": "url-import-btn",
      onClick: () => onLoad("url-content"),
    }, "Load from URL");
  },
}));
vi.mock("../Logo", () => ({
  default: () => React.createElement("span", { "data-testid": "logo" }, "Commonplace"),
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeProps(overrides = {}) {
  return {
    rawInput: "",
    setRawInput: vi.fn(),
    inputTab: "paste",
    setInputTab: vi.fn(),
    isDragOver: false,
    setIsDragOver: vi.fn(),
    importedFileName: null,
    formattingEnabled: false,
    setFormattingEnabled: vi.fn(),
    isProcessing: false,
    initialLoading: false,
    onProcess: vi.fn(),
    onFileImport: vi.fn(),
    fileInputRef: { current: null },
    ...overrides,
  };
}

// The paste box's button; the closing band has another "Organize my quotes"
const submitButton = () => screen.getAllByRole("button", { name: /^Organize/i })[0];

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("InputPhase rendering", () => {
  it("renders the hero section headline", () => {
    render(<InputPhase {...makeProps()} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent.trim()).toBe("You saved it somewhere.");
  });

  it("renders logo", () => {
    render(<InputPhase {...makeProps()} />);
    expect(screen.getByTestId("logo")).toBeDefined();
  });

  it("credits Degen Hill and links out from the footer", () => {
    render(<InputPhase {...makeProps()} />);
    expect(screen.getByText("Built by Degen Hill")).toBeDefined();
    const href = (name) => screen.getByRole("link", { name }).getAttribute("href");
    expect(href("degenh.com")).toBe("https://www.degenh.com");
    expect(href("GitHub")).toBe("https://github.com/Degen11");
    expect(href("Privacy")).toBe("/privacy");
    expect(href("Terms")).toBe("/terms");
  });

  it("shows the paste textarea in paste tab", () => {
    render(<InputPhase {...makeProps({ inputTab: "paste" })} />);
    const textarea = screen.getByRole("textbox");
    expect(textarea).toBeDefined();
  });

  it("says it's free, and what leaves the browser", () => {
    render(<InputPhase {...makeProps()} />);
    expect(screen.getByText(/Free, no account\..*go to Claude to find the source/)).toBeDefined();
  });
});

describe("InputPhase textarea interaction", () => {
  it("calls setRawInput when typing", () => {
    const setRawInput = vi.fn();
    render(<InputPhase {...makeProps({ setRawInput })} />);
    const textarea = screen.getByRole("textbox");
    fireEvent.change(textarea, { target: { value: "some new text" } });
    expect(setRawInput).toHaveBeenCalledWith("some new text");
  });

  it("reflects rawInput value in the textarea", () => {
    render(<InputPhase {...makeProps({ rawInput: "hello world" })} />);
    const textarea = screen.getByRole("textbox");
    expect(textarea.value).toBe("hello world");
  });
});

describe("InputPhase process button", () => {
  it("sends you to the paste box instead of processing when there's nothing in it", async () => {
    const onProcess = vi.fn();
    render(<InputPhase {...makeProps({ rawInput: "", onProcess })} />);
    fireEvent.click(submitButton());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox")));
    expect(onProcess).not.toHaveBeenCalled();
  });

  it("counts the quotes it will organize", () => {
    render(<InputPhase {...makeProps({ rawInput: "First quote\nSecond quote" })} />);
    expect(submitButton().textContent).toContain("Organize 2 quotes");
  });

  it("is enabled when rawInput has content", () => {
    render(<InputPhase {...makeProps({ rawInput: "some quote text" })} />);
    const btn = submitButton();
    expect(btn.disabled).toBe(false);
  });

  it("calls onProcess when clicked with content", () => {
    const onProcess = vi.fn();
    render(<InputPhase {...makeProps({ rawInput: "some quote", onProcess })} />);
    const btn = submitButton();
    fireEvent.click(btn);
    expect(onProcess).toHaveBeenCalledOnce();
  });

  it("is disabled while isProcessing regardless of input", () => {
    render(<InputPhase {...makeProps({ isProcessing: true, rawInput: "some quote" })} />);
    const btn = screen.getByRole("button", { name: /Organizing/i });
    expect(btn.disabled).toBe(true);
  });
});

describe("InputPhase examples button", () => {
  it("shows 'Try some samples' when input is empty in paste tab", () => {
    render(<InputPhase {...makeProps({ rawInput: "", inputTab: "paste" })} />);
    expect(screen.getByRole("button", { name: /Try some samples/i })).toBeDefined();
  });

  it("hides 'Try some samples' when input has content", () => {
    render(<InputPhase {...makeProps({ rawInput: "something" })} />);
    const btn = screen.queryByRole("button", { name: /Try some samples/i });
    expect(btn).toBeNull();
  });

  it("calls setRawInput with example quotes when clicked", () => {
    const setRawInput = vi.fn();
    render(<InputPhase {...makeProps({ rawInput: "", setRawInput })} />);
    const btn = screen.getByRole("button", { name: /Try some samples/i });
    fireEvent.click(btn);
    expect(setRawInput).toHaveBeenCalledOnce();
    // Should set a non-empty string of example quotes
    const arg = setRawInput.mock.calls[0][0];
    expect(typeof arg).toBe("string");
    expect(arg.length).toBeGreaterThan(0);
  });
});

describe("InputPhase tab switching", () => {
  it("calls setInputTab('import') when Import tab is clicked", () => {
    const setInputTab = vi.fn();
    render(<InputPhase {...makeProps({ setInputTab })} />);
    const importTab = screen.getByRole("tab", { name: "Import" });
    fireEvent.click(importTab);
    expect(setInputTab).toHaveBeenCalledWith("import");
  });

  it("calls setInputTab('paste') when Paste tab is clicked", () => {
    const setInputTab = vi.fn();
    render(<InputPhase {...makeProps({ inputTab: "import", setInputTab })} />);
    const pasteTab = screen.getByRole("tab", { name: /Paste/i });
    fireEvent.click(pasteTab);
    expect(setInputTab).toHaveBeenCalledWith("paste");
  });

  it("shows URL import panel when in import tab", () => {
    render(<InputPhase {...makeProps({ inputTab: "import" })} />);
    expect(screen.getByTestId("url-import-btn")).toBeDefined();
  });

  it("does not show textarea in import tab", () => {
    render(<InputPhase {...makeProps({ inputTab: "import" })} />);
    const textarea = screen.queryByRole("textbox");
    expect(textarea).toBeNull();
  });
});

describe("InputPhase entry count display", () => {
  it("shows entry count when input contains quotes", () => {
    render(<InputPhase {...makeProps({ rawInput: "First quote\nSecond quote" })} />);
    // smartSplit detects 2 entries
    expect(screen.getByText(/2 entries/i)).toBeDefined();
  });

  it("shows the loaded file and how many entries it held", () => {
    render(<InputPhase {...makeProps({ inputTab: "import", importedFileName: "My Clippings.txt", rawInput: "First quote\nSecond quote" })} />);
    expect(screen.getByRole("button", { name: /My Clippings\.txt.*2 entries ready/ })).toBeDefined();
  });

  it("warns that a very big paste takes longer", () => {
    const rawInput = Array.from({ length: 60 }, (_, i) => `Quote number ${i} goes here`).join("\n");
    const { rerender } = render(<InputPhase {...makeProps({ rawInput: "One quote" })} />);
    expect(screen.queryByText(/lot of quotes/)).toBeNull();
    rerender(<InputPhase {...makeProps({ rawInput })} />);
    expect(screen.getByText(/lot of quotes/)).toBeDefined();
  });
});

describe("InputPhase formatting preview", () => {
  it("shows the fixes only while clean up is on", () => {
    const rawInput = "winter is coming";
    const { rerender } = render(<InputPhase {...makeProps({ rawInput, formattingEnabled: true })} />);
    expect(screen.getByText("Small fixes we\u2019ll make")).toBeDefined();
    expect(screen.getByText("Winter is coming")).toBeDefined();
    rerender(<InputPhase {...makeProps({ rawInput, formattingEnabled: false })} />);
    expect(screen.queryByText("Small fixes we\u2019ll make")).toBeNull();
  });
});

describe("InputPhase dropping a file", () => {
  it.each(["paste", "import"])("imports a file dropped on the %s tab", (inputTab) => {
    const onFileImport = vi.fn();
    render(<InputPhase {...makeProps({ inputTab, onFileImport })} />);
    const target = inputTab === "paste" ? screen.getByRole("textbox") : screen.getByRole("button", { name: /Choose a file/ });
    const file = new File(["a quote"], "quotes.txt");
    fireEvent.drop(target, { dataTransfer: { types: ["Files"], files: [file] } });
    expect(onFileImport).toHaveBeenCalledWith(file);
  });
});

describe("Landing page moving parts", () => {
  const desk = () => screen.getByRole("img", { name: /Messy scraps/ });

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("tidies the notes by itself, then messes them up again", () => {
    render(<InputPhase {...makeProps()} />);
    expect(desk().dataset.tidy).toBe("false");
    act(() => vi.advanceTimersByTime(3500));
    expect(desk().dataset.tidy).toBe("true");
    act(() => vi.advanceTimersByTime(6100));
    expect(desk().dataset.tidy).toBe("false");
  });

  it("stops everything on Pause, and Tidy up still works", () => {
    const { container } = render(<InputPhase {...makeProps()} />);
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    act(() => vi.advanceTimersByTime(20000));
    expect(desk().dataset.tidy).toBe("false");
    expect(container.querySelector(".lp").dataset.paused).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Tidy up" }));
    expect(desk().dataset.tidy).toBe("true");
  });

  it("filters the library preview by collection and category", () => {
    const { container } = render(<InputPhase {...makeProps()} />);
    const rows = () => container.querySelectorAll(".lp-row").length;
    expect(rows()).toBe(6);
    fireEvent.click(screen.getByRole("button", { name: /Film night/ }));
    expect(rows()).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: /Wedding toast/ }));
    fireEvent.click(screen.getByRole("button", { name: "Poetic" }));
    expect(rows()).toBe(1);
  });
});

describe("InputPhase cloud restore indicator", () => {
  it("shows restoring indicator when initialLoading is true", () => {
    render(<InputPhase {...makeProps({ initialLoading: true })} />);
    expect(screen.getByText(/Restoring your quotes/i)).toBeDefined();
  });

  it("hides restoring indicator when initialLoading is false", () => {
    render(<InputPhase {...makeProps({ initialLoading: false })} />);
    const el = screen.queryByText(/Restoring your quotes/i);
    expect(el).toBeNull();
  });
});

describe("InputPhase connection pre-warming", () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    vi.useFakeTimers();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
  });

  it("fires a pre-warm fetch to /api/identify on first keystroke via idle callback", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({ ok: false, json: () => Promise.resolve({}) });
    globalThis.fetch = fetchSpy;

    // Mock requestIdleCallback to call synchronously for test
    globalThis.requestIdleCallback = vi.fn((cb) => { cb(); return 0; });

    const { rerender } = render(<InputPhase {...makeProps({ rawInput: "" })} />);

    // Simulate first keystroke
    await act(async () => {
      rerender(<InputPhase {...makeProps({ rawInput: "a" })} />);
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/identify",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("does not pre-warm when rawInput is empty", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({ ok: false, json: () => Promise.resolve({}) });
    globalThis.fetch = fetchSpy;
    globalThis.requestIdleCallback = vi.fn((cb) => { cb(); return 0; });

    render(<InputPhase {...makeProps({ rawInput: "" })} />);

    // Empty input must never trigger the pre-warm
    const identifyCalls = fetchSpy.mock.calls.filter(([url]) => url === "/api/identify");
    expect(identifyCalls).toHaveLength(0);
  });
});
