"use client";

import { useState, useTransition } from "react";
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
import { awaitingHydrationClass, useHydrated } from "@/ui/hooks/use-hydrated";
import { IconTooltip } from "@/ui/IconTooltip";
import { ArchiveIcon } from "@/ui/icons/ArchiveIcon";
import { DeleteIcon } from "@/ui/icons/DeleteIcon";
import { RestoreIcon } from "@/ui/icons/RestoreIcon";
import { Button } from "@/ui/kit/button";
import { cn } from "@/lib/utils";
import { destructiveIconButtonClass, iconButtonClass } from "@/ui/icon-button";
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "@/ui/read-only/ReadOnlyExplanation";
import { explainInstead, useReadOnlyExplanation } from "@/ui/read-only/ReadOnlyProvider";

export type ApplicationActionHandlers = {
  archive: (id: string) => Promise<void>;
  unarchive: (id: string) => Promise<void>;
  delete: (id: string) => Promise<void>;
};

export type ApplicationActionsProps = {
  /** Only what the actions use: the row is rendered on the server, and these props go to the browser. */
  application: { id: string; name: string; archived: boolean };
  actions: ApplicationActionHandlers;
};

const t = messages.applications.actions;
const d = messages.applications.deleteDialog;

export function ApplicationActions({ application, actions }: ApplicationActionsProps) {
  const { name, archived } = application;
  const [failed, setFailed] = useState(false);
  const [archiving, startArchiving] = useTransition();
  const [deleting, startDeleting] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const hydrated = useHydrated();
  const archiveExplanation = useReadOnlyExplanation();
  const deleteExplanation = useReadOnlyExplanation();

  function toggleArchived() {
    if (archiveExplanation.readOnly) {
      archiveExplanation.show();
      return;
    }
    setFailed(false);
    startArchiving(async () => {
      try {
        await (archived ? actions.unarchive(application.id) : actions.archive(application.id));
      } catch {
        setFailed(true);
      }
    });
  }

  // The dialog stays open until the deletion settles.
  function confirmDelete() {
    setFailed(false);
    startDeleting(async () => {
      try {
        await actions.delete(application.id);
        setConfirmOpen(false);
      } catch {
        setConfirmOpen(false);
        setFailed(true);
      }
    });
  }

  const archiveLabel = archived ? t.unarchive : t.archive;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <ReadOnlyExplanation explanation={archiveExplanation} align="end">
          <IconTooltip label={archiveLabel}>
            <Button
              variant="ghost"
              size="icon"
              disabled={archiving || !hydrated}
              className={cn(iconButtonClass, !hydrated && awaitingHydrationClass)}
              aria-label={t.label(archiveLabel, name)}
              onClick={toggleArchived}
            >
              {archived ? <RestoreIcon className="size-5" /> : <ArchiveIcon className="size-5" />}
            </Button>
          </IconTooltip>
        </ReadOnlyExplanation>
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <ReadOnlyExplanation explanation={deleteExplanation} align="end">
            <IconTooltip label={t.delete}>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={!hydrated}
                  className={cn(destructiveIconButtonClass, !hydrated && awaitingHydrationClass)}
                  aria-label={t.label(t.delete, name)}
                  onClick={(event) => explainInstead(event, deleteExplanation)}
                >
                  <DeleteIcon className="size-5" />
                </Button>
              </AlertDialogTrigger>
            </IconTooltip>
          </ReadOnlyExplanation>
          <AlertDialogContent
            // A click outside cancels, as Cancel does, unless the deletion is under way.
            onOverlayClick={() => {
              if (!deleting) {
                setConfirmOpen(false);
              }
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>{d.title}</AlertDialogTitle>
              <AlertDialogDescription>{d.description(name)}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{d.cancel}</AlertDialogCancel>
              <Button variant="destructive" disabled={deleting} onClick={confirmDelete}>
                {deleting ? d.deleting : d.confirm}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {t.failed}
        </p>
      )}
    </div>
  );
}
