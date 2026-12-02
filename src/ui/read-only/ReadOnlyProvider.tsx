"use client";

import { createContext, type ReactNode, useContext, useMemo } from "react";
import { useOverlay } from "@/ui/overlay/OverlayProvider";

type ReadOnlyContextValue = {
  isReadOnly: boolean;
  /** Where the popover's "View on GitHub" leads. */
  repositoryHref: string;
};

// Outside a provider nothing is read-only: every control writes as usual.
const ReadOnlyContext = createContext<ReadOnlyContextValue>({
  isReadOnly: false,
  repositoryHref: "",
});

export type ReadOnlyProviderProps = {
  /** Whether the signed-in user may change nothing. */
  isReadOnly: boolean;
  repositoryHref: string;
  children: ReactNode;
};

export function ReadOnlyProvider({ isReadOnly, repositoryHref, children }: ReadOnlyProviderProps) {
  const contextValue = useMemo(
    () => ({ isReadOnly, repositoryHref }),
    [isReadOnly, repositoryHref],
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

/**
 * For a control that writes: when `isReadOnly`, it calls `show()` instead, and
 * renders inside a ReadOnlyExplanation given this state. An explanation is an
 * overlay: opening it closes any other explanation and the navigation drawer.
 */
export function useReadOnlyExplanation(): ReadOnlyExplanationState {
  const { isReadOnly, repositoryHref } = useContext(ReadOnlyContext);
  const overlay = useOverlay();

  return {
    isReadOnly,
    isOpen: isReadOnly && overlay.isOpen,
    show: overlay.open,
    hide: overlay.close,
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
