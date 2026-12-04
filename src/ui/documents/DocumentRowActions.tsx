"use client";

import { type FormEvent, useId, useState, useTransition } from "react";
import {
  DocumentDeleteFailure,
  type DocumentUploadOutcome,
  MAX_DOCUMENT_TITLE_LENGTH,
} from "@/domain/document/model";
import { documentFormField, documentTitleSchema } from "@/domain/document/schema";
import { DESTRUCTIVE_ICON_BUTTON_CLASS, ICON_BUTTON_CLASS } from "@/ui/icon-button";
import { IconTooltip } from "@/ui/IconTooltip";
import { DeleteIcon } from "@/ui/icons/DeleteIcon";
import { DownloadIcon } from "@/ui/icons/DownloadIcon";
import { RenameIcon } from "@/ui/icons/RenameIcon";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/ui/kit/dialog";
import { Field, FieldError, FieldLabel } from "@/ui/kit/field";
import { Input } from "@/ui/kit/input";
import { DIALOG_FOOTER_CLASS } from "@/ui/dialog-footer";
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "@/ui/read-only/ReadOnlyExplanation";
import { explainInstead, useReadOnlyExplanation } from "@/ui/read-only/ReadOnlyProvider";
import type { DocumentUseRow } from "./document-row-data";
import { InUseDialogContent } from "./InUseDialogContent";
import { useIconTrigger } from "./use-icon-trigger";

const t = messages.documents;
// Half as large again in a card; the button stays 44px.
const ICON_SIZE_CLASS = "size-5 max-wide:size-7.5";

/** The actions on a document, each taking the document it acts on first. */
export type DocumentActionHandlers = {
  addVersion: (documentId: string, form: FormData) => Promise<DocumentUploadOutcome>;
  /** Whether the title was taken. */
  rename: (documentId: string, title: string) => Promise<boolean>;
  /** Resolves with why nothing was deleted, or null. */
  delete: (documentId: string) => Promise<DocumentDeleteFailure | null>;
};

export type DocumentRowActionsProps = {
  documentId: string;
  title: string;
  /** Where the chosen version is saved from. */
  downloadHref: string;
  /** How many versions go with the document, for the confirmation; null when it has none to tell apart. */
  versionCount: number | null;
  /** The applications holding the document; while any do, Delete explains why it cannot. */
  uses: readonly DocumentUseRow[];
  actions: Pick<DocumentActionHandlers, "rename" | "delete">;
};

/** Download, rename and delete, as icon buttons. */
export function DocumentRowActions({
  documentId,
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
          <Button asChild variant="ghost" size="icon" className={ICON_BUTTON_CLASS}>
            <a href={downloadHref} aria-label={t.actions.label(t.actions.download, title)}>
              <DownloadIcon className={ICON_SIZE_CLASS} />
            </a>
          </Button>
        </IconTooltip>
        <RenameDialog documentId={documentId} title={title} rename={actions.rename} />
        <DeleteDialog
          documentId={documentId}
          title={title}
          versionCount={versionCount}
          uses={uses}
          remove={actions.delete}
          onFailure={setFailure}
        />
      </div>
      {failure !== null && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
    </div>
  );
}

type RenameDialogProps = {
  documentId: string;
  title: string;
  rename: DocumentActionHandlers["rename"];
};

function RenameDialog({ documentId, title, rename }: RenameDialogProps) {
  const id = useId();
  const triggerProps = useIconTrigger();
  const [isOpen, setIsOpen] = useState(false);
  const [isRejected, setIsRejected] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const explanation = useReadOnlyExplanation();

  function handleOpenChange(isOpening: boolean) {
    setIsOpen(isOpening);
    setIsRejected(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const enteredTitle = documentTitleSchema.safeParse(
      new FormData(event.currentTarget).get(documentFormField.title),
    );
    if (!enteredTitle.success) {
      setIsRejected(true);
      return;
    }
    startSaving(async () => {
      try {
        const isRenamed = await rename(documentId, enteredTitle.data);
        setIsRejected(!isRenamed);
        if (isRenamed) {
          setIsOpen(false);
        }
      } catch {
        setIsRejected(true);
      }
    });
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <ReadOnlyExplanation explanation={explanation} align="end">
        <IconTooltip label={t.actions.rename}>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.actions.label(t.actions.rename, title)}
              onClick={(event) => explainInstead(event, explanation)}
              {...triggerProps}
            >
              <RenameIcon className={ICON_SIZE_CLASS} />
            </Button>
          </DialogTrigger>
        </IconTooltip>
      </ReadOnlyExplanation>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.renameDialog.title}</DialogTitle>
        </DialogHeader>
        <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field data-invalid={isRejected}>
            <FieldLabel htmlFor={`${id}-title`}>{t.form.title}</FieldLabel>
            <Input
              id={`${id}-title`}
              name={documentFormField.title}
              defaultValue={title}
              maxLength={MAX_DOCUMENT_TITLE_LENGTH}
              className="max-wide:h-11"
              aria-invalid={isRejected}
              aria-describedby={isRejected ? `${id}-error` : undefined}
            />
            {isRejected && <FieldError id={`${id}-error`}>{t.renameDialog.rejected}</FieldError>}
          </Field>
          <DialogFooter className={DIALOG_FOOTER_CLASS}>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={isSaving}>
                {t.renameDialog.cancel}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? t.renameDialog.saving : t.renameDialog.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type DeleteDialogProps = {
  documentId: string;
  title: string;
  versionCount: number | null;
  uses: readonly DocumentUseRow[];
  remove: DocumentActionHandlers["delete"];
  onFailure: (message: string) => void;
};

function DeleteDialog({
  documentId,
  title,
  versionCount,
  uses,
  remove,
  onFailure,
}: DeleteDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerProps = useIconTrigger(DESTRUCTIVE_ICON_BUTTON_CLASS);
  const [isDeleting, startDeleting] = useTransition();
  const explanation = useReadOnlyExplanation();

  // The dialog stays open until the deletion settles.
  function handleConfirmDelete() {
    startDeleting(async () => {
      try {
        const refusal = await remove(documentId);
        if (refusal === DocumentDeleteFailure.InUse) {
          onFailure(t.actions.inUse);
        }
      } catch {
        onFailure(t.actions.failed);
      }
      setIsOpen(false);
    });
  }

  function handleClose() {
    setIsOpen(false);
  }

  // A click outside cancels, as Cancel does, unless the deletion is under way.
  function handleOverlayClick() {
    if (!isDeleting) {
      setIsOpen(false);
    }
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
      <ReadOnlyExplanation explanation={explanation} align="end">
        <IconTooltip label={t.actions.delete}>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.actions.label(t.actions.delete, title)}
              onClick={(event) => explainInstead(event, explanation)}
              {...triggerProps}
            >
              <DeleteIcon className={ICON_SIZE_CLASS} />
            </Button>
          </AlertDialogTrigger>
        </IconTooltip>
      </ReadOnlyExplanation>
      {uses.length > 0 ? (
        <InUseDialogContent title={title} uses={uses} onClose={handleClose} />
      ) : (
        <AlertDialogContent onOverlayClick={handleOverlayClick}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deleteDialog.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.deleteDialog.description(title, versionCount)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className={DIALOG_FOOTER_CLASS}>
            <AlertDialogCancel>{t.deleteDialog.cancel}</AlertDialogCancel>
            <Button variant="destructive" disabled={isDeleting} onClick={handleConfirmDelete}>
              {isDeleting ? t.deleteDialog.deleting : t.deleteDialog.confirm}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
}
