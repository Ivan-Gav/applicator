"use client";

import { useId, useTransition } from "react";
import type { BulkOutcome } from "@/domain/application/model";
import { type BulkStatusChange, MAX_BULK_APPLICATIONS } from "@/domain/application/schema";
import { splitIntoBatches } from "@/lib/split-into-batches";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/kit/button";
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "@/ui/read-only/ReadOnlyExplanation";
import { useReadOnlyExplanation } from "@/ui/read-only/ReadOnlyProvider";
import { useApplicationSelection } from "./ApplicationSelectionProvider";
import { BulkDeleteButton } from "./BulkDeleteButton";
import { BulkStatusMenu } from "./BulkStatusMenu";
import { PANEL_CLASS } from "./panel";
import styles from "./selection-bar.module.css";

const t = messages.applications.selection;

// Below wide every button is a 44px touch target.
const BUTTON_CLASS = "h-8 rounded-[3px] px-3 text-[13px] font-semibold max-wide:h-11";

/** Each resolves with the applications it was done for; the rest were not. */
export type ApplicationBulkActions = {
  changeStatus: (ids: string[], change: BulkStatusChange) => Promise<BulkOutcome>;
  archive: (ids: string[]) => Promise<BulkOutcome>;
  unarchive: (ids: string[]) => Promise<BulkOutcome>;
  delete: (ids: string[]) => Promise<BulkOutcome>;
};

type BatchedOutcome = BulkOutcome & {
  /** False when a call broke off: what it did is not known. */
  isKnown: boolean;
};

// One call per batch, one after another; a call that breaks off ends the run.
async function applyInBatches(
  ids: readonly string[],
  apply: (ids: string[]) => Promise<BulkOutcome>,
): Promise<BatchedOutcome> {
  const succeededIds: string[] = [];
  for (const batch of splitIntoBatches(ids, MAX_BULK_APPLICATIONS)) {
    try {
      const outcome = await apply(batch);
      succeededIds.push(...outcome.succeededIds);
    } catch {
      return { succeededIds, isKnown: false };
    }
  }
  return { succeededIds, isKnown: true };
}

function describeOutcome(requestedCount: number, { succeededIds, isKnown }: BatchedOutcome) {
  const failedCount = requestedCount - succeededIds.length;
  if (!isKnown) {
    return t.unknown;
  }
  if (failedCount === 0) {
    return null;
  }
  return succeededIds.length === 0 ? t.failed : t.partlyFailed(succeededIds.length, failedCount);
}

export type SelectionBarProps = {
  /** Whether the list is the archived one: the selection is then restored, not archived. */
  isArchived: boolean;
  actions: ApplicationBulkActions;
};

/**
 * What can be done with the selected applications, at the bottom of the
 * viewport while any are selected. A count that changes is announced.
 */
export function SelectionBar({ isArchived, actions }: SelectionBarProps) {
  const {
    selected,
    matchingCount,
    canSelectAllMatching,
    selectAllMatching,
    selectOnly,
    notice,
    finishAction,
  } = useApplicationSelection();
  const [isPending, startPending] = useTransition();
  const archiveExplanation = useReadOnlyExplanation();
  const countId = useId();
  const selectedIds = selected.map(({ id }) => id);
  const count = selectedIds.length;
  // Unticks what was done, leaving the rest and anything ticked meanwhile, and says how much was.
  async function runOnSelection(apply: (ids: string[]) => Promise<BulkOutcome>) {
    const outcome = await applyInBatches(selectedIds, apply);
    finishAction(outcome.succeededIds, describeOutcome(selectedIds.length, outcome));
  }

  function handleStatusSelect(change: BulkStatusChange) {
    startPending(() => runOnSelection((ids) => actions.changeStatus(ids, change)));
  }

  function handleArchiveClick() {
    if (archiveExplanation.isReadOnly) {
      archiveExplanation.show();
      return;
    }
    startPending(() => runOnSelection(isArchived ? actions.unarchive : actions.archive));
  }

  function handleDelete() {
    return runOnSelection(actions.delete);
  }

  function handleSelectAllMatchingClick() {
    selectAllMatching();
  }

  function handleClearClick() {
    selectOnly([]);
  }

  return (
    <>
      <p role="status" className="sr-only">
        {count > 0 ? t.count(count) : ""}
      </p>
      {count > 0 && (
        <section
          aria-labelledby={countId}
          // Stuck to the bottom of the viewport as the form's buttons are, and dressed as they are.
          className={cn(styles.bar, "sticky bottom-0 z-20 order-last")}
        >
          <div className={cn(PANEL_CLASS, styles.surface, "flex flex-col gap-2 max-medium:px-2.5")}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p id={countId} className="text-sm font-semibold whitespace-nowrap">
                {t.count(count)}
              </p>
              {canSelectAllMatching && (
                <Button
                  variant="link"
                  onClick={handleSelectAllMatchingClick}
                  className={cn(BUTTON_CLASS, "px-0")}
                >
                  {t.selectAllMatching(matchingCount)}
                </Button>
              )}
              <div className="flex flex-wrap items-center gap-2 max-medium:w-full medium:ml-auto">
                <BulkStatusMenu
                  statuses={selected.map(({ status }) => status)}
                  isDisabled={isPending}
                  buttonClassName={BUTTON_CLASS}
                  onSelect={handleStatusSelect}
                />
                <ReadOnlyExplanation explanation={archiveExplanation} side="top">
                  <Button
                    variant="outline"
                    disabled={isPending}
                    onClick={handleArchiveClick}
                    className={BUTTON_CLASS}
                  >
                    {isArchived ? t.unarchive : t.archive}
                  </Button>
                </ReadOnlyExplanation>
                <BulkDeleteButton
                  count={count}
                  isDisabled={isPending}
                  buttonClassName={BUTTON_CLASS}
                  onDelete={handleDelete}
                />
                <Button
                  variant="ghost"
                  onClick={handleClearClick}
                  className={cn(BUTTON_CLASS, "max-medium:ml-auto")}
                >
                  {t.clear}
                </Button>
              </div>
            </div>
            {notice !== null && !isPending && (
              <p role="alert" className="text-sm text-destructive">
                {notice}
              </p>
            )}
          </div>
        </section>
      )}
    </>
  );
}
