"use client";

import { InfoIcon } from "@/ui/icons/InfoIcon";
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "./ReadOnlyExplanation";
import { useReadOnlyExplanation } from "./ReadOnlyProvider";

const t = messages.readOnly.band;

export type DemoBandProps = {
  /** Ends the demo session and returns to the landing page. */
  leave: () => Promise<void>;
};

/** Under the header bar while in the demo: what it is, the explanation, and the way out. */
export function DemoBand({ leave }: DemoBandProps) {
  const explanation = useReadOnlyExplanation();
  const { isOpen, show, hide } = explanation;

  function handleSummaryClick() {
    if (isOpen) {
      hide();
    } else {
      show();
    }
  }

  return (
    <div className="bg-primary text-primary-foreground">
      <div className="flex min-h-10 items-center justify-between gap-x-5 gap-y-2 px-6 py-1">
        <ReadOnlyExplanation explanation={explanation} className="min-w-0 flex-1">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            onClick={handleSummaryClick}
            className="group flex min-h-8 w-full flex-wrap items-baseline gap-x-3 gap-y-1.5 rounded-xs py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground"
          >
            <span className="font-[family-name:var(--font-tomorrow-bold)] text-base font-bold tracking-[.05em] uppercase">
              {t.mode}
            </span>
            <span className="text-[13px] font-semibold underline-offset-3 group-hover:underline">
              {t.summary}
            </span>
            <InfoIcon className="size-4 self-center" />
          </button>
        </ReadOnlyExplanation>
        <form action={leave} className="flex shrink-0">
          <button
            type="submit"
            className="inline-flex h-7 items-center rounded-[3px] bg-primary-foreground px-3 text-[13px] font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
          >
            {t.leave}
          </button>
        </form>
      </div>
    </div>
  );
}
