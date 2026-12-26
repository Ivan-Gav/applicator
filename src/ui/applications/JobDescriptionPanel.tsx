"use client";

import { type KeyboardEvent, useRef, useState } from "react";
import type { UseFormRegister } from "react-hook-form";
import type { RejectedValue } from "@/domain/application/json";
import type { CreateApplicationInput } from "@/domain/application/schema";
import { cn } from "@/lib/utils";
import { FieldError } from "@/ui/kit/field";
import { Textarea } from "@/ui/kit/textarea";
import { messages } from "@/ui/messages";
import {
  SEGMENTED_ITEM_CLASS,
  SEGMENTED_ITEM_OFF_CLASS,
  SEGMENTED_ITEM_ON_CLASS,
  SEGMENTED_TRACK_CLASS,
} from "@/ui/segmented";
import { FormPanel } from "./FormPanel";
import { JobDescriptionSheet } from "./JobDescriptionSheet";
import { LeaveEmptyButton } from "./LeaveEmptyButton";
import { JobDescriptionView, jobDescriptionViews } from "./job-description-view";
import { toPastedValueError } from "./pasted-values";

const t = messages.applications.form.jobDescription;
const FIELD_ID = "jobDescription";
const ERROR_ID = `${FIELD_ID}-error`;
const VIEW_PANEL_ID = "job-description-view";

function toTabId(view: JobDescriptionView) {
  return `job-description-tab-${view}`;
}

export type JobDescriptionPanelProps = {
  register: UseFormRegister<CreateApplicationInput>;
  /** The field's current text. */
  text: string;
  /** Whether the text fails the schema. */
  isInvalid: boolean;
  /** Values pasted into the field that it rejected. */
  pastedValues: readonly RejectedValue[];
  /** Accepts the field empty, dropping its pasted values. */
  onLeaveEmpty: () => void;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  view: JobDescriptionView;
  onViewChange: (view: JobDescriptionView) => void;
};

export function JobDescriptionPanel({
  register,
  text,
  isInvalid,
  pastedValues,
  onLeaveEmpty,
  isOpen,
  onOpenChange,
  view,
  onViewChange,
}: JobDescriptionPanelProps) {
  const tabRefs = useRef<Partial<Record<JobDescriptionView, HTMLButtonElement | null>>>({});
  // A long text is slow to render, so it waits until the panel is first opened.
  const [hasBeenOpen, setHasBeenOpen] = useState(isOpen);
  if (isOpen && !hasBeenOpen) {
    setHasBeenOpen(true);
  }
  const hasText = text.trim() !== "";
  const hasPastedValues = pastedValues.length > 0;
  const isMarked = isInvalid || hasPastedValues;
  const fieldErrors = [
    ...(isInvalid ? [{ message: t.error }] : []),
    ...pastedValues.map(toPastedValueError),
  ];
  // Nothing to read until there is text.
  const shownView = hasText ? view : JobDescriptionView.Edit;

  function isAvailable(tab: JobDescriptionView) {
    return tab === JobDescriptionView.Edit || hasText;
  }

  function handleTabClick(tab: JobDescriptionView) {
    if (isAvailable(tab)) {
      onViewChange(tab);
    }
  }

  // Arrow keys, Home and End move between the two tabs; an available one is also chosen.
  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, tab: JobDescriptionView) {
    const last = jobDescriptionViews.length - 1;
    const index = jobDescriptionViews.indexOf(tab);
    const nextIndexByKey: Partial<Record<string, number>> = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    };
    const nextIndex = nextIndexByKey[event.key];
    const next = nextIndex === undefined ? undefined : jobDescriptionViews[nextIndex];
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    tabRefs.current[next]?.focus();
    handleTabClick(next);
  }

  return (
    <FormPanel title={t.title} isEmpty={!hasText} isOpen={isOpen} onOpenChange={onOpenChange}>
      <div className="mt-3 flex flex-col gap-3">
        <div
          role="tablist"
          aria-label={t.viewLabel}
          className={cn(
            SEGMENTED_TRACK_CLASS,
            "self-start max-medium:grid max-medium:grid-cols-2 max-medium:self-stretch",
          )}
        >
          {jobDescriptionViews.map((tab) => {
            const isSelected = tab === shownView;
            const isTabAvailable = isAvailable(tab);
            return (
              <button
                key={tab}
                ref={(element) => {
                  tabRefs.current[tab] = element;
                }}
                type="button"
                role="tab"
                id={toTabId(tab)}
                aria-selected={isSelected}
                aria-controls={VIEW_PANEL_ID}
                aria-disabled={isTabAvailable ? undefined : true}
                tabIndex={isSelected ? 0 : -1}
                className={cn(
                  SEGMENTED_ITEM_CLASS,
                  "inline-flex h-7.5 items-center justify-center py-0 max-wide:h-9.5",
                  isSelected ? SEGMENTED_ITEM_ON_CLASS : SEGMENTED_ITEM_OFF_CLASS,
                  isSelected && "dark:bg-background",
                  !isTabAvailable && "cursor-default opacity-45 hover:text-muted-foreground",
                )}
                onClick={() => handleTabClick(tab)}
                onKeyDown={(event) => handleTabKeyDown(event, tab)}
              >
                {t[tab]}
              </button>
            );
          })}
        </div>

        <div role="tabpanel" id={VIEW_PANEL_ID} aria-labelledby={toTabId(shownView)}>
          {shownView === JobDescriptionView.Read ? (
            hasBeenOpen && <JobDescriptionSheet text={text} />
          ) : (
            <div className="flex flex-col gap-1.5">
              <Textarea
                id={FIELD_ID}
                aria-label={t.label}
                placeholder={t.placeholder}
                spellCheck={false}
                aria-invalid={isMarked ? true : undefined}
                aria-describedby={isMarked ? ERROR_ID : undefined}
                className="h-90 min-h-40 resize-y px-3.5 py-3 font-mono text-[13px] leading-[1.6] field-sizing-fixed placeholder:font-sans placeholder:text-sm max-medium:h-80 md:text-[13px]"
                {...register("jobDescription")}
              />
              <FieldError id={ERROR_ID} errors={fieldErrors} />
              {hasPastedValues && <LeaveEmptyButton field={t.label} onClick={onLeaveEmpty} />}
            </div>
          )}
        </div>
      </div>
    </FormPanel>
  );
}
