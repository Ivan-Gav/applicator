"use client";

import type { ReactNode, SyntheticEvent } from "react";
import { cn } from "@/lib/utils";
import { PANEL_CLASS, PANEL_SUMMARY_CLASS } from "./panel";

export type FormPanelProps = {
  title: string;
  /** Shown at the end of the title line; empty for none. */
  summary?: string;
  /** For figures, which read better in a fixed-width face. */
  isSummaryMonospaced?: boolean;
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
  isOpen,
  onOpenChange,
  children,
}: FormPanelProps) {
  function handleToggle(event: SyntheticEvent<HTMLDetailsElement>) {
    onOpenChange?.(event.currentTarget.open);
  }

  return (
    <details open={isOpen} onToggle={handleToggle} className={PANEL_CLASS}>
      <summary className={PANEL_SUMMARY_CLASS}>
        <span>{title}</span>
        {summary !== "" && (
          <span
            className={cn(
              "text-[13px] font-normal text-muted-foreground",
              isSummaryMonospaced && "font-mono",
            )}
          >
            {summary}
          </span>
        )}
      </summary>
      {children}
    </details>
  );
}
