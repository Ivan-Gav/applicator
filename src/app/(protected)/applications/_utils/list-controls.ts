import {
  type ApplicationsListState,
  buildApplicationsPath,
  applicationsSearchParam,
  routes,
} from "@/app/routes";
import {
  type ApplicationListQuery,
  type ApplicationListView,
  ApplicationSort,
  defaultListQuery,
  getFirstDirection,
  isFiltered,
  type PlaceCount,
  SortDirection,
} from "@/domain/application/list";
import { type ApplicationStatus, applicationStatuses } from "@/domain/application/model";
import type { CalendarDay } from "@/lib/calendar-day";
import { normalizeForSearch } from "@/lib/normalize-for-search";
import { reverseDirection } from "@/lib/sort-direction";
import type { PlaceFilter } from "@/ui/applications/ApplicationFilters";
import type { ApplicationListControls } from "@/ui/applications/ApplicationList";
import type { SortLink } from "@/ui/SortableHead";
import type { SortOption } from "@/ui/SortSelect";

type ListState = Pick<ApplicationsListState, "view" | "query">;

/**
 * Search, filters and counts for one view of the list, each control's link
 * built here. Every link starts the list over at its first page.
 */
export function buildApplicationListControls(
  { view, query }: ListState,
  list: ApplicationListView,
  today: CalendarDay,
): ApplicationListControls | null {
  if (list.total === 0) {
    return null;
  }
  const buildPath = (changed: Partial<ApplicationListQuery>) =>
    buildApplicationsPath(view, { ...query, ...changed });
  // A status filtered on stays offered, so it can be switched off, even once the view holds none.
  const counts = new Map(list.statusCounts.map(({ status, count }) => [status, count]));
  const offered = applicationStatuses.filter(
    (status) => counts.has(status) || query.statuses.includes(status),
  );

  return {
    search: {
      action: routes.applications,
      name: applicationsSearchParam.search,
      value: query.search,
      shownParam: applicationsSearchParam.shown,
      hiddenFields: [...new URLSearchParams(buildPath({ search: "" }).split("?")[1])],
    },
    filters: {
      statuses: offered.map((status) => {
        const isOn = query.statuses.includes(status);
        return {
          status,
          count: counts.get(status) ?? 0,
          isOn,
          href: buildPath({ statuses: toggleValue(query.statuses, status) }),
        };
      }),
      waitingLong:
        list.waitingLongCount > 0 || query.isWaitingLongOnly
          ? {
              isOn: query.isWaitingLongOnly,
              href: buildPath({ isWaitingLongOnly: !query.isWaitingLongOnly }),
              count: list.waitingLongCount,
            }
          : null,
      cities: buildPlaceFilters(list.cityCounts, query.cities, (cities) => buildPath({ cities })),
      countries: buildPlaceFilters(list.countryCounts, query.countries, (countries) =>
        buildPath({ countries }),
      ),
      appliedDate: {
        from: query.appliedFrom,
        to: query.appliedTo,
        baseHref: buildPath({ appliedFrom: null, appliedTo: null }),
        fromParam: applicationsSearchParam.appliedFrom,
        toParam: applicationsSearchParam.appliedTo,
        shownParam: applicationsSearchParam.shown,
        today,
      },
      clearHref: isFiltered(query)
        ? buildPath({
            search: defaultListQuery.search,
            cities: defaultListQuery.cities,
            countries: defaultListQuery.countries,
            appliedFrom: defaultListQuery.appliedFrom,
            appliedTo: defaultListQuery.appliedTo,
            statuses: defaultListQuery.statuses,
            isWaitingLongOnly: defaultListQuery.isWaitingLongOnly,
          })
        : null,
    },
    total: list.total,
    matching: list.matching,
    isFiltered: isFiltered(query),
  };
}

/**
 * A city's or a country's menu: every place of the view, then any filtered on
 * that the view no longer holds, so it can be switched off. Spellings
 * differing only in case or accents name one place. Null while there is none.
 */
function buildPlaceFilters(
  viewCounts: readonly PlaceCount[],
  chosen: readonly string[],
  buildPathWith: (chosen: string[]) => string,
): PlaceFilter[] | null {
  const chosenKeys = new Set(chosen.map(normalizeForSearch));
  const viewKeys = new Set(viewCounts.map(({ name }) => normalizeForSearch(name)));
  const places = [
    ...viewCounts,
    ...chosen
      .filter((name) => !viewKeys.has(normalizeForSearch(name)))
      .map((name) => ({ name, count: 0 })),
  ];
  if (places.length === 0) {
    return null;
  }
  return places.map(({ name, count }) => {
    const key = normalizeForSearch(name);
    const isOn = chosenKeys.has(key);
    return {
      name,
      count,
      isOn,
      href: buildPathWith(
        isOn
          ? chosen.filter((chosenName) => normalizeForSearch(chosenName) !== key)
          : [...chosen, name],
      ),
    };
  });
}

/**
 * The list in an order, keeping its search and filters. The one path both the
 * column headers and the narrow sort select lead to.
 */
function buildSortedPath(
  { view, query }: ListState,
  sort: ApplicationSort,
  direction: SortDirection,
) {
  return buildApplicationsPath(view, { ...query, sort, direction });
}

/** Each column's header link: the ordered column reverses, any other starts in its first direction. */
export function buildApplicationSortLinks(state: ListState): Record<ApplicationSort, SortLink> {
  const { query } = state;
  const buildSortLink = (sort: ApplicationSort): SortLink => {
    const isOrdered = query.sort === sort;
    const direction = isOrdered ? reverseDirection(query.direction) : getFirstDirection(sort);
    return {
      href: buildSortedPath(state, sort, direction),
      direction: isOrdered ? query.direction : null,
    };
  };
  return {
    [ApplicationSort.AppliedAt]: buildSortLink(ApplicationSort.AppliedAt),
    [ApplicationSort.Company]: buildSortLink(ApplicationSort.Company),
    [ApplicationSort.City]: buildSortLink(ApplicationSort.City),
    [ApplicationSort.Status]: buildSortLink(ApplicationSort.Status),
    [ApplicationSort.Waiting]: buildSortLink(ApplicationSort.Waiting),
  };
}

/** The orders the narrow sort select offers, in its order. */
const selectableOrders: readonly (readonly [ApplicationSort, SortDirection])[] = [
  [ApplicationSort.AppliedAt, SortDirection.Descending],
  [ApplicationSort.AppliedAt, SortDirection.Ascending],
  [ApplicationSort.Company, SortDirection.Ascending],
  [ApplicationSort.Company, SortDirection.Descending],
  [ApplicationSort.Status, SortDirection.Ascending],
  [ApplicationSort.Waiting, SortDirection.Descending],
  [ApplicationSort.Waiting, SortDirection.Ascending],
];

/**
 * The narrow sort select's options. An order it does not offer, reached from a
 * column header on a wider screen, is added last, so the select can show it.
 */
export function buildApplicationSortOptions(state: ListState): SortOption<ApplicationSort>[] {
  const { sort: currentSort, direction: currentDirection } = state.query;
  const isOffered = selectableOrders.some(
    ([sort, direction]) => sort === currentSort && direction === currentDirection,
  );
  const orders = isOffered
    ? selectableOrders
    : [...selectableOrders, [currentSort, currentDirection] as const];
  return orders.map(([sort, direction]) => ({
    sort,
    direction,
    href: buildSortedPath(state, sort, direction),
    isSelected: sort === currentSort && direction === currentDirection,
  }));
}

function toggleValue(
  statuses: readonly ApplicationStatus[],
  status: ApplicationStatus,
): ApplicationStatus[] {
  return applicationStatuses.filter((candidate) =>
    candidate === status ? !statuses.includes(status) : statuses.includes(candidate),
  );
}

/**
 * What a selection of rows belongs to: the view, its search and its filters.
 * Equal for two states exactly when one only orders or extends the other's rows.
 */
export function buildSelectionScope({ view, query }: ListState): string {
  return buildApplicationsPath(view, {
    ...query,
    sort: defaultListQuery.sort,
    direction: defaultListQuery.direction,
  });
}
