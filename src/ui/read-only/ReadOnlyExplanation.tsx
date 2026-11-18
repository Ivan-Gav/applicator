"use client";

import { type ReactNode, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/kit/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/ui/kit/popover";
import { messages } from "@/ui/messages";
import type { ReadOnlyExplanationState } from "./ReadOnlyProvider";

export type ReadOnlyExplanationProps = {
  explanation: ReadOnlyExplanationState;
  /** Below the control unless there is no room; "top" where it sits at the bottom of a form. */
  side?: "top" | "bottom";
  /** "end" for icon buttons in a table's last column. */
  align?: "start" | "end";
  className?: string;
  /** The control; it, or the first focusable element in it, takes focus back on close. */
  children: ReactNode;
};

const t = messages.readOnly;

const focusable = "button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])";

/**
 * The popover saying that nothing is saved, anchored to the control that would
 * have written. For a user who may write it renders the control alone.
 */
export function ReadOnlyExplanation({
  explanation,
  side = "bottom",
  align = "start",
  className,
  children,
}: ReadOnlyExplanationProps) {
  const anchor = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  // Closed by a click or focus elsewhere: focus stays where the user put it.
  const leftOutside = useRef(false);
  const descriptionId = useId();

  if (!explanation.readOnly) {
    return children;
  }

  return (
    <Popover
      open={explanation.open}
      onOpenChange={(open) => (open ? explanation.show() : explanation.hide())}
    >
      <PopoverAnchor ref={anchor} className={cn("inline-flex", className)}>
        {children}
      </PopoverAnchor>
      <PopoverContent
        ref={content}
        // Inside the page's landmarks, beside the control.
        portalled={false}
        side={side}
        align={align}
        sideOffset={6}
        tabIndex={-1}
        aria-label={t.title}
        aria-describedby={descriptionId}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          content.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!leftOutside.current) {
            anchor.current?.querySelector<HTMLElement>(focusable)?.focus();
          }
          leftOutside.current = false;
        }}
        onInteractOutside={(event) => {
          // The control itself decides: it shows the popover again, or toggles it.
          if (event.target instanceof Node && anchor.current?.contains(event.target)) {
            event.preventDefault();
            return;
          }
          leftOutside.current = true;
        }}
        className="flex w-75 flex-col gap-1.5 rounded-[4px] border px-4 py-3.5 text-left ring-0"
      >
        <p className="text-sm font-semibold">{t.title}</p>
        <p id={descriptionId} className="text-[13px] leading-[1.45] text-muted-foreground">
          {t.description}
        </p>
        <div className="mt-1.5 flex gap-2">
          <Button asChild className={buttonClass}>
            <a href={explanation.repositoryHref}>{t.viewOnGithub}</a>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={explanation.hide}
            className={cn(buttonClass, "border-input bg-transparent dark:bg-transparent")}
          >
            {t.gotIt}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

const buttonClass = "h-8 rounded-[3px] px-3 text-[13px] font-semibold";
