"use client";

import { type FormEvent, useId, useState, useTransition } from "react";
import { DocumentDeleteFailure, type DocumentUploadOutcome } from "@/domain/document/model";
import { documentFormField, documentTitleSchema } from "@/domain/document/schema";
import { cn } from "@/lib/utils";
import { awaitingHydrationClass, useHydrated } from "@/ui/hooks/use-hydrated";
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/ui/kit/dialog";
import { Field, FieldError, FieldLabel } from "@/ui/kit/field";
import { Input } from "@/ui/kit/input";
import { destructiveIconButtonClass, iconButtonClass } from "@/ui/icon-button";
import { IconTooltip } from "@/ui/IconTooltip";
import { DeleteIcon } from "@/ui/icons/DeleteIcon";
import { DownloadIcon } from "@/ui/icons/DownloadIcon";
import { RenameIcon } from "@/ui/icons/RenameIcon";
import { VersionAddIcon } from "@/ui/icons/VersionAddIcon";
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "@/ui/read-only/ReadOnlyExplanation";
import { explainInstead, useReadOnlyExplanation } from "@/ui/read-only/ReadOnlyProvider";
import type { DocumentUseRow } from "./document-row-data";
import { InUseDialogContent } from "./InUseDialog";
import { UploadForm } from "./UploadForm";

/** The actions on one document, bound to it. */
export type DocumentActionHandlers = {
  addVersion: (form: FormData) => Promise<DocumentUploadOutcome>;
  /** Whether the title was taken. */
  rename: (title: string) => Promise<boolean>;
  /** Resolves with why nothing was deleted, or null. */
  delete: () => Promise<DocumentDeleteFailure | null>;
};

export type DocumentRowActionsProps = {
  title: string;
  /** Where the chosen version is saved from. */
  downloadHref: string;
  /** How many versions go with the document, for the confirmation; null when it has none to tell apart. */
  versionCount: number | null;
  /** The applications holding the document; while any do, Delete explains why it cannot. */
  uses: readonly DocumentUseRow[];
  actions: Pick<DocumentActionHandlers, "rename" | "delete">;
};

const t = messages.documents;
const iconSize = "size-5";

/** Download, rename and delete, as icon buttons. */
export function DocumentRowActions({
  title,
  downloadHref,
  versionCount,
  uses,
  actions,
}: DocumentRowActionsProps) {
  const [failure, setFailure] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <IconTooltip label={t.actions.download}>
          <Button asChild variant="ghost" size="icon" className={iconButtonClass}>
            <a href={downloadHref} aria-label={t.actions.label(t.actions.download, title)}>
              <DownloadIcon className={iconSize} />
            </a>
          </Button>
        </IconTooltip>
        <RenameDialog title={title} rename={actions.rename} />
        <DeleteDialog
          title={title}
          versionCount={versionCount}
          uses={uses}
          remove={actions.delete}
          onFailure={setFailure}
        />
      </div>
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
    </div>
  );
}

/** An icon trigger's props: disabled until hydration, which its handler needs, yet keeping its look. */
function useIconTrigger(className = iconButtonClass) {
  const hydrated = useHydrated();
  return { disabled: !hydrated, className: cn(className, !hydrated && awaitingHydrationClass) };
}

/** Adds a version through the upload form, as an icon button. */
export function AddVersionDialog({
  title,
  addVersion,
}: {
  title: string;
  addVersion: DocumentActionHandlers["addVersion"];
}) {
  const [open, setOpen] = useState(false);
  const trigger = useIconTrigger();
  const explanation = useReadOnlyExplanation();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <ReadOnlyExplanation explanation={explanation} align="end">
        <IconTooltip label={t.actions.addVersion}>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.actions.label(t.actions.addVersion, title)}
              onClick={(event) => explainInstead(event, explanation)}
              {...trigger}
            >
              <VersionAddIcon className={iconSize} />
            </Button>
          </DialogTrigger>
        </IconTooltip>
      </ReadOnlyExplanation>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t.versionDialog.title(title)}</DialogTitle>
          <DialogDescription>{t.versionDialog.description}</DialogDescription>
        </DialogHeader>
        <UploadForm submit={addVersion} onStored={() => setOpen(false)} withDetails={false} />
      </DialogContent>
    </Dialog>
  );
}

function RenameDialog({
  title,
  rename,
}: {
  title: string;
  rename: DocumentActionHandlers["rename"];
}) {
  const id = useId();
  const trigger = useIconTrigger();
  const [open, setOpen] = useState(false);
  const [rejected, setRejected] = useState(false);
  const [saving, startSaving] = useTransition();
  const explanation = useReadOnlyExplanation();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const entered = documentTitleSchema.safeParse(
      new FormData(event.currentTarget).get(documentFormField.title),
    );
    if (!entered.success) {
      setRejected(true);
      return;
    }
    startSaving(async () => {
      try {
        const renamed = await rename(entered.data);
        setRejected(!renamed);
        if (renamed) {
          setOpen(false);
        }
      } catch {
        setRejected(true);
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setRejected(false);
      }}
    >
      <ReadOnlyExplanation explanation={explanation} align="end">
        <IconTooltip label={t.actions.rename}>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.actions.label(t.actions.rename, title)}
              onClick={(event) => explainInstead(event, explanation)}
              {...trigger}
            >
              <RenameIcon className={iconSize} />
            </Button>
          </DialogTrigger>
        </IconTooltip>
      </ReadOnlyExplanation>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.renameDialog.title}</DialogTitle>
        </DialogHeader>
        <form noValidate onSubmit={save} className="flex flex-col gap-4">
          <Field data-invalid={rejected}>
            <FieldLabel htmlFor={`${id}-title`}>{t.form.title}</FieldLabel>
            <Input
              id={`${id}-title`}
              name={documentFormField.title}
              defaultValue={title}
              maxLength={200}
              aria-invalid={rejected}
              aria-describedby={rejected ? `${id}-error` : undefined}
            />
            {rejected && <FieldError id={`${id}-error`}>{t.renameDialog.rejected}</FieldError>}
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={saving}>
                {t.renameDialog.cancel}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={saving}>
              {saving ? t.renameDialog.saving : t.renameDialog.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  title,
  versionCount,
  uses,
  remove,
  onFailure,
}: {
  title: string;
  versionCount: number | null;
  uses: readonly DocumentUseRow[];
  remove: DocumentActionHandlers["delete"];
  onFailure: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useIconTrigger(destructiveIconButtonClass);
  const [deleting, startDeleting] = useTransition();
  const explanation = useReadOnlyExplanation();

  // The dialog stays open until the deletion settles.
  function confirm() {
    startDeleting(async () => {
      try {
        const refused = await remove();
        if (refused === DocumentDeleteFailure.InUse) {
          onFailure(t.actions.inUse);
        }
      } catch {
        onFailure(t.actions.failed);
      }
      setOpen(false);
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <ReadOnlyExplanation explanation={explanation} align="end">
        <IconTooltip label={t.actions.delete}>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.actions.label(t.actions.delete, title)}
              onClick={(event) => explainInstead(event, explanation)}
              {...trigger}
            >
              <DeleteIcon className={iconSize} />
            </Button>
          </AlertDialogTrigger>
        </IconTooltip>
      </ReadOnlyExplanation>
      {uses.length > 0 ? (
        <InUseDialogContent title={title} uses={uses} onClose={() => setOpen(false)} />
      ) : (
        <AlertDialogContent
          // A click outside cancels, as Cancel does, unless the deletion is under way.
          onOverlayClick={() => {
            if (!deleting) {
              setOpen(false);
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deleteDialog.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.deleteDialog.description(title, versionCount)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.deleteDialog.cancel}</AlertDialogCancel>
            <Button variant="destructive" disabled={deleting} onClick={confirm}>
              {deleting ? t.deleteDialog.deleting : t.deleteDialog.confirm}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
}
