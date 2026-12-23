"use client";

import { cn } from "@/lib/utils";
import { AWAITING_HYDRATION_CLASS, useIsHydrated } from "@/ui/hooks/use-is-hydrated";
import { Checkbox } from "@/ui/kit/checkbox";
import { messages } from "@/ui/messages";
import { useApplicationSelection } from "./ApplicationSelectionProvider";
import { SELECT_CHECKBOX_CLASS } from "./select-checkbox";

const t = messages.applications.selection;

export type SelectRowCheckboxProps = {
  id: string;
  /** The application's name, as the row's link reads it. */
  name: string;
};

export function SelectRowCheckbox({ id, name }: SelectRowCheckboxProps) {
  const { isSelected, setIsSelected } = useApplicationSelection();
  const isHydrated = useIsHydrated();

  function handleCheckedChange(checked: boolean | "indeterminate") {
    setIsSelected(id, checked === true);
  }

  return (
    <Checkbox
      checked={isSelected(id)}
      onCheckedChange={handleCheckedChange}
      disabled={!isHydrated}
      aria-label={t.row(name)}
      className={cn(SELECT_CHECKBOX_CLASS, !isHydrated && AWAITING_HYDRATION_CLASS)}
    />
  );
}
