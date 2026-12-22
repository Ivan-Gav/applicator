import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { toPageSearchParams } from "@/test/search-params";
import {
  ApplicationSort,
  defaultListQuery,
  getFirstDirection,
  SortDirection,
} from "@/domain/application/list";
import {
  ChartSeries,
  ChartStep,
  DashboardRange,
  defaultDashboardQuery,
} from "@/domain/application/dashboard";
import { DocumentSort, defaultDocumentListQuery } from "@/domain/document/list";
import { SignInFailureReason } from "@/domain/user/model";
import {
  ApplicationsView,
  buildAfterSignInPath,
  AFTER_SIGN_IN_ROUTE,
  buildApplicationPath,
  parseApplicationsListState,
  APPLICATIONS_PAGE_SIZE,
  buildApplicationsPath,
  applicationsSearchParam,
  parseApplicationsView,
  buildDashboardPath,
  parseDashboardQuery,
  dashboardSearchParam,
  DOCUMENT_FILE_OPEN_PARAM,
  buildDocumentFileOpenPath,
  buildDocumentFilePath,
  parseDocumentsListState,
  DOCUMENTS_PAGE_SIZE,
  buildDocumentsPath,
  documentsSearchParam,
  buildMagicLinkCallbackPath,
  readRedirectTo,
  REDIRECT_TO_PARAM,
  routes,
  buildSignInPath,
  signInSearchParam,
} from "./routes";

function toUrl(path: string): URL {
  return new URL(path, "http://localhost");
}

describe("buildSignInPath", () => {
  it("is the bare sign-in route without options", () => {
    expect(buildSignInPath()).toBe(routes.signIn);
  });

  it("carries the reason as a search parameter", () => {
    const url = toUrl(buildSignInPath({ reason: SignInFailureReason.VerifierMissing }));

    expect(url.pathname).toBe(routes.signIn);
    expect(url.searchParams.get(signInSearchParam.reason)).toBe(
      SignInFailureReason.VerifierMissing,
    );
  });

  it("carries the destination after sign-in, query included", () => {
    const destination = "/applications?status=rejected&sort=date";
    const url = toUrl(
      buildSignInPath({ reason: SignInFailureReason.SessionExpired, redirectTo: destination }),
    );

    expect(url.searchParams.get(signInSearchParam.reason)).toBe(SignInFailureReason.SessionExpired);
    expect(url.searchParams.get(signInSearchParam.redirectTo)).toBe(destination);
  });
});

describe("buildMagicLinkCallbackPath", () => {
  it("is the bare callback route without a destination", () => {
    expect(buildMagicLinkCallbackPath()).toBe(routes.authCallback);
    expect(buildMagicLinkCallbackPath(null)).toBe(routes.authCallback);
  });

  it("carries the destination as a search parameter", () => {
    const url = toUrl(buildMagicLinkCallbackPath("/applications?status=offer"));

    expect(url.pathname).toBe(routes.authCallback);
    expect(url.searchParams.get(REDIRECT_TO_PARAM)).toBe("/applications?status=offer");
  });
});

describe("buildAfterSignInPath", () => {
  it("keeps a same-site destination", () => {
    expect(buildAfterSignInPath("/applications/42")).toBe("/applications/42");
  });

  it.each([null, undefined, "", "//evil.com", "https://evil.com"])(
    "falls back to the default for %j",
    (value) => {
      expect(buildAfterSignInPath(value)).toBe(AFTER_SIGN_IN_ROUTE);
    },
  );
});

describe("readRedirectTo", () => {
  it("reads the destination from a path's query", () => {
    expect(readRedirectTo(buildSignInPath({ redirectTo: "/applications?status=offer" }))).toBe(
      "/applications?status=offer",
    );
  });

  it("is null for a path without it", () => {
    expect(readRedirectTo(routes.signIn)).toBeNull();
    expect(readRedirectTo(buildSignInPath({ reason: SignInFailureReason.LinkExpired }))).toBeNull();
  });
});

describe("buildApplicationPath", () => {
  it("is the application's id below the list", () => {
    expect(buildApplicationPath("00000000-0000-4000-8000-0000000000a1")).toBe(
      `${routes.applications}/00000000-0000-4000-8000-0000000000a1`,
    );
  });

  it("keeps an id within one path segment", () => {
    expect(toUrl(buildApplicationPath("../x?y")).pathname).toBe(
      `${routes.applications}/..%2Fx%3Fy`,
    );
  });
});

describe("buildApplicationsPath", () => {
  it("is the bare list for the active view", () => {
    expect(buildApplicationsPath()).toBe(routes.applications);
    expect(buildApplicationsPath(ApplicationsView.Active)).toBe(routes.applications);
  });

  it("carries the archived view as a search parameter that reads back as itself", () => {
    const url = toUrl(buildApplicationsPath(ApplicationsView.Archived));

    expect(url.pathname).toBe(routes.applications);
    expect(parseApplicationsView(url.searchParams.get(applicationsSearchParam.view))).toBe(
      ApplicationsView.Archived,
    );
  });
});

describe("parseApplicationsView", () => {
  it.each([undefined, null, "", "deleted", ["archived"]])(
    "reads %j as the active view",
    (value) => {
      expect(parseApplicationsView(value)).toBe(ApplicationsView.Active);
    },
  );
});

describe("parseApplicationsListState", () => {
  function parseState(path: string) {
    return parseApplicationsListState(toPageSearchParams(toUrl(path).searchParams));
  }

  it("reads a bare list as the active view, unfiltered, newest first, one page long", () => {
    expect(parseState(routes.applications)).toEqual({
      view: ApplicationsView.Active,
      query: defaultListQuery,
      shown: APPLICATIONS_PAGE_SIZE,
    });
  });

  it("reads back every part of a path it built", () => {
    const state = {
      view: ApplicationsView.Archived,
      query: {
        search: "platform engineer",
        cities: ["Frankfurt am Main", "Washington, D.C."],
        countries: ["Germany", "United States"],
        appliedFrom: "2026-09-01",
        appliedTo: "2026-11-30",
        statuses: ["applied", "interview"] as const,
        isWaitingLongOnly: true,
        sort: ApplicationSort.Company,
        direction: SortDirection.Descending,
      },
      shown: 150,
    };

    expect(parseState(buildApplicationsPath(state.view, state.query, state.shown))).toEqual(state);
  });

  it("reads a date applied only when it is a real day", () => {
    const { appliedFrom, appliedTo } = applicationsSearchParam;

    expect(
      parseState(`${routes.applications}?${appliedFrom}=2026-02-30&${appliedTo}=yesterday`).query,
    ).toMatchObject({ appliedFrom: null, appliedTo: null });
    expect(parseState(`${routes.applications}?${appliedTo}=2026-02-28`).query).toMatchObject({
      appliedFrom: null,
      appliedTo: "2026-02-28",
    });
  });

  it("writes the dates applied after the rest of the list's state, before the page length", () => {
    const { status, sort, direction, appliedFrom, shown } = applicationsSearchParam;
    const path = buildApplicationsPath(
      ApplicationsView.Active,
      {
        ...defaultListQuery,
        appliedFrom: "2026-09-01",
        statuses: ["applied"],
        direction: SortDirection.Ascending,
      },
      APPLICATIONS_PAGE_SIZE * 2,
    );

    expect(path).toBe(
      `${routes.applications}?${status}=applied&${sort}=${ApplicationSort.AppliedAt}&${direction}=asc&${appliedFrom}=2026-09-01&${shown}=100`,
    );
  });

  it("writes the order whole, column and direction, whenever it is not the default", () => {
    const { sort, direction } = applicationsSearchParam;

    expect(
      buildApplicationsPath(ApplicationsView.Active, {
        ...defaultListQuery,
        sort: ApplicationSort.Waiting,
        direction: getFirstDirection(ApplicationSort.Waiting),
      }),
    ).toBe(`${routes.applications}?${sort}=${ApplicationSort.Waiting}&${direction}=desc`);
    expect(
      buildApplicationsPath(ApplicationsView.Active, {
        ...defaultListQuery,
        direction: SortDirection.Ascending,
      }),
    ).toBe(`${routes.applications}?${sort}=${ApplicationSort.AppliedAt}&${direction}=asc`);
  });

  it("leaves the default order out of the path", () => {
    expect(buildApplicationsPath(ApplicationsView.Active, defaultListQuery)).toBe(
      routes.applications,
    );
  });

  it.each(["company", "applied", "waiting"])(
    "reads a missing direction as descending, for sort=%s too",
    (sort) => {
      expect(parseState(`${routes.applications}?sort=${sort}`).query.direction).toBe(
        SortDirection.Descending,
      );
    },
  );

  it("ignores what it does not know", () => {
    expect(
      parseState(
        `${routes.applications}?status=applied,hired,,offer&waiting=yes&sort=salary&dir=up&shown=abc`,
      ),
    ).toEqual({
      view: ApplicationsView.Active,
      query: { ...defaultListQuery, statuses: ["applied", "offer"] },
      shown: APPLICATIONS_PAGE_SIZE,
    });
  });

  it("ignores a blank city", () => {
    expect(parseState(`${routes.applications}?city=%20`).query.cities).toEqual([]);
  });

  it.each(["0", "-50", "10", "1e3", "2.5"])("shows one page for shown=%s", (shown) => {
    expect(parseState(`${routes.applications}?shown=${shown}`).shown).toBe(APPLICATIONS_PAGE_SIZE);
  });

  it("takes the first of repeated parameters", () => {
    expect(parseApplicationsListState({ q: ["acme", "globex"] }).query.search).toBe("acme");
  });
});

describe("buildDocumentFilePath and buildDocumentFileOpenPath", () => {
  it("save and show the same version's file", () => {
    expect(buildDocumentFilePath("v1")).toBe(`${routes.apiDocumentFiles}/v1`);
    expect(toUrl(buildDocumentFileOpenPath("v1")).searchParams.has(DOCUMENT_FILE_OPEN_PARAM)).toBe(
      true,
    );
    expect(toUrl(buildDocumentFileOpenPath("v1")).pathname).toBe(`${routes.apiDocumentFiles}/v1`);
  });
});

describe("parseDocumentsListState", () => {
  function parseState(path: string) {
    return parseDocumentsListState(toPageSearchParams(toUrl(path).searchParams));
  }

  it("reads the bare list as unfiltered, newest upload first, one page long", () => {
    expect(buildDocumentsPath()).toBe(routes.documents);
    expect(parseState(routes.documents)).toEqual({
      query: defaultDocumentListQuery,
      shown: DOCUMENTS_PAGE_SIZE,
    });
  });

  it("reads back every part of a path it built", () => {
    const state = {
      query: {
        search: "frontend dev",
        types: ["cv", "diploma"] as const,
        languages: ["de", "ru"] as const,
        sort: DocumentSort.Language,
        direction: SortDirection.Descending,
      },
      shown: 60,
    };

    expect(parseState(buildDocumentsPath(state.query, state.shown))).toEqual(state);
  });

  it("drops what it does not know and never shows less than a page", () => {
    const paramName = documentsSearchParam;

    expect(
      parseState(
        `${routes.documents}?${paramName.type}=cv,passport&${paramName.language}=fr,en&${paramName.sort}=size&${paramName.direction}=up&${paramName.shown}=3`,
      ),
    ).toEqual({
      query: { ...defaultDocumentListQuery, types: ["cv"], languages: ["en"] },
      shown: DOCUMENTS_PAGE_SIZE,
    });
  });
});

describe("buildDashboardPath and parseDashboardQuery", () => {
  function parseQuery(path: string) {
    return parseDashboardQuery(toPageSearchParams(toUrl(path).searchParams));
  }

  it("is the bare route for the default query, which reads back as the default", () => {
    expect(buildDashboardPath()).toBe(routes.dashboard);
    expect(parseQuery(routes.dashboard)).toEqual(defaultDashboardQuery);
  });

  it("reads back every part of a path it built", () => {
    const query = {
      range: DashboardRange.Custom,
      from: "2026-08-10",
      to: "2026-11-10",
      step: ChartStep.Month,
      lines: [ChartSeries.Screening, ChartSeries.Offers],
      shouldIncludeArchived: true,
    };

    expect(parseQuery(buildDashboardPath(query))).toEqual(query);
  });

  it("keeps the days of a range that is not custom out of the path", () => {
    const path = buildDashboardPath({
      ...defaultDashboardQuery,
      range: DashboardRange.Last30Days,
      from: "2026-08-10",
    });

    expect(toUrl(path).searchParams.has(dashboardSearchParam.from)).toBe(false);
    expect(parseQuery(path)).toEqual({
      ...defaultDashboardQuery,
      range: DashboardRange.Last30Days,
    });
  });

  it("tells no line chosen from the default lines", () => {
    const none = buildDashboardPath({ ...defaultDashboardQuery, lines: [] });

    expect(toUrl(none).searchParams.get(dashboardSearchParam.lines)).toBe("");
    expect(parseQuery(none).lines).toEqual([]);
  });

  it("writes the lines in the order they are offered, whatever order they were chosen in", () => {
    const path = buildDashboardPath({
      ...defaultDashboardQuery,
      lines: [ChartSeries.Rejections, ChartSeries.Interviews, ChartSeries.Sent],
    });

    expect(path).toBe(routes.dashboard);
  });

  it("ignores what it does not know, and a day that is not one", () => {
    expect(
      parseQuery(
        `${routes.dashboard}?range=week&step=year&lines=sent,ghosted&archived=yes&from=2026-02-30`,
      ),
    ).toEqual({ ...defaultDashboardQuery, lines: [ChartSeries.Sent] });
    expect(parseQuery(`${routes.dashboard}?range=custom&from=yesterday&to=2026-11-01`)).toEqual({
      ...defaultDashboardQuery,
      range: DashboardRange.Custom,
      to: "2026-11-01",
    });
  });
});

describe("routes.oauthConsent", () => {
  it("is the consent path the local Supabase is configured with", () => {
    const config = readFileSync(new URL("../../supabase/config.toml", import.meta.url), "utf8");
    const section = config.slice(config.indexOf("[auth.oauth_server]"));

    expect(section).toMatch(
      new RegExp(`^authorization_url_path = "${routes.oauthConsent}"\\r?$`, "m"),
    );
  });
});
