"use client";

import { useState } from "react";
import { formatFileSize } from "@/lib/file-size";
import { cn } from "@/lib/utils";
import { FormattedDay } from "@/ui/FormattedDay";
import { NativeSelect, NativeSelectOption } from "@/ui/kit/native-select";
import { TableCell, TableRow } from "@/ui/kit/table";
import { messages } from "@/ui/messages";
import { ABOVE_ROW_LINK_CLASS, STRETCHED_ROW_LINK_CLASS } from "@/ui/row-link";
import { AddVersionDialog } from "./AddVersionDialog";
import type { DocumentRowData } from "./document-row-data";
import { type DocumentActionHandlers, DocumentRowActions } from "./DocumentRowActions";
import { TypeTag } from "./TypeTag";

const t = messages.documents;
const MUTED_CLASS = "block text-muted-foreground";
// Holds its place in rows without versions, so the add-version buttons line up.
const VERSION_SELECT_WIDTH_CLASS = "w-42.5";

export type DocumentRowProps = {
  row: DocumentRowData;
  // The viewer's zone; dates show the day they fall on there.
  timeZone: string;
  actions: DocumentActionHandlers;
};

/**
 * One document. The whole row opens the chosen version in a new tab; the
 * newest is chosen until another is picked, which only this view remembers.
 */
export function DocumentRow({ row, timeZone, actions }: DocumentRowProps) {
  const { id, title, type, language, versions, hasVersions, uses } = row;
  const [newestVersion] = versions;
  const [chosenId, setChosenId] = useState(newestVersion?.id);
  const chosenVersion = versions.find((version) => version.id === chosenId) ?? newestVersion;
  if (chosenVersion === undefined) {
    return null;
  }
  const { name, fileName, format, sizeBytes, uploadedAt, open, download } = chosenVersion;

  return (
    <TableRow className="relative hover:bg-accent">
      {/* Takes the width the other columns leave; min-w wins over max-w-0 on narrow screens. */}
      <TableCell className="w-full max-w-0 min-w-65 whitespace-normal">
        {/* The one link of the row; its ::after covers the whole row. */}
        <a
          href={open}
          target="_blank"
          rel="noopener"
          aria-label={t.open(title, hasVersions ? name : null)}
          className={STRETCHED_ROW_LINK_CLASS}
        >
          <span className="block text-sm font-semibold">{title}</span>
          <span className={cn(MUTED_CLASS, "truncate text-[13px]")}>{fileName}</span>
          <span className={cn(MUTED_CLASS, "text-xs")}>
            {t.fileSummary(t.format[format], formatFileSize(sizeBytes))}
          </span>
        </a>
      </TableCell>
      <TableCell>
        <TypeTag type={type} />
      </TableCell>
      <TableCell>{language === null ? null : t.language[language]}</TableCell>
      <TableCell>
        <div className={cn(ABOVE_ROW_LINK_CLASS, "flex items-center gap-2")}>
          {hasVersions ? (
            <NativeSelect
              aria-label={t.versions.select(title)}
              value={chosenVersion.id}
              onChange={(event) => setChosenId(event.target.value)}
              className={cn(
                VERSION_SELECT_WIDTH_CLASS,
                "[&>select]:h-7.5 [&>select]:font-mono [&>select]:text-[13px]",
              )}
            >
              {versions.map((version) => (
                <NativeSelectOption key={version.id} value={version.id}>
                  {version.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <span aria-hidden className={VERSION_SELECT_WIDTH_CLASS} />
          )}
          <AddVersionDialog documentId={id} title={title} addVersion={actions.addVersion} />
        </div>
      </TableCell>
      <TableCell>
        <FormattedDay instant={uploadedAt} timeZone={timeZone} className="font-mono text-[13px]" />
      </TableCell>
      <TableCell>
        <div className={ABOVE_ROW_LINK_CLASS}>
          <DocumentRowActions
            documentId={id}
            title={title}
            downloadHref={download}
            versionCount={hasVersions ? versions.length : null}
            uses={uses}
            actions={actions}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}
