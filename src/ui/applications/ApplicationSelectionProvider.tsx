"use client";

import { createContext, type ReactNode, useContext, useState } from "react";
import {
  type CheckedState,
  canSelectAllMatching,
  getSelectedApplications,
  getShownCheckedState,
  type RowSelection,
  type SelectableApplication,
} from "./row-selection";

type ApplicationSelectionContextValue = {
  /** In the list's order; loaded or not. */
  selected: readonly SelectableApplication[];
  /** How many applications match the search and filters. */
  matchingCount: number;
  shownCheckedState: CheckedState;
  canSelectAllMatching: boolean;
  isSelected: (id: string) => boolean;
  setIsSelected: (id: string, isSelected: boolean) => void;
  /** Ticks every row shown; once all are, unticks everything. */
  toggleShown: () => void;
  selectAllMatching: () => void;
  /** Leaves only these ticked. */
  selectOnly: (ids: readonly string[]) => void;
  /** What the last action came to; gone once the user changes the selection. */
  notice: string | null;
  /**
   * Ends an action: unticks those it did, leaving whatever else is ticked by
   * then, and says what it came to.
   */
  finishAction: (succeededIds: readonly string[], notice: string | null) => void;
};

const emptySelection = (scope: string): RowSelection => ({ scope, ids: new Set(), notice: null });

const ApplicationSelectionContext = createContext<ApplicationSelectionContextValue | null>(null);

export type ApplicationSelectionProviderProps = {
  /** The view, its search and its filters: a change of it clears the selection. */
  scope: string;
  /** The rows loaded, in their order. */
  shownIds: readonly string[];
  /** Every application the search and filters let through, in the list's order. */
  allMatching: readonly SelectableApplication[];
  children: ReactNode;
};

/**
 * The rows ticked in the list. Kept while rows are added below or reordered;
 * gone once the scope changes, and a row no longer matching drops out for good.
 */
export function ApplicationSelectionProvider({
  scope,
  shownIds,
  allMatching,
  children,
}: ApplicationSelectionProviderProps) {
  const [selection, setSelection] = useState<RowSelection>(() => emptySelection(scope));
  const selected = getSelectedApplications(selection, scope, allMatching);
  // What is no longer selected is forgotten, so it is not ticked again if it comes back.
  if (selection.scope !== scope) {
    setSelection(emptySelection(scope));
  } else if (selected.length !== selection.ids.size) {
    setSelection({ ...selection, ids: new Set(selected.map(({ id }) => id)) });
  }
  const selectedIds = new Set(selected.map(({ id }) => id));
  const shownCheckedState = getShownCheckedState(selectedIds, shownIds);

  function selectOnly(ids: Iterable<string>) {
    setSelection({ scope, ids: new Set(ids), notice: null });
  }

  function finishAction(succeededIds: readonly string[], notice: string | null) {
    const done = new Set(succeededIds);
    setSelection((current) => ({
      ...current,
      ids: new Set([...current.ids].filter((id) => !done.has(id))),
      notice,
    }));
  }

  function setIsSelected(id: string, isSelected: boolean) {
    const next = new Set(selectedIds);
    if (isSelected) {
      next.add(id);
    } else {
      next.delete(id);
    }
    selectOnly(next);
  }

  function toggleShown() {
    selectOnly(shownCheckedState === true ? [] : [...selectedIds, ...shownIds]);
  }

  function selectAllMatching() {
    selectOnly(allMatching.map(({ id }) => id));
  }

  const contextValue: ApplicationSelectionContextValue = {
    selected,
    matchingCount: allMatching.length,
    shownCheckedState,
    canSelectAllMatching: canSelectAllMatching(selectedIds, shownIds, allMatching.length),
    isSelected: (id) => selectedIds.has(id),
    setIsSelected,
    toggleShown,
    selectAllMatching,
    selectOnly,
    notice: selection.scope === scope ? selection.notice : null,
    finishAction,
  };

  return <ApplicationSelectionContext value={contextValue}>{children}</ApplicationSelectionContext>;
}

export function useApplicationSelection(): ApplicationSelectionContextValue {
  const contextValue = useContext(ApplicationSelectionContext);
  if (contextValue === null) {
    throw new Error("useApplicationSelection is used outside an ApplicationSelectionProvider");
  }
  return contextValue;
}
