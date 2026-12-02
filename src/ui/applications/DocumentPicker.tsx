"use client";

import {
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { isAttached } from "@/domain/application/attachments";
import type { AttachedVersion } from "@/domain/application/model";
import { isOfferedForAttaching } from "@/domain/document/list";
import { type DocumentType, documentTypes } from "@/domain/document/model";
import { cn } from "@/lib/utils";
import { TypeTag } from "@/ui/documents/TypeTag";
import { SearchIcon } from "@/ui/icons/SearchIcon";
import { UploadCircleIcon } from "@/ui/icons/UploadCircleIcon";
import { Button } from "@/ui/kit/button";
import { Input } from "@/ui/kit/input";
import { NativeSelect, NativeSelectOption } from "@/ui/kit/native-select";
import { messages } from "@/ui/messages";
import { ReadOnlyExplanation } from "@/ui/read-only/ReadOnlyExplanation";
import { useReadOnlyExplanation } from "@/ui/read-only/ReadOnlyProvider";
import type { AttachableDocument } from "./attachable-documents";

const t = messages.applications.form.documents;

// The upload option ends the list of options the arrow keys move through.
const UPLOAD_OPTION_ID = "upload";

// The field keeps focus and the keyboard; a click on an option only chooses.
function handleOptionMouseDown(event: MouseEvent<HTMLElement>) {
  event.preventDefault();
}

type NextOptionIndexOptions = {
  key: "ArrowDown" | "ArrowUp";
  /** -1 while no option is active. */
  currentIndex: number;
  optionCount: number;
};

function getNextOptionIndex({ key, currentIndex, optionCount }: NextOptionIndexOptions): number {
  let nextIndex: number;
  if (key === "ArrowDown") {
    nextIndex = currentIndex + 1;
  } else if (currentIndex === -1) {
    nextIndex = optionCount - 1;
  } else {
    nextIndex = currentIndex - 1;
  }
  return Math.min(Math.max(nextIndex, 0), optionCount - 1);
}

export type DocumentPickerProps = {
  /** Newest upload first, as the list shows them. */
  documents: readonly AttachableDocument[];
  attached: readonly AttachedVersion[];
  onAdd: (document: AttachableDocument) => void;
  /** Opens the upload modal; the field takes focus again when it closes. */
  onUpload: () => void;
  /** Called with the field, to give it focus back. */
  inputRef?: (input: HTMLInputElement | null) => void;
};

/**
 * A type select, a search field listing the documents to attach, and Add.
 * The type only narrows the list; a document already attached is listed but
 * cannot be chosen.
 */
export function DocumentPicker({
  documents,
  attached,
  onAdd,
  onUpload,
  inputRef,
}: DocumentPickerProps) {
  const listId = useId();
  const fieldRef = useRef<HTMLInputElement | null>(null);
  const [type, setType] = useState<DocumentType | null>(null);
  const [text, setText] = useState("");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  // At the field: the upload option is gone once the list closes.
  const uploadExplanation = useReadOnlyExplanation();
  const chosenDocument = documents.find((document) => document.id === chosenId) ?? null;
  // A chosen document's title in the field searches nothing: the whole list shows.
  const search = chosenDocument !== null && text === chosenDocument.title ? "" : text;
  const offeredDocuments = documents.filter((document) =>
    isOfferedForAttaching(document, type, search),
  );
  const choosableIds = [
    ...offeredDocuments
      .filter((document) => !isAttached(attached, document.id))
      .map((document) => document.id),
    UPLOAD_OPTION_ID,
  ];
  // Only the arrow keys make an option active; one that leaves the list stops being so.
  const currentActiveId = activeId !== null && choosableIds.includes(activeId) ? activeId : null;

  // After rendering: a list opened by the same key press is still hidden in the handler.
  useEffect(() => {
    if (isOpen && currentActiveId !== null) {
      document
        .getElementById(`${listId}-${currentActiveId}`)
        ?.scrollIntoView?.({ block: "nearest" });
    }
  }, [isOpen, currentActiveId, listId]);

  function getOptionId(id: string) {
    return `${listId}-${id}`;
  }

  function closeList() {
    setIsOpen(false);
    setActiveId(null);
  }

  function clearChoice() {
    setChosenId(null);
    setText("");
  }

  function chooseDocument(document: AttachableDocument) {
    setChosenId(document.id);
    setText(document.title);
    closeList();
  }

  function addChosenDocument() {
    if (chosenDocument === null || isAttached(attached, chosenDocument.id)) {
      return;
    }
    onAdd(chosenDocument);
    clearChoice();
    closeList();
    fieldRef.current?.focus();
  }

  function startUpload() {
    closeList();
    if (uploadExplanation.isReadOnly) {
      uploadExplanation.show();
      return;
    }
    onUpload();
  }

  function pickOption(id: string) {
    const document = documents.find((candidate) => candidate.id === id);
    if (id === UPLOAD_OPTION_ID) {
      startUpload();
    } else if (document !== undefined) {
      chooseDocument(document);
    }
  }

  function setFieldElement(element: HTMLInputElement | null) {
    fieldRef.current = element;
    inputRef?.(element);
  }

  function handleTypeChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextType = documentTypes.find((candidate) => candidate === event.target.value) ?? null;
    setType(nextType);
    if (chosenDocument !== null && nextType !== null && chosenDocument.type !== nextType) {
      clearChoice();
    }
  }

  function handleTextChange(event: ChangeEvent<HTMLInputElement>) {
    setText(event.target.value);
    setChosenId(null);
    setIsOpen(true);
    setActiveId(null);
  }

  function handleFieldClick() {
    if (isOpen) {
      closeList();
    } else {
      setIsOpen(true);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const { key } = event;
    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      setIsOpen(true);
      const currentIndex = currentActiveId === null ? -1 : choosableIds.indexOf(currentActiveId);
      const nextIndex = getNextOptionIndex({
        key,
        currentIndex,
        optionCount: choosableIds.length,
      });
      setActiveId(choosableIds[nextIndex] ?? null);
    } else if (key === "Enter") {
      // Chooses or adds instead of submitting the application form.
      event.preventDefault();
      if (isOpen && currentActiveId !== null) {
        pickOption(currentActiveId);
      } else {
        addChosenDocument();
      }
    } else if (key === "Escape") {
      event.preventDefault();
      if (isOpen) {
        closeList();
      } else {
        clearChoice();
      }
    }
  }

  function handleDocumentChoose(document: AttachableDocument) {
    chooseDocument(document);
  }

  function handleBlur() {
    closeList();
  }

  function handleUploadOptionClick() {
    startUpload();
  }

  function handleAddClick() {
    addChosenDocument();
  }

  return (
    // Narrow: the type on a line of its own, then the document and Add on one line.
    <div role="group" aria-label={t.addGroup} className="flex flex-wrap items-start gap-2">
      <NativeSelect
        aria-label={t.type}
        value={type ?? ""}
        onChange={handleTypeChange}
        className={cn(
          "w-44 shrink-0 max-medium:w-full",
          type === null && "[&>select]:text-muted-foreground",
        )}
      >
        <NativeSelectOption value="">{t.anyType}</NativeSelectOption>
        {documentTypes.map((documentType) => (
          <NativeSelectOption key={documentType} value={documentType}>
            {messages.documents.type[documentType]}
          </NativeSelectOption>
        ))}
      </NativeSelect>

      <div className="relative min-w-0 flex-[1_1_240px] max-medium:flex-[1_1_0]">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.75 size-3.75 -translate-y-1/2 text-muted-foreground" />
        <ReadOnlyExplanation explanation={uploadExplanation} className="w-full">
          <Input
            ref={setFieldElement}
            role="combobox"
            aria-label={t.document}
            aria-autocomplete="list"
            aria-expanded={isOpen}
            aria-controls={listId}
            aria-activedescendant={
              isOpen && currentActiveId !== null ? getOptionId(currentActiveId) : undefined
            }
            autoComplete="off"
            value={text}
            placeholder={t.placeholder[type ?? "any"]}
            className="h-9 rounded-[3px] bg-card pr-3 pl-8.5 text-base medium:text-sm dark:bg-card"
            onChange={handleTextChange}
            onClick={handleFieldClick}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
          />
        </ReadOnlyExplanation>
        <div
          hidden={!isOpen}
          className="absolute inset-x-0 top-[calc(100%+4px)] z-20 flex flex-col overflow-hidden rounded-[4px] border bg-popover text-sm text-popover-foreground shadow-md"
        >
          {offeredDocuments.length === 0 && (
            <p className="px-3 py-3 text-muted-foreground">
              {search.trim() === "" ? t.noDocuments : t.nothingMatches(search)}
            </p>
          )}
          <div id={listId} role="listbox" aria-label={t.options}>
            <div className={cn("max-h-85 overflow-y-auto", offeredDocuments.length > 0 && "py-1")}>
              {offeredDocuments.map((document) => (
                <DocumentOption
                  key={document.id}
                  id={getOptionId(document.id)}
                  document={document}
                  isTaken={isAttached(attached, document.id)}
                  isActive={document.id === currentActiveId}
                  onChoose={handleDocumentChoose}
                />
              ))}
            </div>
            {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events */}
            <div
              id={getOptionId(UPLOAD_OPTION_ID)}
              role="option"
              tabIndex={-1}
              aria-selected={currentActiveId === UPLOAD_OPTION_ID}
              onMouseDown={handleOptionMouseDown}
              onClick={handleUploadOptionClick}
              className={cn(
                "flex h-10 cursor-default items-center gap-2.25 border-t px-3 font-semibold hover:bg-accent max-wide:h-11",
                currentActiveId === UPLOAD_OPTION_ID &&
                  "bg-accent shadow-[inset_3px_0_0_var(--ring)]",
              )}
            >
              <UploadCircleIcon className="size-4.5" />
              <span>{t.uploadAndAttach}</span>
            </div>
          </div>
        </div>
      </div>

      <Button
        type="button"
        size="lg"
        disabled={chosenDocument === null}
        onClick={handleAddClick}
        className="rounded-[3px] px-3.5 font-semibold max-wide:h-11"
      >
        {t.add}
      </Button>
    </div>
  );
}

type DocumentOptionProps = {
  id: string;
  document: AttachableDocument;
  /** Already attached: listed, but not choosable. */
  isTaken: boolean;
  isActive: boolean;
  onChoose: (document: AttachableDocument) => void;
};

function DocumentOption({ id, document, isTaken, isActive, onChoose }: DocumentOptionProps) {
  const { type, title, uploadedOn } = document;

  function handleClick() {
    if (!isTaken) {
      onChoose(document);
    }
  }

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events
    <div
      id={id}
      role="option"
      tabIndex={-1}
      aria-selected={isActive}
      aria-disabled={isTaken ? true : undefined}
      onMouseDown={handleOptionMouseDown}
      onClick={handleClick}
      className={cn(
        // Narrow: the type and the title; the day uploaded is left out.
        "grid h-8.5 cursor-default grid-cols-[120px_minmax(0,1fr)_auto] items-center gap-x-3 px-3 max-wide:h-11 max-medium:grid-cols-[auto_minmax(0,1fr)_auto]",
        isTaken ? "opacity-45" : "hover:bg-accent",
        isActive && "bg-accent shadow-[inset_3px_0_0_var(--ring)]",
      )}
    >
      <TypeTag type={type} isCompact />
      <span className="truncate">{title}</span>
      {isTaken ? (
        <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
          {t.attached}
        </span>
      ) : (
        <span className="font-mono text-xs whitespace-nowrap text-muted-foreground max-medium:hidden">
          {uploadedOn}
        </span>
      )}
    </div>
  );
}
