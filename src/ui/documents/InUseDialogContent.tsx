"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { matchesCompanyOrPosition } from "@/domain/application/list";
import { StatusSwatch } from "@/ui/applications/StatusSwatch";
import { SearchIcon } from "@/ui/icons/SearchIcon";
import {
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/ui/kit/alert-dialog";
import { Input } from "@/ui/kit/input";
import { DIALOG_FOOTER_CLASS } from "@/ui/dialog-footer";
import { messages } from "@/ui/messages";
import type { DocumentUseRow } from "./document-row-data";

const t = messages.documents.inUseDialog;

// Above this many applications, the list can be filtered.
const MAX_UNFILTERED_USES = 10;

export type InUseDialogContentProps = {
  title: string;
  /** Newest application first; never empty. */
  uses: readonly DocumentUseRow[];
  onClose: () => void;
};

/** Shown instead of the delete confirmation: the applications that hold the document. */
export function InUseDialogContent({ title, uses, onClose }: InUseDialogContentProps) {
  const filterId = useId();
  const [filter, setFilter] = useState("");
  const isFilterable = uses.length > MAX_UNFILTERED_USES;
  const shownUses = isFilterable
    ? uses.filter((use) => matchesCompanyOrPosition(use, filter))
    : uses;
  const isFiltering = isFilterable && filter.trim() !== "";

  return (
    <AlertDialogContent
      onOverlayClick={onClose}
      className="flex w-130 max-w-[calc(100vw-32px)] flex-col gap-3.5 p-5.5 data-[size=default]:max-w-[calc(100vw-32px)] data-[size=default]:sm:max-w-130"
    >
      <AlertDialogHeader>
        <AlertDialogTitle className="text-xl">{t.title}</AlertDialogTitle>
        <AlertDialogDescription className="text-sm leading-normal text-foreground">
          <b>{title}</b>
          {t.description(uses.length)}
        </AlertDialogDescription>
      </AlertDialogHeader>

      {isFilterable && (
        <div className="relative">
          <label htmlFor={filterId} className="sr-only">
            {t.filter}
          </label>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.75 size-3.75 -translate-y-1/2 text-muted-foreground" />
          <Input
            id={filterId}
            type="search"
            value={filter}
            placeholder={t.filterPlaceholder}
            autoComplete="off"
            className="h-9 rounded-[3px] bg-card pr-3 pl-8.5 text-base max-wide:h-11 medium:text-sm dark:bg-card"
            onChange={(event) => setFilter(event.target.value)}
          />
        </div>
      )}

      <div className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span aria-live="polite">
          {isFiltering ? t.countFiltered(shownUses.length, uses.length) : t.count(uses.length)}
        </span>
        <span>{t.versionColumn}</span>
      </div>
      <ul className="max-h-82.5 overflow-y-auto rounded-[4px] border bg-card max-medium:max-h-[50vh] [&>li+li]:border-t">
        {shownUses.length === 0 ? (
          <li className="px-3 py-3.5 text-sm text-muted-foreground">{t.nothingMatches}</li>
        ) : (
          shownUses.map((use) => <UseItem key={use.applicationId} use={use} />)
        )}
      </ul>
      <p className="text-[13px] text-muted-foreground">{t.note}</p>

      <AlertDialogFooter className={DIALOG_FOOTER_CLASS}>
        <AlertDialogCancel className="max-medium:w-full">{t.close}</AlertDialogCancel>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

type UseItemProps = {
  use: DocumentUseRow;
};

function UseItem({ use }: UseItemProps) {
  const { href, status, companyName, positionTitle, isArchived, version } = use;

  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 px-3 py-2 outline-none max-wide:min-h-11 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <StatusSwatch status={status} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold">{companyName}</span>
          <span className="truncate text-[13px] text-muted-foreground">
            {t.summary(messages.applications.status[status], positionTitle, isArchived)}
          </span>
        </span>
        {version !== null && (
          <span className="shrink-0 font-mono text-[13px] text-muted-foreground">{version}</span>
        )}
      </Link>
    </li>
  );
}
