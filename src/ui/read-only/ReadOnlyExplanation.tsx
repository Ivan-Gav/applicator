"use client";

import { type ReactNode, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/kit/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/ui/kit/popover";
import { messages } from "@/ui/messages";
import styles from "./read-only-explanation.module.css";
import type { ReadOnlyExplanationState } from "./ReadOnlyProvider";

const t = messages.readOnly;

const FOCUSABLE_SELECTOR =
  "button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])";
// On narrow the two share the width, at touch height.
const BUTTON_CLASS =
  "h-8 rounded-[3px] px-3 text-[13px] font-semibold max-wide:h-11 max-medium:flex-1";
// Where it would overflow, it is kept this far inside the viewport; on narrow it is docked instead.
const VIEWPORT_MARGIN_PX = 12;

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

/**
 * The popover saying that nothing is saved, anchored to the control that would
 * have written; on narrow, docked to the bottom of the viewport. For a user who
 * may write it renders the control alone.
 */
export function ReadOnlyExplanation({
  explanation,
  side = "bottom",
  align = "start",
  className,
  children,
}: ReadOnlyExplanationProps) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  // Closed by a click or focus elsewhere: focus stays where the user put it.
  const wasLeftOutsideRef = useRef(false);
  const descriptionId = useId();
  const { isReadOnly, isOpen, show, hide, repositoryHref } = explanation;

  function handleOpenChange(isOpening: boolean) {
    if (isOpening) {
      show();
    } else {
      hide();
    }
  }

  function handleGotItClick() {
    hide();
  }

  function handleOpenAutoFocus(event: Event) {
    event.preventDefault();
    contentRef.current?.focus();
  }

  function handleCloseAutoFocus(event: Event) {
    event.preventDefault();
    if (!wasLeftOutsideRef.current) {
      anchorRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)?.focus();
    }
    wasLeftOutsideRef.current = false;
  }

  function handleInteractOutside(event: Event) {
    // The control itself decides: it shows the popover again, or toggles it.
    if (event.target instanceof Node && anchorRef.current?.contains(event.target)) {
      event.preventDefault();
      return;
    }
    wasLeftOutsideRef.current = true;
  }

  if (!isReadOnly) {
    return children;
  }

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverAnchor ref={anchorRef} className={cn("inline-flex", className)}>
        {children}
      </PopoverAnchor>
      <PopoverContent
        ref={contentRef}
        // Inside the page's landmarks, beside the control.
        portalled={false}
        side={side}
        align={align}
        sideOffset={6}
        collisionPadding={VIEWPORT_MARGIN_PX}
        tabIndex={-1}
        aria-label={t.title}
        aria-describedby={descriptionId}
        onOpenAutoFocus={handleOpenAutoFocus}
        onCloseAutoFocus={handleCloseAutoFocus}
        onInteractOutside={handleInteractOutside}
        className={cn(
          styles.popover,
          "flex w-75 flex-col gap-1.5 rounded-[4px] border px-4 py-3.5 text-left whitespace-normal ring-0",
        )}
      >
        <p className="text-sm font-semibold">{t.title}</p>
        <p id={descriptionId} className="text-[13px] leading-[1.45] text-muted-foreground">
          {t.description}
        </p>
        <div className="mt-1.5 flex gap-2">
          <Button asChild className={BUTTON_CLASS}>
            <a href={repositoryHref}>{t.viewOnGithub}</a>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleGotItClick}
            className={cn(BUTTON_CLASS, "border-input bg-transparent dark:bg-transparent")}
          >
            {t.gotIt}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
