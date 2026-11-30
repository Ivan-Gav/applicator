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
 * Which explanation is open; at most one is. Kept outside React state so that
 * opening one re-renders only the controls whose own `open` changes.
 */
type OpenExplanation = {
  isOpen: (id: string) => boolean;
  open: (id: string) => void;
  /** Closes `id` only if it is the open one. */
  close: (id: string) => void;
  subscribe: (onChange: () => void) => () => void;
};

function createOpenExplanation(): OpenExplanation {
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

type ReadOnlyContextValue = {
  isReadOnly: boolean;
  /** Where the popover's "View on GitHub" leads. */
  repositoryHref: string;
  openExplanation: OpenExplanation;
};

// Outside a provider nothing is read-only: every control writes as usual.
const ReadOnlyContext = createContext<ReadOnlyContextValue>({
  isReadOnly: false,
  repositoryHref: "",
  openExplanation: createOpenExplanation(),
});

export type ReadOnlyProviderProps = {
  /** Whether the signed-in user may change nothing. */
  isReadOnly: boolean;
  repositoryHref: string;
  children: ReactNode;
};

export function ReadOnlyProvider({ isReadOnly, repositoryHref, children }: ReadOnlyProviderProps) {
  // Created once per provider and never replaced, so it has no setter.
  // eslint-disable-next-line react/hook-use-state
  const [openExplanation] = useState(createOpenExplanation);
  const contextValue = useMemo(
    () => ({ isReadOnly, repositoryHref, openExplanation }),
    [isReadOnly, repositoryHref, openExplanation],
  );
  return <ReadOnlyContext value={contextValue}>{children}</ReadOnlyContext>;
}

/** One control's explanation of why it does not write. */
export type ReadOnlyExplanationState = {
  /** Whether the user may change nothing; the control then explains instead of writing. */
  isReadOnly: boolean;
  isOpen: boolean;
  show: () => void;
  hide: () => void;
  repositoryHref: string;
};

const getServerSnapshot = () => false;

/**
 * For a control that writes: when `isReadOnly`, it calls `show()` instead, and
 * renders inside a ReadOnlyExplanation given this state.
 */
export function useReadOnlyExplanation(): ReadOnlyExplanationState {
  const id = useId();
  const { isReadOnly, repositoryHref, openExplanation } = useContext(ReadOnlyContext);
  const isOpenHere = useSyncExternalStore(
    openExplanation.subscribe,
    () => openExplanation.isOpen(id),
    getServerSnapshot,
  );

  return {
    isReadOnly,
    isOpen: isReadOnly && isOpenHere,
    show: () => openExplanation.open(id),
    // Only its own: closing one must not close another opened meanwhile.
    hide: () => openExplanation.close(id),
    repositoryHref,
  };
}

/**
 * For a trigger that opens a dialog to write: when read-only, the explanation
 * opens instead. Radix triggers skip their own handler once the default is prevented.
 */
export function explainInstead(
  event: { preventDefault: () => void },
  explanation: ReadOnlyExplanationState,
): void {
  if (explanation.isReadOnly) {
    event.preventDefault();
    explanation.show();
  }
}
