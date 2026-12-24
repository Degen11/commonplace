import { useEffect } from "react";

// iOS and Android slide the on-screen keyboard over fixed elements instead of
// resizing the page. While mounted, this publishes how much of the page's bottom
// edge it covers as --kb on <html>, so a dialog docked there can sit above it.
const MIN_KEYBOARD_PX = 100; // smaller gaps are browser toolbars, not a keyboard

export default function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      const covered = window.innerHeight - vv.height - vv.offsetTop;
      // Pinch-zoom shrinks the visual viewport too
      const open = vv.scale < 1.01 && covered > MIN_KEYBOARD_PX;
      root.style.setProperty("--kb", open ? `${Math.round(covered)}px` : "0px");
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      root.style.removeProperty("--kb");
    };
  }, []);
}
