"use client";

import type { NewDocumentOutcome } from "@/domain/document/model";
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/ui/kit/dialog";
import { messages } from "@/ui/messages";
import type { UploadDocument } from "./upload-document";
import { UploadForm } from "./UploadForm";

const t = messages.documents.uploadDialog;

export type UploadDialogContentProps = {
  upload: UploadDocument;
  /** Called with the new document's id once it is stored. */
  onStored: (documentId: string) => void;
  onCloseAutoFocus?: (event: Event) => void;
};

/** The new-document upload form inside a dialog's frame. */
export function UploadDialogContent({
  upload,
  onStored,
  onCloseAutoFocus,
}: UploadDialogContentProps) {
  function handleStored(outcome: NewDocumentOutcome) {
    if (outcome.failure === null) {
      onStored(outcome.documentId);
    }
  }

  return (
    <DialogContent className="sm:max-w-md" onCloseAutoFocus={onCloseAutoFocus}>
      <DialogHeader>
        <DialogTitle>{t.title}</DialogTitle>
        <DialogDescription>{t.description}</DialogDescription>
      </DialogHeader>
      <UploadForm submit={upload} onStored={handleStored} isNewDocument />
    </DialogContent>
  );
}
