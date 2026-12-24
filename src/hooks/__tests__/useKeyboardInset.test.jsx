// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import useKeyboardInset from "../useKeyboardInset";

const inset = () => document.documentElement.style.getPropertyValue("--kb");

function fakeViewport(height, scale = 1) {
  const vv = new window.EventTarget();
  Object.assign(vv, { height, scale, offsetTop: 0 });
  window.visualViewport = vv;
  return vv;
}

afterEach(() => { delete window.visualViewport; });

describe("useKeyboardInset", () => {
  it("publishes how much of the screen the keyboard covers, and clears it on unmount", () => {
    const vv = fakeViewport(window.innerHeight);
    const { unmount } = renderHook(() => useKeyboardInset());
    act(() => { vv.height = window.innerHeight - 300; vv.dispatchEvent(new Event("resize")); });
    expect(inset()).toBe("300px");
    unmount();
    expect(["", "0px"]).toContain(inset());
  });

  it("ignores browser bars and pinch zoom", () => {
    const vv = fakeViewport(window.innerHeight - 60);
    renderHook(() => useKeyboardInset());
    act(() => { vv.dispatchEvent(new Event("resize")); });
    expect(["", "0px"]).toContain(inset());
    act(() => { vv.height = window.innerHeight / 2; vv.scale = 2; vv.dispatchEvent(new Event("resize")); });
    expect(["", "0px"]).toContain(inset());
  });
});
