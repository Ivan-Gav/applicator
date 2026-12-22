import { useSyncExternalStore } from "react";

// Browser toolbars also change the visible height, by less than this.
const MIN_KEYBOARD_HEIGHT_PX = 120;

function subscribe(onChange: () => void): () => void {
  const viewport = window.visualViewport;
  viewport?.addEventListener("resize", onChange);
  viewport?.addEventListener("scroll", onChange);
  return () => {
    viewport?.removeEventListener("resize", onChange);
    viewport?.removeEventListener("scroll", onChange);
  };
}

function getSnapshot(): number {
  const viewport = window.visualViewport;
  if (!viewport) {
    return 0;
  }
  const { height, offsetTop, scale } = viewport;
  // The unzoomed height, so that a pinch zoom is not taken for a keyboard.
  if (window.innerHeight - height * scale < MIN_KEYBOARD_HEIGHT_PX) {
    return 0;
  }
  return Math.max(0, Math.round(window.innerHeight - offsetTop - height));
}

const getServerSnapshot = () => 0;

/**
 * How many pixels at the bottom of the layout viewport the on-screen keyboard
 * covers. Always 0 where the keyboard resizes the layout viewport itself, as
 * `interactiveWidget` in the root layout asks for; iOS Safari ignores that.
 */
export function useKeyboardInset(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
