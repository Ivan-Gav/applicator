"use client";

import { cn } from "@/lib/utils";
import { AWAITING_HYDRATION_CLASS, useIsHydrated } from "@/ui/hooks/use-is-hydrated";
import { Checkbox } from "@/ui/kit/checkbox";
import { messages } from "@/ui/messages";
import { useApplicationSelection } from "./ApplicationSelectionProvider";
import { SELECT_CHECKBOX_CLASS } from "./select-checkbox";

const t = messages.applications.selection;

/** The table header's checkbox: it ticks the rows loaded, not every matching one. */
export function SelectShownCheckbox() {
  const { shownCheckedState, toggleShown } = useApplicationSelection();
  const isHydrated = useIsHydrated();

  function handleCheckedChange() {
    toggleShown();
  }

  return (
    <Checkbox
      checked={shownCheckedState}
      onCheckedChange={handleCheckedChange}
      disabled={!isHydrated}
      aria-label={t.shown}
      className={cn(SELECT_CHECKBOX_CLASS, !isHydrated && AWAITING_HYDRATION_CLASS)}
    />
  );
}
