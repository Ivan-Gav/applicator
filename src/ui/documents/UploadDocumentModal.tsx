"use client";

import { Dialog } from "@/ui/kit/dialog";
import { UploadDialogContent } from "./UploadDialogContent";
import type { UploadDocument } from "./upload-document";

export type UploadDocumentModalProps = {
  upload: UploadDocument;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Called with the new document's id once it is stored, before the modal closes. */
  onUploaded?: (documentId: string) => void;
  /** Takes focus when the modal closes, which by default returns it to the trigger. */
  onCloseAutoFocus?: (event: Event) => void;
};

/** The upload form in a modal, opened by whoever renders it. */
export function UploadDocumentModal({
  upload,
  isOpen,
  onOpenChange,
  onUploaded,
  onCloseAutoFocus,
}: UploadDocumentModalProps) {
  function handleStored(documentId: string) {
    onUploaded?.(documentId);
    onOpenChange(false);
  }

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <UploadDialogContent
        upload={upload}
        onStored={handleStored}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    </Dialog>
  );
}
