"use client";

import { useState, useTransition } from "react";
import { DIALOG_FOOTER_CLASS } from "@/ui/dialog-footer";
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
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "@/ui/read-only/ReadOnlyExplanation";
import { explainInstead, useReadOnlyExplanation } from "@/ui/read-only/ReadOnlyProvider";

const t = messages.applications.selection;
const dialogText = t.deleteDialog;

export type BulkDeleteButtonProps = {
  /** How many applications are selected. */
  count: number;
  isDisabled: boolean;
  buttonClassName: string;
  /** Settles once the deletion is over, whatever it came to. */
  onDelete: () => Promise<void>;
};

/** "Delete" for the selection, confirmed first; the dialog stays open until the deletion settles. */
export function BulkDeleteButton({
  count,
  isDisabled,
  buttonClassName,
  onDelete,
}: BulkDeleteButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, startDeleting] = useTransition();
  const explanation = useReadOnlyExplanation();

  function handleConfirmClick() {
    startDeleting(async () => {
      await onDelete();
      setIsOpen(false);
    });
  }

  // Nothing closes the dialog while the deletion is under way: not Cancel, Escape or a click outside.
  function handleOpenChange(isOpening: boolean) {
    if (isOpening || !isDeleting) {
      setIsOpen(isOpening);
    }
  }

  function handleOverlayClick() {
    handleOpenChange(false);
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={handleOpenChange}>
      <ReadOnlyExplanation explanation={explanation} side="top">
        <AlertDialogTrigger asChild>
          <Button
            variant="outline"
            disabled={isDisabled}
            className={buttonClassName}
            onClick={(event) => explainInstead(event, explanation)}
          >
            {t.delete}
          </Button>
        </AlertDialogTrigger>
      </ReadOnlyExplanation>
      <AlertDialogContent onOverlayClick={handleOverlayClick}>
        <AlertDialogHeader>
          <AlertDialogTitle>{dialogText.title(count)}</AlertDialogTitle>
          <AlertDialogDescription>{dialogText.description(count)}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className={DIALOG_FOOTER_CLASS}>
          <AlertDialogCancel disabled={isDeleting}>{dialogText.cancel}</AlertDialogCancel>
          <Button variant="destructive" disabled={isDeleting} onClick={handleConfirmClick}>
            {isDeleting ? dialogText.deleting : dialogText.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
