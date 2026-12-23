"use client";

import { useRef, useState } from "react";
import type { ApplicationStatus } from "@/domain/application/model";
import { groupNextStatuses, isAnotherRound } from "@/domain/application/rules";
import type { BulkStatusChange } from "@/domain/application/schema";
import { useMenuContainer } from "@/ui/hooks/use-menu-container";
import { Button } from "@/ui/kit/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/ui/kit/dropdown-menu";
import { MenuShield } from "@/ui/MenuShield";
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "@/ui/read-only/ReadOnlyExplanation";
import { useReadOnlyExplanation } from "@/ui/read-only/ReadOnlyProvider";
import { StatusMenuItems } from "./StatusMenuItems";

const t = messages.applications.selection;

export type BulkStatusMenuProps = {
  /** The selected applications' statuses: shared, the menu is that status's own. */
  statuses: readonly ApplicationStatus[];
  isDisabled: boolean;
  buttonClassName: string;
  onSelect: (change: BulkStatusChange) => void;
};

/** "Change status" for the selection: the row's menu, opening upwards from the bar. */
export function BulkStatusMenu({
  statuses,
  isDisabled,
  buttonClassName,
  onSelect,
}: BulkStatusMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { menuContainer, triggerRef } = useMenuContainer();
  const explanation = useReadOnlyExplanation();
  // A read-only user's choice, explained at the button once the menu has closed.
  const shouldExplainOnCloseRef = useRef(false);

  function handleStatusSelect(status: ApplicationStatus) {
    if (explanation.isReadOnly) {
      shouldExplainOnCloseRef.current = true;
      return;
    }
    onSelect({ status, isAnotherRound: isAnotherRound(statuses, status) });
  }

  // The shield closes the menu on its click; closing on pointerdown would
  // remove it before the click, which would land on the page behind.
  function handlePointerDownOutside(event: Event) {
    event.preventDefault();
  }

  function handleCloseAutoFocus(event: Event) {
    if (shouldExplainOnCloseRef.current) {
      shouldExplainOnCloseRef.current = false;
      event.preventDefault();
      explanation.show();
    }
  }

  function handleShieldClose() {
    setIsOpen(false);
  }

  return (
    <>
      {/* Not modal, for the reason StatusTag gives. */}
      <DropdownMenu modal={false} open={isOpen} onOpenChange={setIsOpen}>
        <ReadOnlyExplanation explanation={explanation} side="top">
          <DropdownMenuTrigger asChild>
            <Button
              ref={triggerRef}
              variant="outline"
              disabled={isDisabled}
              className={buttonClassName}
            >
              {t.changeStatus}
            </Button>
          </DropdownMenuTrigger>
        </ReadOnlyExplanation>
        <DropdownMenuContent
          container={menuContainer}
          side="top"
          align="start"
          onPointerDownOutside={handlePointerDownOutside}
          onCloseAutoFocus={handleCloseAutoFocus}
          className="w-auto min-w-44"
        >
          <StatusMenuItems
            current={statuses[0] ?? null}
            nextStatuses={groupNextStatuses(statuses)}
            onSelect={handleStatusSelect}
          />
        </DropdownMenuContent>
      </DropdownMenu>
      <MenuShield isOpen={isOpen} container={menuContainer} onClose={handleShieldClose} />
    </>
  );
}
