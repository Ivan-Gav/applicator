import Link from "next/link";
import type { DocumentUse } from "@/domain/application/model";
import { DocumentSort } from "@/domain/document/list";
import type { Document, DocumentLanguage, DocumentType } from "@/domain/document/model";
import { FilterChip, type FilterToggle } from "@/ui/FilterChip";
import { Button } from "@/ui/kit/button";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/ui/kit/table";
import { startsOverProps } from "@/ui/asked-href";
import { ListSearch, type ListSearchQuery } from "@/ui/ListSearch";
import { messages } from "@/ui/messages";
import { SortableHead, type SortLink } from "@/ui/SortableHead";
import { type SortOption, SortSelect } from "@/ui/SortSelect";
import { ChosenVersionsProvider } from "./ChosenVersionsProvider";
import { DocumentCard } from "./DocumentCard";
import { toDocumentRowData } from "./document-row-data";
import { DocumentRow } from "./DocumentRow";
import type { DocumentActionHandlers } from "./DocumentRowActions";
import { TypeSwatch } from "./TypeSwatch";
import type { UploadDocument } from "./upload-document";
import { UploadDocumentDialog } from "./UploadDocumentDialog";

const t = messages.documents;

/** The document actions, each taking the document it acts on first. */
export type DocumentListActions = DocumentActionHandlers & {
  upload: UploadDocument;
};

/** Search, filters and counts; absent while there is no document at all. */
export type DocumentListControls = {
  search: ListSearchQuery;
  /** In list order, the types some document holds or a filter is on for. */
  types: readonly (FilterToggle & { type: DocumentType })[];
  /** Likewise for languages. */
  languages: readonly (FilterToggle & { language: DocumentLanguage })[];
  /** The list without any filter; null while none is on. */
  clearHref: string | null;
  /** Every document. */
  total: number;
  /** The documents the search and filters let through. */
  matching: number;
  /** Whether anything narrows the list. */
  isFiltered: boolean;
};

export type DocumentListProps = {
  /** The documents to show: those matching, at most one "Show more" step's worth, in order. */
  documents: readonly Document[];
  controls: DocumentListControls | null;
  /** The column headers' links, on wide. */
  sorting: Record<DocumentSort, SortLink>;
  /** The sort select's options, below wide in place of the headers. */
  sortOptions: readonly SortOption<DocumentSort>[];
  /** No document shown because the search and filters let none through. */
  isFilteredToNothing: boolean;
  /** Where "Show more" leads; null once every matching document is shown. */
  showMoreHref: string | null;
  /** Where a version's file is saved from. */
  fileHref: (versionId: string) => string;
  /** Where a version's file is opened from; formats browsers cannot show are saved instead. */
  fileOpenHref: (versionId: string) => string;
  /** Every attached version with its application, the newest application first. */
  uses: readonly DocumentUse[];
  /** The page of an application. */
  applicationHref: (applicationId: string) => string;
  // The viewer's zone; dates show the day they fall on there.
  timeZone: string;
  // What "this year" is, for the cards' short days.
  now: Date;
  actions: DocumentListActions;
};

export function DocumentList({
  documents,
  controls,
  sorting,
  sortOptions,
  isFilteredToNothing,
  showMoreHref,
  fileHref,
  fileOpenHref,
  uses,
  applicationHref,
  timeZone,
  now,
  actions,
}: DocumentListProps) {
  const emptyText = isFilteredToNothing ? t.nothingMatches : t.empty;
  const rows = documents.map((document) => ({
    key: document.id,
    row: toDocumentRowData(document, fileHref, fileOpenHref, uses, applicationHref),
  }));

  return (
    <div className="flex flex-col gap-4 medium:gap-4.5">
      <div className="flex flex-col gap-4 medium:gap-3">
        {/* Narrow: Upload on its own row at the right, then the search, then the count and the sort. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-4">
          {controls !== null && <SearchAndCount {...controls} sortOptions={sortOptions} />}
          <div className="ml-auto flex justify-end max-medium:order-first max-medium:w-full">
            <UploadDocumentDialog upload={actions.upload} />
          </div>
        </div>
        {controls !== null && <DocumentFilters {...controls} />}
      </div>

      {documents.length === 0 ? (
        <section aria-labelledby="documents-empty-title" className="flex flex-col gap-3">
          <h2 id="documents-empty-title" className="text-lg font-medium">
            {emptyText.title}
          </h2>
          <p className="max-w-prose text-muted-foreground">{emptyText.description}</p>
        </section>
      ) : (
        <ChosenVersionsProvider>
          <div className="overflow-hidden rounded-lg border bg-card">
            <ul aria-label={t.title} className="divide-y wide:hidden">
              {rows.map(({ key, row }) => (
                <DocumentCard key={key} row={row} timeZone={timeZone} now={now} actions={actions} />
              ))}
            </ul>
            <div className="max-wide:hidden">
              <Table aria-label={t.title} className="[&_td]:px-3.5 [&_td]:py-2.25 [&_th]:px-1.5">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <SortableHead label={t.columns.document} link={sorting[DocumentSort.Title]} />
                    <SortableHead
                      label={t.columns.type}
                      link={sorting[DocumentSort.Type]}
                      className="w-41"
                    />
                    <SortableHead
                      label={t.columns.language}
                      link={sorting[DocumentSort.Language]}
                      className="w-30"
                    />
                    <TableHead scope="col" className="w-58.5">
                      <span className="inline-flex h-10 items-center px-2 text-[13px] font-medium text-muted-foreground">
                        {t.columns.version}
                      </span>
                    </TableHead>
                    <SortableHead
                      label={t.columns.uploaded}
                      link={sorting[DocumentSort.Uploaded]}
                      className="w-31"
                    />
                    <TableHead scope="col" className="w-32">
                      <span className="sr-only">{t.columns.actions}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(({ key, row }) => (
                    <DocumentRow key={key} row={row} timeZone={timeZone} actions={actions} />
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </ChosenVersionsProvider>
      )}
      {showMoreHref !== null && (
        <Button asChild variant="outline" className="self-center max-wide:h-11">
          {/* Stays where it is: the new documents appear below the ones already read. */}
          <Link href={showMoreHref} scroll={false}>
            {t.showMore}
          </Link>
        </Button>
      )}
    </div>
  );
}

type SearchAndCountProps = Pick<
  DocumentListControls,
  "search" | "total" | "matching" | "isFiltered"
> & {
  sortOptions: readonly SortOption<DocumentSort>[];
};

function SearchAndCount({ search, total, matching, isFiltered, sortOptions }: SearchAndCountProps) {
  return (
    <>
      <div className="w-full medium:max-w-115 medium:max-wide:w-auto medium:max-wide:flex-1">
        <ListSearch {...search} label={t.search.label} placeholder={t.search.placeholder} />
      </div>
      {/* Where both do not fit, the count wraps whole under the sort select. */}
      <div className="flex min-w-0 flex-1 flex-wrap-reverse max-wide:order-last max-wide:basis-full items-center justify-between gap-x-2.5 gap-y-2">
        <p className="text-[13px] whitespace-nowrap text-muted-foreground" aria-live="polite">
          {isFiltered ? t.countFiltered(matching, total) : t.count(total)}
        </p>
        <div className="flex min-w-0 flex-[0_1_220px] wide:hidden">
          <SortSelect
            label={t.sort.label}
            options={sortOptions.map((option) => ({
              ...option,
              label: t.sort.option[option.sort][option.direction],
            }))}
          />
        </div>
      </div>
    </>
  );
}

type DocumentFiltersProps = Pick<DocumentListControls, "types" | "languages" | "clearHref">;

function DocumentFilters({ types, languages, clearHref }: DocumentFiltersProps) {
  return (
    <div role="group" aria-label={t.filters.label} className="flex flex-wrap items-center gap-2">
      {types.map(({ type, ...toggle }) => (
        <FilterChip key={type} {...toggle}>
          <TypeSwatch type={type} />
          {t.type[type]}
        </FilterChip>
      ))}
      {languages.length > 0 && <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />}
      {languages.map(({ language, ...toggle }) => (
        <FilterChip key={language} {...toggle}>
          {t.language[language]}
        </FilterChip>
      ))}
      {clearHref !== null && (
        <Link
          href={clearHref}
          {...startsOverProps}
          scroll={false}
          className="ml-1 inline-flex shrink-0 items-center text-[13px] whitespace-nowrap text-muted-foreground underline underline-offset-4 hover:text-foreground max-wide:min-h-11"
        >
          {t.filters.clear}
        </Link>
      )}
    </div>
  );
}
