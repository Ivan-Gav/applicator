"use client";

import { useId } from "react";
import type { ApplicationStatus } from "@/domain/application/model";
import type { NextStatuses } from "@/domain/application/rules";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/ui/kit/dropdown-menu";
import { messages } from "@/ui/messages";
import { StatusSwatch } from "./StatusSwatch";

const t = messages.applications;
const statusChangeText = t.statusChange;

export type StatusMenuItemsProps = {
  /** The status moved from, when there is one; offered again it reads as another round. */
  current: ApplicationStatus | null;
  nextStatuses: NextStatuses;
  onSelect: (status: ApplicationStatus) => void;
};

/** A status menu's items: the likely moves, a separator, then every other status. */
export function StatusMenuItems({ current, nextStatuses, onSelect }: StatusMenuItemsProps) {
  const titleId = useId();
  const { likely, other } = nextStatuses;

  return (
    <DropdownMenuGroup aria-labelledby={titleId}>
      <DropdownMenuLabel id={titleId}>{statusChangeText.menuTitle}</DropdownMenuLabel>
      {likely.map((nextStatus) => (
        <DropdownMenuItem key={nextStatus} onSelect={() => onSelect(nextStatus)}>
          <StatusSwatch status={nextStatus} />
          {nextStatus === current
            ? statusChangeText.again(t.status[nextStatus])
            : t.status[nextStatus]}
        </DropdownMenuItem>
      ))}
      {likely.length > 0 && <DropdownMenuSeparator />}
      {other.map((nextStatus) => (
        <DropdownMenuItem key={nextStatus} onSelect={() => onSelect(nextStatus)}>
          <StatusSwatch status={nextStatus} />
          {t.status[nextStatus]}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}
