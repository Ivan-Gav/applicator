import {
  type ApplicationListQuery,
  ApplicationSort,
  defaultListQuery,
  SortDirection,
} from "@/domain/application/list";
import {
  ChartStep,
  chartSeries,
  DashboardRange,
  type DashboardQuery,
  defaultDashboardQuery,
} from "@/domain/application/dashboard";
import { applicationStatuses } from "@/domain/application/model";
import {
  type DocumentListQuery,
  DocumentSort,
  defaultDocumentListQuery,
} from "@/domain/document/list";
import { documentLanguages, documentTypes } from "@/domain/document/model";
import type { SignInFailureReason } from "@/domain/user/model";
import { isCalendarDay } from "@/lib/calendar-day";
import { toSameSitePath } from "@/lib/same-site-path";

export const routes = {
  home: "/",
  signIn: "/sign-in",
  authCallback: "/auth/callback",
  applications: "/applications",
  newApplication: "/applications/new",
  documents: "/documents",
  dashboard: "/dashboard",
  apiCities: "/api/cities",
  apiSources: "/api/sources",
  apiDocumentFiles: "/api/document-files",
  apiMcp: "/api/mcp",
  // Supabase sends the browser here; supabase/config.toml names the same path.
  oauthConsent: "/oauth/consent",
  // RFC 9728: where an OAuth client learns who issues tokens for the MCP server.
  protectedResourceMetadata: "/.well-known/oauth-protected-resource",
} as const;

// Present on a document file's address when the browser is to show the file
// rather than save it.
export const DOCUMENT_FILE_OPEN_PARAM = "open";

/** Where the browser saves the file of one document version. */
export function buildDocumentFilePath(versionId: string): string {
  return `${routes.apiDocumentFiles}/${encodeURIComponent(versionId)}`;
}

/** Where the browser shows the file of one document version, for a format it can show. */
export function buildDocumentFileOpenPath(versionId: string): string {
  return `${buildDocumentFilePath(versionId)}?${DOCUMENT_FILE_OPEN_PARAM}`;
}

export const documentsSearchParam = {
  search: "q",
  // Comma-separated, e.g. "cv,diploma".
  type: "type",
  // Comma-separated, e.g. "en,de".
  language: "lang",
  sort: "sort",
  direction: "dir",
  // How many documents the list shows; "Show more" raises it by a page.
  shown: "shown",
} as const;

/** Documents the list shows at first, and adds per "Show more". */
export const DOCUMENTS_PAGE_SIZE = 20;

/** The documents list as `query` and `shown` describe it; defaults stay out of the URL. */
export function buildDocumentsPath(
  query: DocumentListQuery = defaultDocumentListQuery,
  shown: number = DOCUMENTS_PAGE_SIZE,
): string {
  const paramName = documentsSearchParam;
  const params = new URLSearchParams();
  if (query.search.trim() !== "") {
    params.set(paramName.search, query.search);
  }
  if (query.types.length > 0) {
    params.set(paramName.type, query.types.join(","));
  }
  if (query.languages.length > 0) {
    params.set(paramName.language, query.languages.join(","));
  }
  // The order is written whole, field and direction, or not at all.
  if (
    query.sort !== defaultDocumentListQuery.sort ||
    query.direction !== defaultDocumentListQuery.direction
  ) {
    params.set(paramName.sort, query.sort);
    params.set(paramName.direction, query.direction);
  }
  if (shown !== DOCUMENTS_PAGE_SIZE) {
    params.set(paramName.shown, String(shown));
  }
  const search = params.toString();
  return search ? `${routes.documents}?${search}` : routes.documents;
}

export type DocumentsListState = {
  query: DocumentListQuery;
  shown: number;
};

/** What a documents list request asks for. Anything unknown or malformed falls back to the default. */
export function parseDocumentsListState(params: SearchParams): DocumentsListState {
  const paramName = documentsSearchParam;
  const types = readCommaList(params, paramName.type);
  const languages = readCommaList(params, paramName.language);

  return {
    query: {
      search: readFirstParam(params, paramName.search) ?? defaultDocumentListQuery.search,
      types: documentTypes.filter((type) => types.has(type)),
      languages: documentLanguages.filter((language) => languages.has(language)),
      sort:
        findOneOf(Object.values(DocumentSort), readFirstParam(params, paramName.sort)) ??
        defaultDocumentListQuery.sort,
      direction:
        findOneOf(Object.values(SortDirection), readFirstParam(params, paramName.direction)) ??
        defaultDocumentListQuery.direction,
    },
    shown: parseShownCount(readFirstParam(params, paramName.shown), DOCUMENTS_PAGE_SIZE),
  };
}

// Digits only, so "1e3" or "2.5" are not taken for a count; never less than a page.
function parseShownCount(param: string | undefined, pageSize: number): number {
  const shown = /^\d+$/.test(param ?? "") ? Number(param) : pageSize;
  return Number.isSafeInteger(shown) ? Math.max(shown, pageSize) : pageSize;
}

// The search `routes.apiCities` answers.
export const CITY_SEARCH_PARAM = "q";

/** The city search, as the city field asks it. */
export const citySearch = { action: routes.apiCities, name: CITY_SEARCH_PARAM } as const;

// The search `routes.apiSources` answers.
export const SOURCE_SEARCH_PARAM = "q";

/** The source search, as the source field asks it. */
export const sourceSearch = { action: routes.apiSources, name: SOURCE_SEARCH_PARAM } as const;

export const AFTER_SIGN_IN_ROUTE = routes.applications;

/** The page of one application. */
export function buildApplicationPath(id: string): string {
  return `${routes.applications}/${encodeURIComponent(id)}`;
}

export const applicationsSearchParam = {
  view: "view",
  search: "q",
  // Repeated, once per city: a city's name may hold a comma.
  city: "city",
  // Repeated, once per country, as the city.
  country: "country",
  // Comma-separated, e.g. "applied,interview".
  status: "status",
  waiting: "waiting",
  sort: "sort",
  direction: "dir",
  // YYYY-MM-DD, days applied in the viewer's time zone; either may be absent.
  // Written after the rest of the list's state, so the date filter can add them to a path built here.
  appliedFrom: "from",
  appliedTo: "to",
  // How many rows the list shows; "Show more" raises it by a page.
  shown: "shown",
} as const;

// The value of `waiting` that keeps only applications waiting long.
export const WAITING_LONG_PARAM = "long";

/** Rows the list shows at first, and adds per "Show more". */
export const APPLICATIONS_PAGE_SIZE = 50;

// Which applications the list shows.
export const ApplicationsView = {
  Active: "active",
  Archived: "archived",
} as const;
export type ApplicationsView = (typeof ApplicationsView)[keyof typeof ApplicationsView];

/** The list as `view`, `query` and `shown` describe it; defaults stay out of the URL. */
export function buildApplicationsPath(
  view: ApplicationsView = ApplicationsView.Active,
  query: ApplicationListQuery = defaultListQuery,
  shown: number = APPLICATIONS_PAGE_SIZE,
): string {
  const paramName = applicationsSearchParam;
  const params = new URLSearchParams();
  if (view !== ApplicationsView.Active) {
    params.set(paramName.view, view);
  }
  if (query.search.trim() !== "") {
    params.set(paramName.search, query.search);
  }
  for (const city of query.cities) {
    params.append(paramName.city, city);
  }
  for (const country of query.countries) {
    params.append(paramName.country, country);
  }
  if (query.statuses.length > 0) {
    params.set(paramName.status, query.statuses.join(","));
  }
  if (query.isWaitingLongOnly) {
    params.set(paramName.waiting, WAITING_LONG_PARAM);
  }
  // The order is written whole, column and direction, or not at all.
  if (query.sort !== defaultListQuery.sort || query.direction !== defaultListQuery.direction) {
    params.set(paramName.sort, query.sort);
    params.set(paramName.direction, query.direction);
  }
  if (query.appliedFrom !== null) {
    params.set(paramName.appliedFrom, query.appliedFrom);
  }
  if (query.appliedTo !== null) {
    params.set(paramName.appliedTo, query.appliedTo);
  }
  if (shown !== APPLICATIONS_PAGE_SIZE) {
    params.set(paramName.shown, String(shown));
  }
  const search = params.toString();
  return search ? `${routes.applications}?${search}` : routes.applications;
}

export type ApplicationsListState = {
  view: ApplicationsView;
  query: ApplicationListQuery;
  shown: number;
};

type SearchParams = Record<string, string | string[] | undefined>;

/** What a list request asks for. Anything unknown or malformed falls back to the default. */
export function parseApplicationsListState(params: SearchParams): ApplicationsListState {
  const paramName = applicationsSearchParam;
  const requestedStatuses = readCommaList(params, paramName.status);
  const sort =
    findOneOf(Object.values(ApplicationSort), readFirstParam(params, paramName.sort)) ??
    defaultListQuery.sort;
  const readDay = (name: string) => {
    const day = readFirstParam(params, name);
    return isCalendarDay(day) ? day : null;
  };

  return {
    view: parseApplicationsView(readFirstParam(params, paramName.view)),
    query: {
      search: readFirstParam(params, paramName.search) ?? defaultListQuery.search,
      cities: readPlaces(params, paramName.city),
      countries: readPlaces(params, paramName.country),
      appliedFrom: readDay(paramName.appliedFrom),
      appliedTo: readDay(paramName.appliedTo),
      statuses: applicationStatuses.filter((status) => requestedStatuses.has(status)),
      isWaitingLongOnly: readFirstParam(params, paramName.waiting) === WAITING_LONG_PARAM,
      sort,
      // A missing direction reads the same for every column.
      direction:
        findOneOf(Object.values(SortDirection), readFirstParam(params, paramName.direction)) ??
        SortDirection.Descending,
    },
    shown: parseShownCount(readFirstParam(params, paramName.shown), APPLICATIONS_PAGE_SIZE),
  };
}

// The non-blank values of a repeated parameter, trimmed.
function readPlaces(params: SearchParams, name: string): string[] {
  return readAllParams(params, name)
    .map((place) => place.trim())
    .filter((place) => place !== "");
}

function findOneOf<T extends string>(values: readonly T[], value: unknown): T | undefined {
  return values.find((candidate) => candidate === value);
}

function readFirstParam(params: SearchParams, name: string): string | undefined {
  const raw = params[name];
  return Array.isArray(raw) ? raw[0] : raw;
}

function readAllParams(params: SearchParams, name: string): string[] {
  const raw = params[name];
  if (raw === undefined) {
    return [];
  }
  return Array.isArray(raw) ? raw : [raw];
}

// The values of a comma-separated parameter.
function readCommaList(params: SearchParams, name: string): Set<string> {
  return new Set(readFirstParam(params, name)?.split(","));
}

/** The view a list request asks for; anything unknown is the active view. */
export function parseApplicationsView(value: unknown): ApplicationsView {
  return value === ApplicationsView.Archived ? ApplicationsView.Archived : ApplicationsView.Active;
}

export const dashboardSearchParam = {
  range: "range",
  // YYYY-MM-DD, days in the viewer's time zone; written for a custom range only.
  from: "from",
  to: "to",
  step: "step",
  // Comma-separated, e.g. "sent,iv"; present and empty when no line is chosen.
  lines: "lines",
  archived: "archived",
} as const;

// The value of `archived` that counts archived applications too.
export const INCLUDE_ARCHIVED_PARAM = "include";

/** The dashboard as `query` describes it; defaults stay out of the URL. */
export function buildDashboardPath(query: DashboardQuery = defaultDashboardQuery): string {
  const paramName = dashboardSearchParam;
  const params = new URLSearchParams();
  if (query.range !== defaultDashboardQuery.range) {
    params.set(paramName.range, query.range);
  }
  if (query.range === DashboardRange.Custom) {
    if (query.from) {
      params.set(paramName.from, query.from);
    }
    if (query.to) {
      params.set(paramName.to, query.to);
    }
  }
  if (query.step !== defaultDashboardQuery.step) {
    params.set(paramName.step, query.step);
  }
  const lines = chartSeries.filter((series) => query.lines.includes(series));
  const defaultLines = chartSeries.filter((series) => defaultDashboardQuery.lines.includes(series));
  if (lines.join(",") !== defaultLines.join(",")) {
    params.set(paramName.lines, lines.join(","));
  }
  if (query.shouldIncludeArchived) {
    params.set(paramName.archived, INCLUDE_ARCHIVED_PARAM);
  }
  const search = params.toString();
  return search ? `${routes.dashboard}?${search}` : routes.dashboard;
}

/** What a dashboard request asks for. Anything unknown or malformed falls back to the default. */
export function parseDashboardQuery(params: SearchParams): DashboardQuery {
  const paramName = dashboardSearchParam;
  const range =
    findOneOf(Object.values(DashboardRange), readFirstParam(params, paramName.range)) ??
    defaultDashboardQuery.range;
  const readCustomDay = (name: string) => {
    const day = readFirstParam(params, name);
    return range === DashboardRange.Custom && isCalendarDay(day) ? day : null;
  };
  const lines = readFirstParam(params, paramName.lines);
  const chosenLines = new Set(lines?.split(","));

  return {
    range,
    from: readCustomDay(paramName.from),
    to: readCustomDay(paramName.to),
    step:
      findOneOf(Object.values(ChartStep), readFirstParam(params, paramName.step)) ??
      defaultDashboardQuery.step,
    lines:
      lines === undefined
        ? defaultDashboardQuery.lines
        : chartSeries.filter((series) => chosenLines.has(series)),
    shouldIncludeArchived: readFirstParam(params, paramName.archived) === INCLUDE_ARCHIVED_PARAM,
  };
}

export const SOURCE_REPOSITORY_URL = "https://github.com/Ivan-Gav/applicator";

/** The description of the JSON an application can be pasted as. */
export const APPLICATION_JSON_FORMAT_URL = `${SOURCE_REPOSITORY_URL}/blob/main/docs/application-json.md`;

// The source of the city list and its licence, which requires attribution.
export const placeDataSource = {
  sourceHref: "https://www.geonames.org/",
  licenceHref: "https://creativecommons.org/licenses/by/4.0/",
} as const;

export const REDIRECT_TO_PARAM = "redirectTo";

export const signInSearchParam = {
  reason: "reason",
  redirectTo: REDIRECT_TO_PARAM,
} as const;

// A SignInFailureReason from the proxy to requireUser(). Only the proxy may set
// it; a client's copy is stripped there.
export const SIGN_IN_REASON_HEADER = "x-sign-in-reason";

// The path and query of the request, which layouts cannot read otherwise. Only
// the proxy may set it; a client's copy is overwritten there. Every reader
// still passes it through toSameSitePath().
export const REQUESTED_PATH_HEADER = "x-requested-path";

export type SignInPathOptions = {
  reason?: SignInFailureReason | undefined;
  redirectTo?: string | null | undefined;
};

export function buildSignInPath({ reason, redirectTo }: SignInPathOptions = {}): string {
  const params = new URLSearchParams();
  if (reason) {
    params.set(signInSearchParam.reason, reason);
  }
  if (redirectTo) {
    params.set(signInSearchParam.redirectTo, redirectTo);
  }
  const query = params.toString();
  return query ? `${routes.signIn}?${query}` : routes.signIn;
}

export function buildMagicLinkCallbackPath(redirectTo?: string | null): string {
  if (!redirectTo) {
    return routes.authCallback;
  }
  const params = new URLSearchParams({ [REDIRECT_TO_PARAM]: redirectTo });
  return `${routes.authCallback}?${params.toString()}`;
}

/** The destination after sign-in: `redirectTo` if it stays on this site, the default otherwise. */
export function buildAfterSignInPath(redirectTo: unknown): string {
  return toSameSitePath(redirectTo) ?? AFTER_SIGN_IN_ROUTE;
}

/** The `redirectTo` a path carries in its query, if any; not yet validated. */
export function readRedirectTo(path: string): string | null {
  const queryStart = path.indexOf("?");
  return queryStart === -1
    ? null
    : new URLSearchParams(path.slice(queryStart)).get(REDIRECT_TO_PARAM);
}
