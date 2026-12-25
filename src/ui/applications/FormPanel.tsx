"use client";

import { ChevronDownIcon } from "lucide-react";
import type { ReactNode, SyntheticEvent } from "react";
import { cn } from "@/lib/utils";
import { AddCircleIcon } from "@/ui/icons/AddCircleIcon";
import { messages } from "@/ui/messages";
import styles from "./form-panel.module.css";
import { PANEL_CLASS, PANEL_SUMMARY_CLASS } from "./panel";

const t = messages.applications.form.panel;

export type FormPanelProps = {
  title: string;
  /** Shown at the end of the title line; empty for none. */
  summary?: string;
  /** For figures, which read better in a fixed-width face. */
  isSummaryMonospaced?: boolean;
  /** Whether the panel holds no data: closed, it offers to add some instead of a chevron. */
  isEmpty?: boolean;
  /** Controls whether it is open; left to the browser when absent. */
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  children: ReactNode;
};

/** A collapsible section of the form: a card whose title line opens it. */
export function FormPanel({
  title,
  summary = "",
  isSummaryMonospaced = false,
  isEmpty = false,
  isOpen,
  onOpenChange,
  children,
}: FormPanelProps) {
  function handleToggle(event: SyntheticEvent<HTMLDetailsElement>) {
    onOpenChange?.(event.currentTarget.open);
  }

  return (
    <details
      open={isOpen}
      onToggle={handleToggle}
      // Scrolled to below the sticky header and the band under it.
      className={cn(
        PANEL_CLASS,
        styles.panel,
        "group/panel scroll-mt-28 has-[>summary:hover]:border-input",
      )}
    >
      <summary className={cn(PANEL_SUMMARY_CLASS, "group/summary")}>
        <span className="shrink-0">{title}</span>
        <span className="flex min-w-0 items-center gap-3">
          {summary !== "" && (
            <span
              className={cn(
                "truncate text-[13px] font-normal text-muted-foreground",
                isSummaryMonospaced && "font-mono",
              )}
            >
              {summary}
            </span>
          )}
          {isEmpty && (
            <span className="inline-flex size-5 shrink-0 items-center justify-center text-foreground group-open/panel:hidden">
              <AddCircleIcon className="size-5" />
              <span className="sr-only">{t.add}</span>
            </span>
          )}
          <ChevronDownIcon
            aria-hidden
            absoluteStrokeWidth
            strokeWidth={1.6}
            className={cn(
              "size-3 shrink-0 text-muted-foreground transition-transform duration-150 group-open/panel:rotate-180 group-hover/summary:text-foreground motion-reduce:transition-none",
              isEmpty && "hidden group-open/panel:block",
            )}
          />
        </span>
      </summary>
      {children}
    </details>
  );
}
