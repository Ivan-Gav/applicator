"use client";

import { useId, useRef, useState } from "react";
import {
  attachDocument,
  detachDocument,
  changeVersionSent,
} from "@/domain/application/attachments";
import type { AttachedVersion } from "@/domain/application/model";
import { cn } from "@/lib/utils";
import { TypeTag } from "@/ui/documents/TypeTag";
import type { UploadDocument } from "@/ui/documents/upload-document";
import { UploadDocumentModal } from "@/ui/documents/UploadDocumentModal";
import { DESTRUCTIVE_ICON_BUTTON_CLASS } from "@/ui/icon-button";
import { DeleteIcon } from "@/ui/icons/DeleteIcon";
import { Button } from "@/ui/kit/button";
import { messages } from "@/ui/messages";
import type { AttachableDocument } from "./attachable-documents";
import { DocumentPicker } from "./DocumentPicker";
import { PANEL_CLASS } from "./panel";
import { VersionMenu } from "./VersionMenu";

const t = messages.applications.form.documents;

export type DocumentsPanelProps = {
  /** Every document of the user, newest upload first. */
  documents: readonly AttachableDocument[];
  attached: readonly AttachedVersion[];
  /** The list changed; nothing is stored until the form is saved. */
  onChange: (attached: readonly AttachedVersion[]) => void;
  upload: UploadDocument;
  /** A document was uploaded from here, to be attached once the page lists it. */
  onUploaded: (documentId: string) => void;
};

/** The documents sent with the application, as part of its form. */
export function DocumentsPanel({
  documents,
  attached,
  onChange,
  upload,
  onUploaded,
}: DocumentsPanelProps) {
  const titleId = useId();
  const pickerFieldRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const rows = attached.flatMap((attachment) => {
    const document = documents.find((candidate) => candidate.id === attachment.documentId);
    return document === undefined ? [] : [{ attachment, document }];
  });

  function attachPickerField(input: HTMLInputElement | null) {
    pickerFieldRef.current = input;
  }

  function handleAdd(document: AttachableDocument) {
    onChange(attachDocument(attached, document));
  }

  function handleUpload() {
    setIsUploading(true);
  }

  function handleUploadCloseAutoFocus(event: Event) {
    event.preventDefault();
    pickerFieldRef.current?.focus();
  }

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className={cn(PANEL_CLASS, "flex flex-col gap-3 pb-4")}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span id={titleId} className="text-sm font-semibold">
          {t.title}
        </span>
        {rows.length > 0 && (
          <span className="text-[13px] text-muted-foreground">{t.count(rows.length)}</span>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.empty}</p>
      ) : (
        <ul aria-label={t.listLabel} className="border-t">
          {rows.map(({ attachment, document }) => (
            <AttachedRow
              key={document.id}
              document={document}
              sentId={attachment.versionId}
              onPick={(versionId) => onChange(changeVersionSent(attached, document.id, versionId))}
              onRemove={() => onChange(detachDocument(attached, document.id))}
            />
          ))}
        </ul>
      )}

      <DocumentPicker
        documents={documents}
        attached={attached}
        onAdd={handleAdd}
        onUpload={handleUpload}
        inputRef={attachPickerField}
      />
      <UploadDocumentModal
        upload={upload}
        isOpen={isUploading}
        onOpenChange={setIsUploading}
        onUploaded={onUploaded}
        onCloseAutoFocus={handleUploadCloseAutoFocus}
      />
    </div>
  );
}

type AttachedRowProps = {
  document: AttachableDocument;
  sentId: string;
  onPick: (versionId: string) => void;
  onRemove: () => void;
};

function AttachedRow({ document, sentId, onPick, onRemove }: AttachedRowProps) {
  const { title, type, versions, hasVersions } = document;
  const sentVersion = versions.find((version) => version.id === sentId) ?? versions[0];
  if (sentVersion === undefined) {
    return null;
  }

  return (
    <li className="flex min-h-10.5 flex-wrap items-center gap-x-4 gap-y-1 border-b py-1.5 sm:grid sm:grid-cols-[minmax(0,1fr)_132px_170px_32px] sm:py-0">
      <a
        href={sentVersion.open}
        target="_blank"
        rel="noopener"
        aria-label={messages.documents.open(title, hasVersions ? sentVersion.name : null)}
        className="w-full text-sm font-semibold wrap-anywhere underline-offset-3 hover:underline sm:w-auto"
      >
        {title}
      </a>
      <TypeTag type={type} />
      <div className="min-w-0 flex-1 sm:flex-none">
        {hasVersions && (
          <VersionMenu title={title} versions={versions} sentId={sentVersion.id} onPick={onPick} />
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t.remove(title)}
        onClick={onRemove}
        className={DESTRUCTIVE_ICON_BUTTON_CLASS}
      >
        <DeleteIcon className="size-5" />
      </Button>
    </li>
  );
}
