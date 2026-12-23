import Link from "next/link";
import { ApplicationSort } from "@/domain/application/list";
import type { Application } from "@/domain/application/model";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/kit/button";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/ui/kit/table";
import { startsOverProps } from "@/ui/asked-href";
import { ListSearch, type ListSearchQuery } from "@/ui/ListSearch";
import { messages } from "@/ui/messages";
import {
  SEGMENTED_ITEM_CLASS,
  SEGMENTED_ITEM_OFF_CLASS,
  SEGMENTED_ITEM_ON_CLASS,
  SEGMENTED_TRACK_CLASS,
} from "@/ui/segmented";
import { SortableHead, type SortLink } from "@/ui/SortableHead";
import { type SortOption, SortSelect } from "@/ui/SortSelect";
import { ApplicationCard } from "./ApplicationCard";
import { ApplicationFilters, type ApplicationFiltersProps } from "./ApplicationFilters";
import { ApplicationRow, type ApplicationRowActions } from "./ApplicationRow";
import { ApplicationSelectionProvider } from "./ApplicationSelectionProvider";
import type { SelectableApplication } from "./row-selection";
import { type ApplicationBulkActions, SelectionBar } from "./SelectionBar";
import { SelectShownCheckbox } from "./SelectShownCheckbox";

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
  /** Every application the search and filters let through, shown or not, in the list's order. */
  allMatching: readonly SelectableApplication[];
  /** The view, its search and its filters; selected rows stay selected until it changes. */
  selectionScope: string;
  controls: ApplicationListControls | null;
  /** The column headers' links, from medium up. */
  sorting: Record<ApplicationSort, SortLink>;
  /** The sort select's options, on narrow in place of the headers. */
  sortOptions: readonly SortOption<ApplicationSort>[];
  addHref: string;
  activeHref: string;
  archivedHref: string;
  applicationHref: (id: string) => string;
  // The viewer's zone; dates show the day they fall on there.
  timeZone: string;
  // What "waiting" is counted up to.
  now: Date;
  actions: ApplicationRowActions;
  bulkActions: ApplicationBulkActions;
};

export function ApplicationList({
  applications,
  isArchived,
  isFilteredToNothing,
  showMoreHref,
  allMatching,
  selectionScope,
  controls,
  sorting,
  sortOptions,
  addHref,
  activeHref,
  archivedHref,
  applicationHref,
  timeZone,
  now,
  actions,
  bulkActions,
}: ApplicationListProps) {
  const emptyText = getEmptyText({ isFilteredToNothing, isArchived });
  const viewLinks = [
    { href: activeHref, label: t.views.active, isCurrent: !isArchived },
    { href: archivedHref, label: t.views.archived, isCurrent: isArchived },
  ];

  const label = isArchived ? t.views.archived : t.title;
  const buildRowProps = (application: Application) => ({
    application,
    href: applicationHref(application.id),
    timeZone,
    now,
    actions,
  });

  return (
    <ApplicationSelectionProvider
      scope={selectionScope}
      shownIds={applications.map(({ id }) => id)}
      allMatching={allMatching}
    >
      <div className="flex flex-col gap-4 medium:gap-4.5">
        <div className="flex items-center justify-between gap-2.5 medium:flex-wrap medium:gap-4">
          <nav
            aria-label={t.views.label}
            className={cn(SEGMENTED_TRACK_CLASS, "max-medium:flex-1")}
          >
            {viewLinks.map(({ href, label, isCurrent }) => (
              <Link
                key={href}
                href={href}
                {...startsOverProps}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  SEGMENTED_ITEM_CLASS,
                  "max-medium:flex-1 max-wide:inline-flex max-wide:h-9 max-wide:items-center max-wide:justify-center",
                  isCurrent ? SEGMENTED_ITEM_ON_CLASS : SEGMENTED_ITEM_OFF_CLASS,
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
          <Button
            asChild
            size="lg"
            className="rounded-[3px] px-3.5 font-semibold max-wide:h-11 max-medium:px-4"
          >
            {/* "Add" on narrow; the name stays whole at every width. */}
            <Link href={addHref} aria-label={t.add}>
              <span className="medium:hidden">{t.addShort}</span>
              <span className="max-medium:hidden">{t.add}</span>
            </Link>
          </Button>
        </div>

        {controls !== null && (
          <ListToolbar {...controls} sortOptions={sortOptions} isArchived={isArchived} />
        )}

        {/* Shown last, stuck to the bottom of the viewport; reached before the rows from the keyboard. */}
        {applications.length > 0 && <SelectionBar isArchived={isArchived} actions={bulkActions} />}

        {applications.length === 0 ? (
          <section aria-labelledby="applications-empty-title" className="flex flex-col gap-3">
            <h2 id="applications-empty-title" className="text-lg font-medium">
              {emptyText.title}
            </h2>
            <p className="max-w-prose text-muted-foreground">{emptyText.description}</p>
          </section>
        ) : (
          <div className="overflow-hidden rounded-lg border bg-card">
            <ul aria-label={label} className="divide-y medium:hidden">
              {applications.map((application) => (
                <ApplicationCard key={application.id} {...buildRowProps(application)} />
              ))}
            </ul>
            <div className="max-medium:hidden">
              <Table
                aria-label={label}
                className="[&_td]:px-3.5 [&_td]:py-2.25 [&_th]:px-1.5 max-wide:[&_td]:px-2 max-wide:[&_th]:px-0"
              >
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col" className="w-11">
                      {/* Level with the rows' checkboxes, whose cells are padded wider. */}
                      <div className="flex pl-2">
                        <SelectShownCheckbox />
                      </div>
                    </TableHead>
                    <SortableHead
                      label={t.columns.appliedAt}
                      link={sorting[ApplicationSort.AppliedAt]}
                      className="w-32"
                    />
                    <SortableHead
                      label={t.columns.company}
                      link={sorting[ApplicationSort.Company]}
                      // Below wide the label takes two lines, leaving room for the checkbox column.
                      className="max-wide:leading-tight max-wide:whitespace-normal"
                    />
                    <SortableHead
                      label={t.columns.city}
                      link={sorting[ApplicationSort.City]}
                      className="w-42.5 max-wide:hidden"
                    />
                    <SortableHead
                      label={t.columns.status}
                      link={sorting[ApplicationSort.Status]}
                      className="w-35"
                    />
                    <SortableHead
                      label={isArchived ? t.columns.sinceContact : t.columns.waiting}
                      link={sorting[ApplicationSort.Waiting]}
                      isRightAligned
                      // The archived label takes two lines, so the column is as wide as on the active list.
                      className={cn(
                        "w-25",
                        isArchived &&
                          "leading-tight whitespace-normal [&_a]:w-[min-content] [&_a]:text-left",
                      )}
                    />
                    <TableHead scope="col" className="w-22">
                      <span className="sr-only">{t.columns.actions}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {applications.map((application) => (
                    <ApplicationRow key={application.id} {...buildRowProps(application)} />
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
        {showMoreHref !== null && (
          <Button asChild variant="outline" className="self-center max-wide:h-11">
            {/* Stays where it is: the new rows appear below the ones already read. */}
            <Link href={showMoreHref} scroll={false}>
              {t.showMore}
            </Link>
          </Button>
        )}
      </div>
    </ApplicationSelectionProvider>
  );
}

type ListToolbarProps = ApplicationListControls & {
  sortOptions: readonly SortOption<ApplicationSort>[];
  isArchived: boolean;
};

function getSortText({ sort, direction }: SortOption<ApplicationSort>, isArchived: boolean) {
  return isArchived && sort === ApplicationSort.Waiting
    ? t.sort.sinceContact[direction]
    : t.sort.option[sort][direction];
}

// Narrow: search, then the count and the sort select on one row, then the chips.
function ListToolbar({
  search,
  filters,
  total,
  matching,
  isFiltered,
  sortOptions,
  isArchived,
}: ListToolbarProps) {
  return (
    <div className="flex flex-col gap-4 medium:gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-4">
        <div className="w-full medium:max-w-115">
          <ListSearch {...search} label={t.search.label} placeholder={t.search.placeholder} />
        </div>
        {/* Where both do not fit, the count wraps whole under the sort select. */}
        <div className="flex min-w-0 flex-1 flex-wrap-reverse items-center justify-between gap-x-2.5 gap-y-2">
          <p className="text-[13px] whitespace-nowrap text-muted-foreground" aria-live="polite">
            {isFiltered ? t.countFiltered(matching, total) : t.count(total)}
          </p>
          <div className="flex min-w-0 flex-[0_1_220px] medium:hidden">
            <SortSelect
              label={t.sort.label}
              options={sortOptions.map((option) => ({
                ...option,
                label: getSortText(option, isArchived),
              }))}
            />
          </div>
        </div>
      </div>
      <ApplicationFilters {...filters} />
    </div>
  );
}
