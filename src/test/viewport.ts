import { vi } from "vitest";
import { NARROW_MEDIA_QUERY } from "@/ui/breakpoints";

/** A viewport that starts narrow and can be resized; undone by `vi.unstubAllGlobals()`. */
export function stubResizableViewport(): { resize: (isNarrow: boolean) => void } {
  let isNarrowNow = true;
  const listeners = new Set<() => void>();
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: isNarrowNow && query === NARROW_MEDIA_QUERY,
    media: query,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }));
  return {
    resize: (isNarrow) => {
      isNarrowNow = isNarrow;
      for (const listener of listeners) listener();
    },
  };
}

/** Makes `matchMedia` answer as a narrow viewport would; undone by `vi.unstubAllGlobals()`. */
export function stubNarrowViewport(): void {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === NARROW_MEDIA_QUERY,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
}
