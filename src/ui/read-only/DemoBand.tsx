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
      {/* Narrow: one 36px row; the sentence is left to the popover the button opens. */}
      <div className="flex items-center justify-between gap-x-2.5 gap-y-2 py-0 pr-2 pl-4 max-medium:h-9 medium:min-h-10 medium:gap-x-5 medium:px-6 medium:py-1">
        <ReadOnlyExplanation explanation={explanation} className="min-w-0 flex-1">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            onClick={handleSummaryClick}
            className="group flex w-full flex-wrap items-baseline gap-x-3 gap-y-1.5 rounded-xs text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground max-medium:h-9 max-medium:flex-nowrap max-medium:items-center max-medium:gap-x-2 max-wide:relative max-wide:before:absolute max-wide:before:inset-x-0 max-wide:before:-inset-y-1.5 medium:min-h-8 medium:py-1"
          >
            <span className="font-[family-name:var(--font-tomorrow-bold)] text-[15px] font-bold tracking-[.05em] whitespace-nowrap uppercase medium:text-base">
              {t.mode}
            </span>
            <span className="text-[13px] font-semibold underline-offset-3 group-hover:underline max-medium:hidden">
              {t.summary}
            </span>
            <InfoIcon className="size-4 shrink-0 self-center" />
          </button>
        </ReadOnlyExplanation>
        <form action={leave} className="flex shrink-0">
          <button
            type="submit"
            aria-label={t.leave}
            // Below wide the hit area is 44px tall around the drawing.
            className="inline-flex h-7 items-center rounded-[3px] max-wide:relative max-wide:before:absolute max-wide:before:inset-x-0 max-wide:before:-inset-y-2 bg-primary-foreground px-3 text-[13px] font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
          >
            <span className="medium:hidden">{t.leaveShort}</span>
            <span className="max-medium:hidden">{t.leave}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
