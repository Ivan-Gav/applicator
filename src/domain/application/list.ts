import { matchesAlternateName, type CityIndex } from "@/domain/city/search";
import { type CalendarDay, getDayInZone } from "@/lib/calendar-day";
import { includesNormalized, normalizeForSearch } from "@/lib/normalize-for-search";
import { SortDirection } from "@/lib/sort-direction";
import { type Application, type ApplicationStatus, applicationStatuses } from "./model";
import { countDaysSinceContact, countDaysWithoutResponse, type WaitingFields } from "./rules";

// What the list can be ordered by.
export const ApplicationSort = {
  AppliedAt: "applied",
  Company: "company",
  City: "city",
  Status: "status",
  Waiting: "waiting",
} as const;
export type ApplicationSort = (typeof ApplicationSort)[keyof typeof ApplicationSort];

export { SortDirection } from "@/lib/sort-direction";

/** Days without a response from which an application counts as waiting long. */
export const LONG_WAIT_DAYS = 40;

/** Which applications of a view to show, and in what order. */
export type ApplicationListQuery = {
  /** Matched against company, position and city (see {@link matchesSearch}); blank matches everything. */
  search: string;
  /** Any of these, ignoring case and accents; none means every city. */
  cities: readonly string[];
  /** Any of these, ignoring case and accents; none means every country. */
  countries: readonly string[];
  /** Applied on this day or later, in the viewer's zone; an application without a date never is. */
  appliedFrom: CalendarDay | null;
  /** Applied on this day or earlier, in the viewer's zone; an application without a date never is. */
  appliedTo: CalendarDay | null;
  /** Any of these; none means every status. */
  statuses: readonly ApplicationStatus[];
  /** Only those waiting {@link LONG_WAIT_DAYS} days or more. */
  isWaitingLongOnly: boolean;
  sort: ApplicationSort;
  direction: SortDirection;
};

export const defaultListQuery: ApplicationListQuery = {
  search: "",
  cities: [],
  countries: [],
  appliedFrom: null,
  appliedTo: null,
  statuses: [],
  isWaitingLongOnly: false,
  sort: ApplicationSort.AppliedAt,
  direction: SortDirection.Descending,
};

/** The direction a first click on a column sorts in: dates and waits newest or longest first. */
export function getFirstDirection(sort: ApplicationSort): SortDirection {
  return sort === ApplicationSort.AppliedAt || sort === ApplicationSort.Waiting
    ? SortDirection.Descending
    : SortDirection.Ascending;
}

/** Whether the query narrows the view at all; the order does not count. */
export function isFiltered(query: ApplicationListQuery): boolean {
  return (
    normalizeForSearch(query.search) !== "" ||
    query.cities.length > 0 ||
    query.countries.length > 0 ||
    query.appliedFrom !== null ||
    query.appliedTo !== null ||
    query.statuses.length > 0 ||
    query.isWaitingLongOnly
  );
}

export function waitsLong(application: WaitingFields, now: Date): boolean {
  const days = countDaysWithoutResponse(application, now);
  return days !== null && days >= LONG_WAIT_DAYS;
}

/** What the list's days column counts: the wait, or for an archived application the days since contact. */
export function countListedDays(application: WaitingFields, now: Date): number | null {
  return application.archivedAt === null
    ? countDaysWithoutResponse(application, now)
    : countDaysSinceContact(application, now);
}

/**
 * In company, position or city, ignoring case, accents and punctuation; or in
 * another name the reference list knows the city by, from the start of a word.
 */
export function matchesSearch(
  application: Application,
  search: string,
  cities: CityIndex,
): boolean {
  if (matchesCompanyOrPosition(application, search)) {
    return true;
  }
  const { city, country } = application;
  if (city === null) {
    return false;
  }
  return includesNormalized(city, search) || matchesAlternateName(cities, city, country, search);
}

/** In the company name, ignoring case, accents and punctuation; blank text matches everything. */
export function matchesCompany(
  application: Pick<Application, "companyName">,
  text: string,
): boolean {
  return includesNormalized(application.companyName, text);
}

/** In company or position, ignoring case, accents and punctuation; blank text matches everything. */
export function matchesCompanyOrPosition(
  application: Pick<Application, "companyName" | "positionTitle">,
  text: string,
): boolean {
  return [application.companyName, application.positionTitle].some((field) =>
    includesNormalized(field, text),
  );
}

/** What the list filters with besides the query. */
export type ListContext = {
  now: Date;
  cities: CityIndex;
  /** The viewer's zone, whose days the date filter compares. */
  timeZone: string;
};

/** Whether an application passes every filter of `query`; prepared once for a whole view. */
export function buildApplicationFilter(
  query: ApplicationListQuery,
  { now, cities, timeZone }: ListContext,
): (application: Application) => boolean {
  const isInChosenCity = buildPlaceFilter(query.cities);
  const isInChosenCountry = buildPlaceFilter(query.countries);
  const isAppliedInRange = buildAppliedRangeFilter(query, timeZone);
  return (application) =>
    matchesSearch(application, query.search, cities) &&
    isInChosenCity(application.city) &&
    isInChosenCountry(application.country) &&
    isAppliedInRange(application.appliedAt) &&
    (query.statuses.length === 0 || query.statuses.includes(application.status)) &&
    (!query.isWaitingLongOnly || waitsLong(application, now));
}

// Spellings differing only in case or accents name one place; none chosen lets every one through.
function buildPlaceFilter(chosen: readonly string[]): (place: string | null) => boolean {
  const chosenPlaces = new Set(chosen.map(normalizeForSearch));
  return (place) =>
    chosenPlaces.size === 0 || (place !== null && chosenPlaces.has(normalizeForSearch(place)));
}

function buildAppliedRangeFilter(
  { appliedFrom, appliedTo }: Pick<ApplicationListQuery, "appliedFrom" | "appliedTo">,
  timeZone: string,
): (appliedAt: Date | null) => boolean {
  if (appliedFrom === null && appliedTo === null) {
    return () => true;
  }
  const getDay = getDayInZone(timeZone);
  return (appliedAt) => {
    if (appliedAt === null) {
      return false;
    }
    const day = getDay(appliedAt);
    return (appliedFrom === null || day >= appliedFrom) && (appliedTo === null || day <= appliedTo);
  };
}

/**
 * A sorted copy. Missing values sink to the bottom in either direction; ties
 * keep the order they came in.
 */
export function sortApplications(
  applications: readonly Application[],
  sort: ApplicationSort,
  direction: SortDirection,
  now: Date,
): Application[] {
  const key = getSortKey(sort, now);
  const sign = direction === SortDirection.Ascending ? 1 : -1;
  return applications.toSorted((a, b) => {
    const left = key(a);
    const right = key(b);
    if (left === null || right === null) {
      return left === right ? 0 : left === null ? 1 : -1;
    }
    return sign * compare(left, right);
  });
}

/** One status present in a view, with how many applications of the view hold it. */
export type StatusCount = {
  status: ApplicationStatus;
  count: number;
};

/** One city or country of a view, spelled as first stored, with how many applications are there. */
export type PlaceCount = {
  name: string;
  count: number;
};

/** What a page of the list needs to know about one view. */
export type ApplicationListView = {
  /** The first `limit` matching applications, in the query's order. */
  shown: Application[];
  /** Every application of the view. */
  total: number;
  /** The applications the query lets through. */
  matching: number;
  /** Every application the query lets through, shown or not, in the query's order. */
  allMatching: Pick<Application, "id" | "status">[];
  /** In process order, only statuses the view holds, counted over the whole view. */
  statusCounts: StatusCount[];
  /** How many of the whole view wait long; their filter is offered only when some do. */
  waitingLongCount: number;
  /** Alphabetically, every city of the whole view; spellings differing in case or accents count as one. */
  cityCounts: PlaceCount[];
  /** Every country of the whole view, counted as the cities are. */
  countryCounts: PlaceCount[];
};

export function buildApplicationListView(
  applications: readonly Application[],
  query: ApplicationListQuery,
  limit: number,
  context: ListContext,
): ApplicationListView {
  const { now } = context;
  const matching = sortApplications(
    applications.filter(buildApplicationFilter(query, context)),
    query.sort,
    query.direction,
    now,
  );
  return {
    shown: matching.slice(0, limit),
    total: applications.length,
    matching: matching.length,
    allMatching: matching.map(({ id, status }) => ({ id, status })),
    statusCounts: applicationStatuses
      .map((status) => ({
        status,
        count: applications.filter((application) => application.status === status).length,
      }))
      .filter(({ count }) => count > 0),
    waitingLongCount: applications.filter((application) => waitsLong(application, now)).length,
    cityCounts: countPlaces(applications.map(({ city }) => city)),
    countryCounts: countPlaces(applications.map(({ country }) => country)),
  };
}

function countPlaces(places: readonly (string | null)[]): PlaceCount[] {
  const counts = new Map<string, PlaceCount>();
  for (const place of places) {
    if (place !== null) {
      const key = normalizeForSearch(place);
      const counted = counts.get(key) ?? { name: place, count: 0 };
      counts.set(key, { ...counted, count: counted.count + 1 });
    }
  }
  return [...counts.values()].sort((a, b) => compare(a.name, b.name));
}

type SortValue = number | string;

function getSortKey(
  sort: ApplicationSort,
  now: Date,
): (application: Application) => SortValue | null {
  switch (sort) {
    case ApplicationSort.AppliedAt:
      return (application) => application.appliedAt?.getTime() ?? null;
    case ApplicationSort.Company:
      return (application) => application.companyName;
    case ApplicationSort.City:
      return (application) => application.city;
    case ApplicationSort.Status:
      return (application) => applicationStatuses.indexOf(application.status);
    case ApplicationSort.Waiting:
      return (application) => countListedDays(application, now);
  }
}

function compare(left: SortValue, right: SortValue): number {
  if (typeof left === "string" && typeof right === "string") {
    return left.localeCompare(right, undefined, { sensitivity: "base" });
  }
  return (left as number) - (right as number);
}
