"use client";

import { formatFileSize } from "@/lib/file-size";
import { formatShortDay, toIsoDay } from "@/lib/date";
import { cn } from "@/lib/utils";
import { NativeSelect, NativeSelectOption } from "@/ui/kit/native-select";
import { messages } from "@/ui/messages";
import { ABOVE_ROW_LINK_CLASS, STRETCHED_ROW_LINK_CLASS } from "@/ui/row-link";
import { AddVersionDialog } from "./AddVersionDialog";
import { useChosenVersion } from "./ChosenVersionsProvider";
import { DocumentRowActions } from "./DocumentRowActions";
import type { DocumentRowProps } from "./DocumentRow";
import { TypeTag } from "./TypeTag";

const t = messages.documents;

export type DocumentCardProps = DocumentRowProps & {
  // What "this year" is, for the day uploaded.
  now: Date;
};

/**
 * One document below wide, where the table becomes cards. The whole card opens
 * the chosen version, as the row does; the version select and the actions sit
 * above it. The language is left to the filter chips.
 */
export function DocumentCard({ row, timeZone, now, actions }: DocumentCardProps) {
  const { id, title, type, versions, hasVersions, uses } = row;
  const { chosenVersion, choose } = useChosenVersion(row);
  if (chosenVersion === undefined) {
    return null;
  }
  const { name, fileName, format, sizeBytes, uploadedAt, open, download } = chosenVersion;

  return (
    <li className="relative flex flex-col gap-1.5 px-3.5 py-3 hover:bg-accent">
      <div className="flex items-start justify-between gap-2.5">
        {/* The one link of the card; its ::after covers the whole card. */}
        <a
          href={open}
          target="_blank"
          rel="noopener"
          aria-label={t.open(title, hasVersions ? name : null)}
          className={cn(
            STRETCHED_ROW_LINK_CLASS,
            "min-w-0 text-[15px] font-semibold wrap-anywhere",
          )}
        >
          {title}
        </a>
        <span className="shrink-0">
          <TypeTag type={type} />
        </span>
      </div>
      <p className="truncate text-[13px] text-muted-foreground">{fileName}</p>
      {hasVersions && (
        <div className={ABOVE_ROW_LINK_CLASS}>
          <NativeSelect
            aria-label={t.versions.select(title)}
            value={chosenVersion.id}
            onChange={(event) => choose(event.target.value)}
            className="w-full medium:max-w-65 max-wide:[&>select]:h-10 medium:[&>select]:h-11 [&>select]:font-mono [&>select]:text-base"
          >
            {versions.map((version) => (
              <NativeSelectOption key={version.id} value={version.id}>
                {version.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-2.5">
        <p className="min-w-0 font-mono text-xs text-muted-foreground">
          {t.fileSummary(t.format[format], formatFileSize(sizeBytes))}
          {t.summarySeparator}
          <time dateTime={toIsoDay(uploadedAt, timeZone)}>
            {formatShortDay(uploadedAt, timeZone, now)}
          </time>
        </p>
        <div className={cn(ABOVE_ROW_LINK_CLASS, "ml-auto flex items-start gap-1")}>
          <AddVersionDialog documentId={id} title={title} addVersion={actions.addVersion} />
          <DocumentRowActions
            documentId={id}
            title={title}
            downloadHref={download}
            versionCount={hasVersions ? versions.length : null}
            uses={uses}
            actions={actions}
          />
        </div>
      </div>
    </li>
  );
}
