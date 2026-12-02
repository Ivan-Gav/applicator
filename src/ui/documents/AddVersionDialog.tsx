"use client";

import { useState } from "react";
import { IconTooltip } from "@/ui/IconTooltip";
import { VersionAddIcon } from "@/ui/icons/VersionAddIcon";
import { Button } from "@/ui/kit/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/ui/kit/dialog";
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "@/ui/read-only/ReadOnlyExplanation";
import { explainInstead, useReadOnlyExplanation } from "@/ui/read-only/ReadOnlyProvider";
import type { DocumentActionHandlers } from "./DocumentRowActions";
import { UploadForm } from "./UploadForm";
import { useIconTrigger } from "./use-icon-trigger";

const t = messages.documents;

export type AddVersionDialogProps = {
  documentId: string;
  title: string;
  addVersion: DocumentActionHandlers["addVersion"];
};

/** Adds a version through the upload form, as an icon button. */
export function AddVersionDialog({ documentId, title, addVersion }: AddVersionDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerProps = useIconTrigger();
  const explanation = useReadOnlyExplanation();

  function handleStored() {
    setIsOpen(false);
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <ReadOnlyExplanation explanation={explanation} align="end">
        <IconTooltip label={t.actions.addVersion}>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.actions.label(t.actions.addVersion, title)}
              onClick={(event) => explainInstead(event, explanation)}
              {...triggerProps}
            >
              <VersionAddIcon className="size-5 max-wide:size-7.5" />
            </Button>
          </DialogTrigger>
        </IconTooltip>
      </ReadOnlyExplanation>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t.versionDialog.title(title)}</DialogTitle>
          <DialogDescription>{t.versionDialog.description}</DialogDescription>
        </DialogHeader>
        <UploadForm
          submit={(form) => addVersion(documentId, form)}
          onStored={handleStored}
          isNewDocument={false}
        />
      </DialogContent>
    </Dialog>
  );
}
