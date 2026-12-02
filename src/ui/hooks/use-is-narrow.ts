import { useSyncExternalStore } from "react";
import { NARROW_MEDIA_QUERY } from "@/ui/breakpoints";

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(NARROW_MEDIA_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const getSnapshot = () => window.matchMedia(NARROW_MEDIA_QUERY).matches;

const getServerSnapshot = () => false;

/**
 * Whether the viewport is in the narrow range. False in the server render and
 * until hydration, so script-driven narrow behaviour starts after it; layout
 * that CSS can decide stays in CSS.
 */
export function useIsNarrow(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
