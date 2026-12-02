"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

/**
 * Which overlay is open: a read-only explanation or the navigation drawer. At
 * most one is, so opening one closes the other. Kept outside React state so
 * that opening one re-renders only the overlays whose own `open` changes.
 */
type OpenOverlay = {
  isOpen: (id: string) => boolean;
  open: (id: string) => void;
  /** Closes `id` only if it is the open one. */
  close: (id: string) => void;
  subscribe: (onChange: () => void) => () => void;
};

function createOpenOverlay(): OpenOverlay {
  let openId: string | null = null;
  const listeners = new Set<() => void>();
  const setOpenId = (next: string | null) => {
    if (next === openId) return;
    openId = next;
    for (const listener of listeners) listener();
  };

  return {
    isOpen: (id) => openId === id,
    open: (id) => setOpenId(id),
    close: (id) => {
      if (openId === id) setOpenId(null);
    },
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
  };
}

// Outside a provider every overlay shares this one.
const OverlayContext = createContext<OpenOverlay>(createOpenOverlay());

export type OverlayProviderProps = {
  children: ReactNode;
};

export function OverlayProvider({ children }: OverlayProviderProps) {
  // Created once per provider and never replaced, so it has no setter.
  // eslint-disable-next-line react/hook-use-state
  const [openOverlay] = useState(createOpenOverlay);
  return <OverlayContext value={openOverlay}>{children}</OverlayContext>;
}

/** One overlay's place among those of which at most one is open. */
export type OverlayState = {
  isOpen: boolean;
  /** Opens this overlay and closes whichever other one was open. */
  open: () => void;
  close: () => void;
};

const getServerSnapshot = () => false;

export function useOverlay(): OverlayState {
  const id = useId();
  const openOverlay = useContext(OverlayContext);
  const isOpen = useSyncExternalStore(
    openOverlay.subscribe,
    () => openOverlay.isOpen(id),
    getServerSnapshot,
  );

  // Stable: effects depend on these.
  const actions = useMemo(
    () => ({
      open: () => openOverlay.open(id),
      // Only its own: closing one must not close another opened meanwhile.
      close: () => openOverlay.close(id),
    }),
    [openOverlay, id],
  );
  return { isOpen, ...actions };
}
