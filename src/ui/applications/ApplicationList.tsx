import Link from "next/link";
import { ApplicationSort } from "@/domain/application/list";
import type { Application } from "@/domain/application/model";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/kit/button";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/ui/kit/table";
import { ListSearch, type ListSearchQuery } from "@/ui/ListSearch";
import { messages } from "@/ui/messages";
import {
  SEGMENTED_ITEM_CLASS,
  SEGMENTED_ITEM_OFF_CLASS,
  SEGMENTED_ITEM_ON_CLASS,
  SEGMENTED_TRACK_CLASS,
} from "@/ui/segmented";
import { SortableHead, type SortLink } from "@/ui/SortableHead";
import { ApplicationFilters, type ApplicationFiltersProps } from "./ApplicationFilters";
import { ApplicationRow, type ApplicationRowActions } from "./ApplicationRow";

const t = messages.applications;

type EmptyTextOptions = {
  isFilteredToNothing: boolean;
  isArchived: boolean;
};

function getEmptyText({ isFilteredToNothing, isArchived }: EmptyTextOptions) {
  if (isFilteredToNothing) {
    return t.nothingMatches;
  }
  return isArchived ? t.emptyArchived : t.empty;
}

/** Search, filters and counts; absent while the view holds no application at all. */
export type ApplicationListControls = {
  search: ListSearchQuery;
  filters: ApplicationFiltersProps;
  /** Applications in the view. */
  total: number;
  /** Applications the search and filters let through. */
  matching: number;
  /** Whether anything narrows the view. */
  isFiltered: boolean;
};

export type ApplicationListProps = {
  /** The rows to show: those matching the filters, at most one "Show more" step's worth. */
  applications: readonly Application[];
  /** Whether these are the archived applications rather than the active ones. */
  isArchived: boolean;
  /** No row shown because the filters let none through, though the view has some. */
  isFilteredToNothing: boolean;
  /** Where "Show more" leads; null once every matching row is shown. */
  showMoreHref: string | null;
  controls: ApplicationListControls | null;
  sorting: Record<ApplicationSort, SortLink>;
  addHref: string;
  activeHref: string;
  archivedHref: string;
  applicationHref: (id: string) => string;
  // The viewer's zone; dates show the day they fall on there.
  timeZone: string;
  // What "waiting" is counted up to.
  now: Date;
  actions: ApplicationRowActions;
};

export function ApplicationList({
  applications,
  isArchived,
  isFilteredToNothing,
  showMoreHref,
  controls,
  sorting,
  addHref,
  activeHref,
  archivedHref,
  applicationHref,
  timeZone,
  now,
  actions,
}: ApplicationListProps) {
  const emptyText = getEmptyText({ isFilteredToNothing, isArchived });
  const viewLinks = [
    { href: activeHref, label: t.views.active, isCurrent: !isArchived },
    { href: archivedHref, label: t.views.archived, isCurrent: isArchived },
  ];

  return (
    <div className="flex flex-col gap-4.5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <nav aria-label={t.views.label} className={SEGMENTED_TRACK_CLASS}>
          {viewLinks.map(({ href, label, isCurrent }) => (
            <Link
              key={href}
              href={href}
              aria-current={isCurrent ? "page" : undefined}
              className={cn(
                SEGMENTED_ITEM_CLASS,
                isCurrent ? SEGMENTED_ITEM_ON_CLASS : SEGMENTED_ITEM_OFF_CLASS,
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
        <Button asChild size="lg" className="rounded-[3px] px-3.5 font-semibold">
          <Link href={addHref}>{t.add}</Link>
        </Button>
      </div>

      {controls !== null && <ListToolbar {...controls} />}

      {applications.length === 0 ? (
        <section aria-labelledby="applications-empty-title" className="flex flex-col gap-3">
          <h2 id="applications-empty-title" className="text-lg font-medium">
            {emptyText.title}
          </h2>
          <p className="max-w-prose text-muted-foreground">{emptyText.description}</p>
        </section>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <Table
            aria-label={isArchived ? t.views.archived : t.title}
            className="[&_td]:px-3.5 [&_td]:py-2.25 [&_th]:px-1.5"
          >
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <SortableHead
                  label={t.columns.appliedAt}
                  link={sorting[ApplicationSort.AppliedAt]}
                  className="w-32"
                />
                <SortableHead label={t.columns.company} link={sorting[ApplicationSort.Company]} />
                <SortableHead
                  label={t.columns.city}
                  link={sorting[ApplicationSort.City]}
                  className="w-42.5"
                />
                <SortableHead
                  label={t.columns.status}
                  link={sorting[ApplicationSort.Status]}
                  className="w-35"
                />
                <SortableHead
                  label={t.columns.waiting}
                  link={sorting[ApplicationSort.Waiting]}
                  className="w-25 text-right"
                />
                <TableHead scope="col" className="w-22">
                  <span className="sr-only">{t.columns.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {applications.map((application) => (
                <ApplicationRow
                  key={application.id}
                  application={application}
                  href={applicationHref(application.id)}
                  timeZone={timeZone}
                  now={now}
                  actions={actions}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {showMoreHref !== null && (
        <Button asChild variant="outline" className="self-center">
          {/* Stays where it is: the new rows appear below the ones already read. */}
          <Link href={showMoreHref} scroll={false}>
            {t.showMore}
          </Link>
        </Button>
      )}
    </div>
  );
}

type ListToolbarProps = ApplicationListControls;

function ListToolbar({ search, filters, total, matching, isFiltered }: ListToolbarProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full max-w-115">
          <ListSearch {...search} label={t.search.label} placeholder={t.search.placeholder} />
        </div>
        <p className="text-[13px] text-muted-foreground" aria-live="polite">
          {isFiltered ? t.countFiltered(matching, total) : t.count(total)}
        </p>
      </div>
      <ApplicationFilters {...filters} />
    </div>
  );
}
