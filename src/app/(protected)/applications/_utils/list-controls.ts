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
  SortDirection,
} from "@/domain/application/list";
import { type ApplicationStatus, applicationStatuses } from "@/domain/application/model";
import { normalizeForSearch } from "@/lib/normalize-for-search";
import type { ApplicationListControls } from "@/ui/applications/ApplicationList";
import type { SortLink } from "@/ui/SortableHead";

type ListState = Pick<ApplicationsListState, "view" | "query">;

/**
 * Search, filters and counts for one view of the list, each control's link
 * built here. Every link starts the list over at its first page.
 */
export function buildApplicationListControls(
  { view, query }: ListState,
  list: ApplicationListView,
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
  // Likewise a city filtered on, though the view no longer holds it.
  // Spellings differing only in case or accents name one city.
  const chosenCities = new Set(query.cities.map(normalizeForSearch));
  const viewCities = new Set(list.cityCounts.map(({ city }) => normalizeForSearch(city)));
  const cities = [
    ...list.cityCounts,
    ...query.cities
      .filter((city) => !viewCities.has(normalizeForSearch(city)))
      .map((city) => ({ city, count: 0 })),
  ];

  return {
    search: {
      action: routes.applications,
      name: applicationsSearchParam.search,
      value: query.search,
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
      cities:
        cities.length > 0
          ? cities.map(({ city, count }) => ({
              city,
              count,
              isOn: chosenCities.has(normalizeForSearch(city)),
              href: buildPath({
                cities: chosenCities.has(normalizeForSearch(city))
                  ? query.cities.filter(
                      (chosen) => normalizeForSearch(chosen) !== normalizeForSearch(city),
                    )
                  : [...query.cities, city],
              }),
            }))
          : null,
      clearHref: isFiltered(query)
        ? buildPath({
            search: defaultListQuery.search,
            cities: defaultListQuery.cities,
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

/** Each column's header link: the ordered column reverses, any other starts in its first direction. */
export function buildApplicationSortLinks({
  view,
  query,
}: ListState): Record<ApplicationSort, SortLink> {
  const buildSortLink = (sort: ApplicationSort): SortLink => {
    const isOrdered = query.sort === sort;
    const direction = isOrdered ? reverseDirection(query.direction) : getFirstDirection(sort);
    return {
      href: buildApplicationsPath(view, { ...query, sort, direction }),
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

function toggleValue(
  statuses: readonly ApplicationStatus[],
  status: ApplicationStatus,
): ApplicationStatus[] {
  return applicationStatuses.filter((candidate) =>
    candidate === status ? !statuses.includes(status) : statuses.includes(candidate),
  );
}

function reverseDirection(direction: SortDirection): SortDirection {
  return direction === SortDirection.Ascending ? SortDirection.Descending : SortDirection.Ascending;
}
