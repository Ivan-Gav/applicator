"use client";

import { useRef, useState, useTransition } from "react";
import type { ApplicationStatus, StatusChangeFailure } from "@/domain/application/model";
import { groupNextStatuses } from "@/domain/application/rules";
import type { StatusChange } from "@/domain/application/schema";
import { cn } from "@/lib/utils";
import { useIsHydrated } from "@/ui/hooks/use-is-hydrated";
import { useMenuContainer } from "@/ui/hooks/use-menu-container";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/ui/kit/dropdown-menu";
import { MenuShield } from "@/ui/MenuShield";
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "@/ui/read-only/ReadOnlyExplanation";
import { useReadOnlyExplanation } from "@/ui/read-only/ReadOnlyProvider";
import { StatusMenuItems } from "./StatusMenuItems";
import styles from "./StatusTag.module.css";

const t = messages.applications;
const statusChangeText = t.statusChange;

/** Resolves with `null` once stored, or with why the change was refused. */
export type ChangeStatus = (
  id: string,
  change: StatusChange,
) => Promise<StatusChangeFailure | null>;

export const StatusTagSize = {
  List: "list",
  Page: "page",
} as const;
export type StatusTagSize = (typeof StatusTagSize)[keyof typeof StatusTagSize];

export type StatusTagProps = {
  /** Only what the tag uses: these props go to the browser with every row. */
  application: { id: string; name: string; status: ApplicationStatus };
  changeStatus: ChangeStatus;
  size?: StatusTagSize;
};

/**
 * The status, and the control that changes it: a menu of every other status,
 * the likely next ones first, applied at once.
 */
export function StatusTag({
  application,
  changeStatus,
  size = StatusTagSize.List,
}: StatusTagProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();
  const isHydrated = useIsHydrated();
  const { menuContainer, triggerRef } = useMenuContainer();
  const explanation = useReadOnlyExplanation();
  // A read-only user's choice, explained at the tag once the menu has closed.
  const shouldExplainOnCloseRef = useRef(false);
  const { id, name, status } = application;
  const label = t.status[status];
  const tagClass = cn(styles.tag, size === StatusTagSize.Page && styles.page);

  function handleStatusSelect(nextStatus: ApplicationStatus) {
    if (explanation.isReadOnly) {
      shouldExplainOnCloseRef.current = true;
      return;
    }
    setFailure(null);
    startSaving(async () => {
      try {
        const refusal = await changeStatus(id, { status: nextStatus });
        if (refusal !== null) {
          setFailure(statusChangeText.failure[refusal]);
        }
      } catch {
        setFailure(statusChangeText.failed);
      }
    });
  }

  // The shield closes the menu on its click; closing on pointerdown would
  // remove it before the click, which would land on the page behind.
  function handlePointerDownOutside(event: Event) {
    event.preventDefault();
  }

  function handleCloseAutoFocus(event: Event) {
    if (shouldExplainOnCloseRef.current) {
      shouldExplainOnCloseRef.current = false;
      // The popover takes focus now and gives it back to the tag.
      event.preventDefault();
      explanation.show();
    }
  }

  function handleShieldClose() {
    setIsOpen(false);
  }

  return (
    <div className="flex flex-col items-start gap-1">
      {/* Not modal: a modal menu aria-hides the rest of the page while it stays
          focusable. The shield below blocks the page instead. */}
      <DropdownMenu modal={false} open={isOpen} onOpenChange={setIsOpen}>
        <ReadOnlyExplanation explanation={explanation}>
          <DropdownMenuTrigger asChild>
            <button
              ref={triggerRef}
              type="button"
              data-status={status}
              className={tagClass}
              disabled={isSaving || !isHydrated}
              aria-label={statusChangeText.trigger(label, name)}
            >
              <span>{label}</span>
              <svg
                aria-hidden
                focusable="false"
                width="8"
                height="8"
                viewBox="0 0 8 8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="shrink-0 opacity-80"
              >
                <path d="M1 2.5l3 3 3-3" />
              </svg>
            </button>
          </DropdownMenuTrigger>
        </ReadOnlyExplanation>
        <DropdownMenuContent
          container={menuContainer}
          onPointerDownOutside={handlePointerDownOutside}
          onCloseAutoFocus={handleCloseAutoFocus}
          className="w-auto min-w-44"
        >
          <StatusMenuItems
            current={status}
            nextStatuses={groupNextStatuses([status])}
            onSelect={handleStatusSelect}
          />
        </DropdownMenuContent>
      </DropdownMenu>
      <MenuShield isOpen={isOpen} container={menuContainer} onClose={handleShieldClose} />
      {failure !== null && (
        <p role="alert" className="text-xs text-destructive">
          {failure}
        </p>
      )}
    </div>
  );
}
