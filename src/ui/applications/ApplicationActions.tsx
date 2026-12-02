"use client";

import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import { AWAITING_HYDRATION_CLASS, useIsHydrated } from "@/ui/hooks/use-is-hydrated";
import { DESTRUCTIVE_ICON_BUTTON_CLASS, ICON_BUTTON_CLASS } from "@/ui/icon-button";
import { IconTooltip } from "@/ui/IconTooltip";
import { ArchiveIcon } from "@/ui/icons/ArchiveIcon";
import { DeleteIcon } from "@/ui/icons/DeleteIcon";
import { RestoreIcon } from "@/ui/icons/RestoreIcon";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/ui/kit/alert-dialog";
import { Button } from "@/ui/kit/button";
import { DIALOG_FOOTER_CLASS } from "@/ui/dialog-footer";
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "@/ui/read-only/ReadOnlyExplanation";
import { explainInstead, useReadOnlyExplanation } from "@/ui/read-only/ReadOnlyProvider";

const t = messages.applications.actions;
const deleteDialogText = messages.applications.deleteDialog;

export type ApplicationActionHandlers = {
  archive: (id: string) => Promise<void>;
  unarchive: (id: string) => Promise<void>;
  delete: (id: string) => Promise<void>;
};

export type ApplicationActionsProps = {
  /** Only what the actions use: the row is rendered on the server, and these props go to the browser. */
  application: { id: string; name: string; isArchived: boolean };
  actions: ApplicationActionHandlers;
};

export function ApplicationActions({ application, actions }: ApplicationActionsProps) {
  const { id, name, isArchived } = application;
  const [hasFailed, setHasFailed] = useState(false);
  const [isArchiving, startArchiving] = useTransition();
  const [isDeleting, startDeleting] = useTransition();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const isHydrated = useIsHydrated();
  const archiveExplanation = useReadOnlyExplanation();
  const deleteExplanation = useReadOnlyExplanation();
  const archiveLabel = isArchived ? t.unarchive : t.archive;

  function handleArchiveClick() {
    if (archiveExplanation.isReadOnly) {
      archiveExplanation.show();
      return;
    }
    setHasFailed(false);
    startArchiving(async () => {
      try {
        await (isArchived ? actions.unarchive(id) : actions.archive(id));
      } catch {
        setHasFailed(true);
      }
    });
  }

  // The dialog stays open until the deletion settles.
  function handleConfirmDelete() {
    setHasFailed(false);
    startDeleting(async () => {
      try {
        await actions.delete(id);
        setIsConfirmOpen(false);
      } catch {
        setIsConfirmOpen(false);
        setHasFailed(true);
      }
    });
  }

  // A click outside cancels, as Cancel does, unless the deletion is under way.
  function handleOverlayClick() {
    if (!isDeleting) {
      setIsConfirmOpen(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <ReadOnlyExplanation explanation={archiveExplanation} align="end">
          <IconTooltip label={archiveLabel}>
            <Button
              variant="ghost"
              size="icon"
              disabled={isArchiving || !isHydrated}
              className={cn(ICON_BUTTON_CLASS, !isHydrated && AWAITING_HYDRATION_CLASS)}
              aria-label={t.label(archiveLabel, name)}
              onClick={handleArchiveClick}
            >
              {isArchived ? (
                <RestoreIcon className="size-5 max-medium:size-7.5" />
              ) : (
                <ArchiveIcon className="size-5 max-medium:size-7.5" />
              )}
            </Button>
          </IconTooltip>
        </ReadOnlyExplanation>
        <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
          <ReadOnlyExplanation explanation={deleteExplanation} align="end">
            <IconTooltip label={t.delete}>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={!isHydrated}
                  className={cn(
                    DESTRUCTIVE_ICON_BUTTON_CLASS,
                    !isHydrated && AWAITING_HYDRATION_CLASS,
                  )}
                  aria-label={t.label(t.delete, name)}
                  onClick={(event) => explainInstead(event, deleteExplanation)}
                >
                  <DeleteIcon className="size-5 max-medium:size-7.5" />
                </Button>
              </AlertDialogTrigger>
            </IconTooltip>
          </ReadOnlyExplanation>
          <AlertDialogContent onOverlayClick={handleOverlayClick}>
            <AlertDialogHeader>
              <AlertDialogTitle>{deleteDialogText.title}</AlertDialogTitle>
              <AlertDialogDescription>{deleteDialogText.description(name)}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className={DIALOG_FOOTER_CLASS}>
              <AlertDialogCancel>{deleteDialogText.cancel}</AlertDialogCancel>
              <Button variant="destructive" disabled={isDeleting} onClick={handleConfirmDelete}>
                {isDeleting ? deleteDialogText.deleting : deleteDialogText.confirm}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {hasFailed && (
        <p role="alert" className="text-sm text-destructive">
          {t.failed}
        </p>
      )}
    </div>
  );
}
