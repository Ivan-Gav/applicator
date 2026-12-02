"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { AWAITING_HYDRATION_CLASS, useIsHydrated } from "@/ui/hooks/use-is-hydrated";
import { Button } from "@/ui/kit/button";
import { Dialog, DialogTrigger } from "@/ui/kit/dialog";
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "@/ui/read-only/ReadOnlyExplanation";
import { explainInstead, useReadOnlyExplanation } from "@/ui/read-only/ReadOnlyProvider";
import { UploadDialogContent } from "./UploadDialogContent";
import type { UploadDocument } from "./upload-document";

const t = messages.documents;

export type UploadDocumentDialogProps = {
  upload: UploadDocument;
};

/** Starts a new document from its first file. */
export function UploadDocumentDialog({ upload }: UploadDocumentDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const isHydrated = useIsHydrated();
  const explanation = useReadOnlyExplanation();

  function handleStored() {
    setIsOpen(false);
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <ReadOnlyExplanation explanation={explanation} align="end">
        <DialogTrigger asChild>
          <Button
            size="lg"
            disabled={!isHydrated}
            className={cn(
              "rounded-[3px] px-3.5 font-semibold max-wide:h-11 max-medium:px-4",
              !isHydrated && AWAITING_HYDRATION_CLASS,
            )}
            onClick={(event) => explainInstead(event, explanation)}
          >
            {t.upload}
          </Button>
        </DialogTrigger>
      </ReadOnlyExplanation>
      <UploadDialogContent upload={upload} onStored={handleStored} />
    </Dialog>
  );
}
