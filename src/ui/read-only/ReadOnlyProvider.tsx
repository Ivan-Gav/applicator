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
  const set = (next: string | null) => {
    if (next === openId) return;
    openId = next;
    for (const listener of listeners) listener();
  };

  return {
    isOpen: (id) => openId === id,
    open: (id) => set(id),
    close: (id) => {
      if (openId === id) set(null);
    },
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
  };
}

type ReadOnlyContextValue = {
  readOnly: boolean;
  /** Where the popover's "View on GitHub" leads. */
  repositoryHref: string;
  openExplanation: OpenExplanation;
};

// Outside a provider nothing is read-only: every control writes as usual.
const ReadOnlyContext = createContext<ReadOnlyContextValue>({
  readOnly: false,
  repositoryHref: "",
  openExplanation: createOpenExplanation(),
});

export type ReadOnlyProviderProps = {
  /** Whether the signed-in user may change nothing. */
  readOnly: boolean;
  repositoryHref: string;
  children: ReactNode;
};

export function ReadOnlyProvider({ readOnly, repositoryHref, children }: ReadOnlyProviderProps) {
  const [openExplanation] = useState(createOpenExplanation);
  const value = useMemo(
    () => ({ readOnly, repositoryHref, openExplanation }),
    [readOnly, repositoryHref, openExplanation],
  );
  return <ReadOnlyContext value={value}>{children}</ReadOnlyContext>;
}

/** One control's explanation of why it does not write. */
export type ReadOnlyExplanationState = {
  /** Whether the user may change nothing; the control then explains instead of writing. */
  readOnly: boolean;
  open: boolean;
  show: () => void;
  hide: () => void;
  repositoryHref: string;
};

const closedOnServer = () => false;

/**
 * For a control that writes: when `readOnly`, it calls `show()` instead, and
 * renders inside a ReadOnlyExplanation given this state.
 */
export function useReadOnlyExplanation(): ReadOnlyExplanationState {
  const id = useId();
  const { readOnly, repositoryHref, openExplanation } = useContext(ReadOnlyContext);
  const isOpen = useSyncExternalStore(
    openExplanation.subscribe,
    () => openExplanation.isOpen(id),
    closedOnServer,
  );

  return {
    readOnly,
    open: readOnly && isOpen,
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
  if (explanation.readOnly) {
    event.preventDefault();
    explanation.show();
  }
}
