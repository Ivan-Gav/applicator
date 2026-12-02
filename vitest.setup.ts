import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// RTL only auto-cleans between tests when `afterEach` is a global; globals stay off here.
afterEach(cleanup);

// jsdom has no ResizeObserver; Radix measures popper content (tooltips, menus) with one.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom has no matchMedia; no query matches, which is a wide screen. Tests of
// narrow behaviour stub it with `stubNarrowViewport` (src/test/viewport.ts).
Object.defineProperty(window, "matchMedia", {
  configurable: true,
  writable: true,
  value: (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) satisfies MediaQueryList,
});
