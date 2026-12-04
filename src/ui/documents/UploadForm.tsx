"use client";

import { type ChangeEvent, type FormEvent, useId, useRef, useState, useTransition } from "react";
import {
  acceptedFormats,
  checkFileNameAndSize,
  MAX_DOCUMENT_FILE_BYTES,
} from "@/domain/document/format";
import {
  type DocumentUploadOutcome,
  documentLanguages,
  documentTypes,
  MAX_DOCUMENT_TITLE_LENGTH,
  MAX_VERSION_LABEL_LENGTH,
} from "@/domain/document/model";
import { documentFormField, documentTitleSchema } from "@/domain/document/schema";
import { formatFileSize } from "@/lib/file-size";
import { Button } from "@/ui/kit/button";
import { DialogClose, DialogFooter } from "@/ui/kit/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/ui/kit/field";
import { Input } from "@/ui/kit/input";
import { NativeSelect, NativeSelectOption } from "@/ui/kit/native-select";
import { DIALOG_FOOTER_CLASS } from "@/ui/dialog-footer";
import { messages } from "@/ui/messages";

const documentsText = messages.documents;
const t = documentsText.form;

// What the browser can tell before uploading; the server checks again.
function findFileProblem(file: File): string | null {
  const check = checkFileNameAndSize(file.name, file.size);
  return check.isOk ? null : t.failure[check.failure];
}

// The file's name without its extension, as long as a title may be.
function toTitle(fileName: string): string {
  return fileName.replace(/\.[^.]*$/, "").slice(0, MAX_DOCUMENT_TITLE_LENGTH);
}

export type UploadFormProps<TOutcome extends DocumentUploadOutcome> = {
  /** Stores the upload. Resolves with why it was refused, or no failure once stored. */
  submit: (form: FormData) => Promise<TOutcome>;
  /** Called with what `submit` resolved with once stored. */
  onStored: (outcome: TOutcome) => void;
  /** Whether the form starts a new document, and so also asks for type, title and language. */
  isNewDocument: boolean;
};

/** A file and its version label, and for a new document its type, title and language. */
export function UploadForm<TOutcome extends DocumentUploadOutcome>({
  submit,
  onStored,
  isNewDocument,
}: UploadFormProps<TOutcome>) {
  const id = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [isUploading, startUploading] = useTransition();
  const fieldIds = {
    file: `${id}-file`,
    fileLabel: `${id}-file-label`,
    fileHint: `${id}-file-hint`,
    fileError: `${id}-file-error`,
    type: `${id}-type`,
    title: `${id}-title`,
    titleError: `${id}-title-error`,
    language: `${id}-language`,
    label: `${id}-label`,
    labelHint: `${id}-label-hint`,
  };

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    setFileName(file?.name ?? null);
    setFileError(file === undefined ? null : findFileProblem(file));
    // A new document is named after its first file until the user names it.
    const titleInput = titleInputRef.current;
    if (file !== undefined && titleInput !== null && titleInput.value.trim() === "") {
      titleInput.value = toTitle(file.name);
      setTitleError(null);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const chosenFile = fileInputRef.current?.files?.[0] ?? null;
    if (chosenFile !== null) {
      form.set(documentFormField.file, chosenFile);
    }
    const fileFailure = chosenFile === null ? t.errors.fileMissing : findFileProblem(chosenFile);
    const isTitleInvalid =
      isNewDocument && !documentTitleSchema.safeParse(form.get(documentFormField.title)).success;
    const titleFailure = isTitleInvalid ? t.errors.title : null;
    setFileError(fileFailure);
    setTitleError(titleFailure);
    setFailure(null);
    if (fileFailure !== null || titleFailure !== null) {
      return;
    }
    startUploading(async () => {
      try {
        const outcome = await submit(form);
        if (outcome.failure === null) {
          onStored(outcome);
        } else {
          setFailure(t.failure[outcome.failure]);
        }
      } catch {
        setFailure(t.failed);
      }
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex min-w-0 flex-col gap-4">
      <Field data-invalid={fileError !== null}>
        <FieldLabel id={fieldIds.fileLabel} htmlFor={fieldIds.file}>
          {t.file}
        </FieldLabel>
        <div className="relative">
          {/* The control itself, visually hidden: browsers draw it in their own language and clip a long name. */}
          <input
            ref={fileInputRef}
            id={fieldIds.file}
            name={documentFormField.file}
            type="file"
            accept={acceptedFormats}
            className="peer sr-only"
            aria-labelledby={fieldIds.fileLabel}
            aria-invalid={fileError !== null}
            aria-describedby={
              fileError === null ? fieldIds.fileHint : `${fieldIds.fileHint} ${fieldIds.fileError}`
            }
            onChange={handleFileChange}
          />
          {/* What the control shows, in the app's words; a click on it opens the file picker. */}
          <label
            htmlFor={fieldIds.file}
            aria-hidden
            className="flex h-9 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-[3px] border border-input bg-card px-1 text-sm transition-colors peer-focus-visible:border-ring peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 peer-aria-invalid:border-destructive"
          >
            {fileName === null ? (
              <span className="shrink-0 rounded-[3px] bg-muted px-2.5 py-1 text-[13px] font-medium">
                {t.chooseFile}
              </span>
            ) : (
              <span className="min-w-0 truncate px-1.5">{fileName}</span>
            )}
          </label>
        </div>
        <FieldDescription id={fieldIds.fileHint}>
          {t.fileHint(formatFileSize(MAX_DOCUMENT_FILE_BYTES))}
        </FieldDescription>
        {fileError !== null && <FieldError id={fieldIds.fileError}>{fileError}</FieldError>}
      </Field>

      {isNewDocument && (
        <>
          <Field>
            <FieldLabel htmlFor={fieldIds.type}>{t.type}</FieldLabel>
            <NativeSelect
              id={fieldIds.type}
              name={documentFormField.type}
              defaultValue={documentTypes[0]}
            >
              {documentTypes.map((type) => (
                <NativeSelectOption key={type} value={type}>
                  {documentsText.type[type]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field data-invalid={titleError !== null}>
            <FieldLabel htmlFor={fieldIds.title}>{t.title}</FieldLabel>
            <Input
              ref={titleInputRef}
              id={fieldIds.title}
              name={documentFormField.title}
              maxLength={MAX_DOCUMENT_TITLE_LENGTH}
              aria-invalid={titleError !== null}
              aria-describedby={titleError === null ? undefined : fieldIds.titleError}
            />
            {titleError !== null && <FieldError id={fieldIds.titleError}>{titleError}</FieldError>}
          </Field>
          <Field>
            <FieldLabel htmlFor={fieldIds.language}>{t.language}</FieldLabel>
            <NativeSelect id={fieldIds.language} name={documentFormField.language} defaultValue="">
              <NativeSelectOption value="">{documentsText.languageUnset}</NativeSelectOption>
              {documentLanguages.map((language) => (
                <NativeSelectOption key={language} value={language}>
                  {documentsText.language[language]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        </>
      )}

      <Field>
        <FieldLabel htmlFor={fieldIds.label}>{t.label}</FieldLabel>
        <Input
          id={fieldIds.label}
          name={documentFormField.label}
          maxLength={MAX_VERSION_LABEL_LENGTH}
          aria-describedby={fieldIds.labelHint}
        />
        <FieldDescription id={fieldIds.labelHint}>{t.labelHint}</FieldDescription>
      </Field>

      {failure !== null && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}

      <DialogFooter className={DIALOG_FOOTER_CLASS}>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={isUploading}>
            {t.cancel}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isUploading}>
          {isUploading ? t.submitting : t.submit}
        </Button>
      </DialogFooter>
    </form>
  );
}
