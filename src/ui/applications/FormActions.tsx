"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useKeyboardInset } from "@/ui/hooks/use-keyboard-inset";
import styles from "./form-actions.module.css";
import { PANEL_CLASS } from "./panel";

export type FormActionsProps = {
  children: ReactNode;
};

/**
 * The form's buttons, kept at the bottom of the viewport until the page is
 * scrolled to their own place. They stick within the nearest ancestor that has
 * a box: the page's column, as the form itself is `display: contents`.
 */
export function FormActions({ children }: FormActionsProps) {
  const keyboardInset = useKeyboardInset();

  return (
    <div
      style={{ bottom: keyboardInset }}
      className={cn(
        PANEL_CLASS,
        styles.actions,
        // Under the form's suggestion lists (z-20) and the header (z-40).
        "sticky z-10 -mt-3.5 grid grid-cols-[repeat(2,minmax(min-content,1fr))] gap-2.5 max-medium:px-2.5 medium:flex medium:flex-wrap medium:items-center",
      )}
    >
      {children}
    </div>
  );
}
