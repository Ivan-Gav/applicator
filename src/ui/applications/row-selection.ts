import type { Application } from "@/domain/application/model";

/** What a selected row needs to be acted on, whether it is loaded or not. */
export type SelectableApplication = Pick<Application, "id" | "status">;

/**
 * The rows ticked within one scope (a view, its search and its filters), and
 * what the last action on them came to, until the user changes them.
 */
export type RowSelection = {
  scope: string;
  ids: ReadonlySet<string>;
  notice: string | null;
};

/** A checkbox's state, as Radix takes it. */
export type CheckedState = boolean | "indeterminate";

/**
 * The selected applications in the list's order: those ticked in `scope` that
 * still match. A selection made in another scope selects nothing.
 */
export function getSelectedApplications(
  selection: RowSelection,
  scope: string,
  allMatching: readonly SelectableApplication[],
): SelectableApplication[] {
  if (selection.scope !== scope) {
    return [];
  }
  return allMatching.filter(({ id }) => selection.ids.has(id));
}

/** The header checkbox: ticked when every row shown is, mixed when only some are. */
export function getShownCheckedState(
  selectedIds: ReadonlySet<string>,
  shownIds: readonly string[],
): CheckedState {
  const selectedShownCount = shownIds.filter((id) => selectedIds.has(id)).length;
  if (selectedShownCount === 0) {
    return false;
  }
  return selectedShownCount === shownIds.length ? true : "indeterminate";
}

/** Whether to offer ticking every matching row: all loaded are ticked, and more match. */
export function canSelectAllMatching(
  selectedIds: ReadonlySet<string>,
  shownIds: readonly string[],
  matchingCount: number,
): boolean {
  return (
    shownIds.length > 0 &&
    selectedIds.size < matchingCount &&
    shownIds.every((id) => selectedIds.has(id))
  );
}
