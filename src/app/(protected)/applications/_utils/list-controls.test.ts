import { describe, expect, it } from "vitest";
import { toPageSearchParams } from "@/test/search-params";
import {
  ApplicationsView,
  parseApplicationsListState,
  APPLICATIONS_PAGE_SIZE,
  applicationsSearchParam,
  routes,
} from "@/app/routes";
import {
  type ApplicationListQuery,
  type ApplicationListView,
  ApplicationSort,
  defaultListQuery,
  SortDirection,
} from "@/domain/application/list";
import {
  buildApplicationListControls,
  buildApplicationSortLinks,
  buildApplicationSortOptions,
  buildSelectionScope,
} from "./list-controls";

const VIEW = ApplicationsView.Active;
const TODAY = "2026-12-22";

function buildView(overrides: Partial<ApplicationListView> = {}): ApplicationListView {
  return {
    shown: [],
    total: 5,
    matching: 5,
    allMatching: [],
    statusCounts: [
      { status: "applied", count: 3 },
      { status: "rejected", count: 2 },
    ],
    waitingLongCount: 0,
    cityCounts: [
      { name: "Berlin", count: 1 },
      { name: "Munich", count: 3 },
    ],
    countryCounts: [
      { name: "Austria", count: 2 },
      { name: "Germany", count: 3 },
    ],
    ...overrides,
  };
}

// What the list would ask for after following `href`.
function parseStateAt(href: string) {
  return parseApplicationsListState(
    toPageSearchParams(new URL(href, "http://localhost").searchParams),
  );
}

function buildControlsFor(query: ApplicationListQuery, list = buildView()) {
  const controls = buildApplicationListControls({ view: VIEW, query }, list, TODAY);
  if (!controls) {
    throw new Error("expected controls");
  }
  return controls;
}

describe("buildApplicationListControls", () => {
  it("offers nothing to search or filter in an empty view", () => {
    expect(
      buildApplicationListControls(
        { view: VIEW, query: defaultListQuery },
        buildView({ total: 0 }),
        TODAY,
      ),
    ).toBeNull();
  });

  it("offers a chip per status the view holds, each switching only itself", () => {
    const query = { ...defaultListQuery, statuses: ["applied"] as const };

    const [applied, rejected] = buildControlsFor(query).filters.statuses;

    expect(applied).toMatchObject({ status: "applied", count: 3, isOn: true });
    expect(rejected).toMatchObject({ status: "rejected", count: 2, isOn: false });
    expect(parseStateAt(applied!.href).query.statuses).toEqual([]);
    expect(parseStateAt(rejected!.href).query.statuses).toEqual(["applied", "rejected"]);
  });

  it("keeps a chip that is on even when the view no longer holds its status", () => {
    const query = { ...defaultListQuery, statuses: ["offer"] as const };

    expect(
      buildControlsFor(query).filters.statuses.map(({ status, count }) => [status, count]),
    ).toEqual([
      ["applied", 3],
      ["offer", 0],
      ["rejected", 2],
    ]);
  });

  it("offers the long-wait filter only while some application waits long, or it is on", () => {
    expect(buildControlsFor(defaultListQuery).filters.waitingLong).toBeNull();

    const offered = buildControlsFor(defaultListQuery, buildView({ waitingLongCount: 1 })).filters
      .waitingLong;
    expect(offered?.isOn).toBe(false);
    expect(parseStateAt(offered!.href).query.isWaitingLongOnly).toBe(true);

    expect(
      buildControlsFor({ ...defaultListQuery, isWaitingLongOnly: true }).filters.waitingLong?.isOn,
    ).toBe(true);
  });

  it("offers the cities of the view, each switching only itself, however spelled in the URL", () => {
    const query = { ...defaultListQuery, cities: ["munich"] };

    const [berlin, munich] = buildControlsFor(query).filters.cities ?? [];

    expect(berlin).toMatchObject({ name: "Berlin", count: 1, isOn: false });
    expect(munich).toMatchObject({ name: "Munich", count: 3, isOn: true });
    expect(parseStateAt(berlin!.href).query.cities).toEqual(["munich", "Berlin"]);
    expect(parseStateAt(munich!.href).query.cities).toEqual([]);
  });

  it("keeps a city filtered on even when the view no longer holds it", () => {
    const cities = buildControlsFor({ ...defaultListQuery, cities: ["Vienna"] }).filters.cities;

    expect(cities?.map(({ name, count, isOn }) => [name, count, isOn])).toEqual([
      ["Berlin", 1, false],
      ["Munich", 3, false],
      ["Vienna", 0, true],
    ]);
  });

  it("offers no city filter while no application of the view has a city", () => {
    expect(
      buildControlsFor(defaultListQuery, buildView({ cityCounts: [] })).filters.cities,
    ).toBeNull();
  });

  it("offers the countries of the view as it offers cities", () => {
    const query = { ...defaultListQuery, countries: ["germany", "Spain"] };

    const countries = buildControlsFor(query).filters.countries ?? [];

    expect(countries.map(({ name, count, isOn }) => [name, count, isOn])).toEqual([
      ["Austria", 2, false],
      ["Germany", 3, true],
      ["Spain", 0, true],
    ]);
    const [austria, germany] = countries;
    expect(parseStateAt(austria!.href).query.countries).toEqual(["germany", "Spain", "Austria"]);
    expect(parseStateAt(germany!.href).query.countries).toEqual(["Spain"]);
  });

  it("offers no country filter while no application of the view has a country", () => {
    expect(
      buildControlsFor(defaultListQuery, buildView({ countryCounts: [] })).filters.countries,
    ).toBeNull();
  });

  it("gives the date filter the list without its dates, keeping everything else", () => {
    const query = {
      ...defaultListQuery,
      cities: ["Munich"],
      statuses: ["applied"] as const,
      appliedFrom: "2026-09-01",
      sort: ApplicationSort.Company,
    };

    const { appliedDate } = buildControlsFor(query).filters;

    expect(appliedDate).toMatchObject({
      from: "2026-09-01",
      to: null,
      fromParam: applicationsSearchParam.appliedFrom,
      toParam: applicationsSearchParam.appliedTo,
      shownParam: applicationsSearchParam.shown,
      today: TODAY,
    });
    expect(parseStateAt(appliedDate.baseHref)).toEqual({
      view: VIEW,
      query: { ...query, appliedFrom: null },
      shown: APPLICATIONS_PAGE_SIZE,
    });
  });

  it("clears search and filters but keeps the order", () => {
    const query = {
      search: "acme",
      cities: ["Munich"],
      countries: ["Germany"],
      appliedFrom: "2026-09-01",
      appliedTo: "2026-09-30",
      statuses: ["applied"] as const,
      isWaitingLongOnly: true,
      sort: ApplicationSort.Company,
      direction: SortDirection.Ascending,
    };

    const { clearHref } = buildControlsFor(query).filters;

    expect(parseStateAt(clearHref!).query).toEqual({
      ...defaultListQuery,
      sort: ApplicationSort.Company,
      direction: SortDirection.Ascending,
    });
    expect(buildControlsFor(defaultListQuery).filters.clearHref).toBeNull();
  });

  it("starts every filter's list over at its first page", () => {
    const controls = buildControlsFor(defaultListQuery);

    for (const { href } of controls.filters.statuses) {
      expect(parseStateAt(href).shown).toBe(APPLICATIONS_PAGE_SIZE);
    }
  });

  it("sends the rest of the list's state along with a search, but not the old search", () => {
    const query = {
      ...defaultListQuery,
      search: "old",
      statuses: ["applied"] as const,
      sort: ApplicationSort.City,
    };

    const { search } = buildControlsFor(query);

    expect(search).toMatchObject({
      action: routes.applications,
      name: applicationsSearchParam.search,
      value: "old",
    });
    expect(Object.fromEntries(search.hiddenFields)).toEqual({
      [applicationsSearchParam.status]: "applied",
      [applicationsSearchParam.sort]: ApplicationSort.City,
      [applicationsSearchParam.direction]: SortDirection.Descending,
    });
  });

  it("counts the view and what the filters let through", () => {
    const controls = buildControlsFor(
      { ...defaultListQuery, search: "x" },
      buildView({ matching: 2 }),
    );

    expect(controls).toMatchObject({ total: 5, matching: 2, isFiltered: true });
  });
});

describe("buildApplicationSortLinks", () => {
  it("marks the ordered column and reverses it on a click", () => {
    const links = buildApplicationSortLinks({ view: VIEW, query: defaultListQuery });

    expect(links[ApplicationSort.AppliedAt].direction).toBe(SortDirection.Descending);
    expect(parseStateAt(links[ApplicationSort.AppliedAt].href).query).toMatchObject({
      sort: ApplicationSort.AppliedAt,
      direction: SortDirection.Ascending,
    });
  });

  it.each([
    [ApplicationSort.Company, SortDirection.Ascending],
    [ApplicationSort.City, SortDirection.Ascending],
    [ApplicationSort.Status, SortDirection.Ascending],
    [ApplicationSort.Waiting, SortDirection.Descending],
  ])("orders by %s, %s first, from another column", (sort, direction) => {
    const link = buildApplicationSortLinks({ view: VIEW, query: defaultListQuery })[sort];

    expect(link.direction).toBeNull();
    expect(parseStateAt(link.href).query).toMatchObject({ sort, direction });
  });

  it("keeps search and filters when the order changes", () => {
    const query = { ...defaultListQuery, search: "acme", statuses: ["offer"] as const };

    const link = buildApplicationSortLinks({ view: VIEW, query })[ApplicationSort.Company];

    expect(parseStateAt(link.href).query).toMatchObject({ search: "acme", statuses: ["offer"] });
  });
});

describe("buildApplicationSortOptions", () => {
  const reverse = (direction: SortDirection) =>
    direction === SortDirection.Ascending ? SortDirection.Descending : SortDirection.Ascending;

  it("offers the narrow orders in their order, the list's own selected", () => {
    const options = buildApplicationSortOptions({ view: VIEW, query: defaultListQuery });

    expect(options.map(({ sort, direction }) => [sort, direction])).toEqual([
      [ApplicationSort.AppliedAt, SortDirection.Descending],
      [ApplicationSort.AppliedAt, SortDirection.Ascending],
      [ApplicationSort.Company, SortDirection.Ascending],
      [ApplicationSort.Company, SortDirection.Descending],
      [ApplicationSort.Status, SortDirection.Ascending],
      [ApplicationSort.Waiting, SortDirection.Descending],
      [ApplicationSort.Waiting, SortDirection.Ascending],
    ]);
    expect(options.filter(({ isSelected }) => isSelected)).toEqual([
      expect.objectContaining({
        sort: defaultListQuery.sort,
        direction: defaultListQuery.direction,
      }),
    ]);
  });

  // One contract, two controls: from the same list, an option and the column
  // header that leads to the same order lead to the same URL.
  it.each(
    buildApplicationSortOptions({ view: VIEW, query: defaultListQuery }).map(
      ({ sort, direction }) => [sort, direction],
    ),
  )("leads to %s, %s exactly where the column header does", (sort, direction) => {
    const query: ApplicationListQuery = {
      ...defaultListQuery,
      search: "acme",
      statuses: ["applied"],
      cities: ["Munich"],
      isWaitingLongOnly: true,
      // The header reverses the order it is in, so start from the opposite one.
      sort,
      direction: reverse(direction),
    };

    const header = buildApplicationSortLinks({ view: VIEW, query })[sort];
    const option = buildApplicationSortOptions({ view: VIEW, query }).find(
      (candidate) => candidate.sort === sort && candidate.direction === direction,
    );

    expect(option?.href).toBe(header.href);
    expect(parseStateAt(header.href).query).toEqual({ ...query, direction });
  });

  it("adds an order it does not offer, selected, when the list is in it", () => {
    const query = {
      ...defaultListQuery,
      sort: ApplicationSort.City,
      direction: SortDirection.Ascending,
    };

    const options = buildApplicationSortOptions({ view: VIEW, query });

    expect(options).toHaveLength(8);
    expect(options.at(-1)).toMatchObject({
      sort: ApplicationSort.City,
      direction: SortDirection.Ascending,
      isSelected: true,
    });
  });
});

describe("buildSelectionScope", () => {
  const query: ApplicationListQuery = {
    ...defaultListQuery,
    search: "acme",
    statuses: ["applied"],
    cities: ["Berlin"],
  };
  const scope = buildSelectionScope({ view: VIEW, query });

  it("stays the same when only the order changes", () => {
    expect(
      buildSelectionScope({
        view: VIEW,
        query: { ...query, sort: ApplicationSort.Company, direction: SortDirection.Ascending },
      }),
    ).toBe(scope);
  });

  it.each<[string, Partial<ApplicationListQuery>]>([
    ["the search", { search: "acm" }],
    ["a status", { statuses: ["applied", "interview"] }],
    ["a city", { cities: [] }],
    ["a country", { countries: ["Germany"] }],
    ["the first day applied", { appliedFrom: "2026-09-01" }],
    ["the last day applied", { appliedTo: "2026-09-30" }],
    ["waiting long", { isWaitingLongOnly: true }],
  ])("changes with %s", (_, changed) => {
    expect(buildSelectionScope({ view: VIEW, query: { ...query, ...changed } })).not.toBe(scope);
  });

  it("changes with the view", () => {
    expect(buildSelectionScope({ view: ApplicationsView.Archived, query })).not.toBe(scope);
  });
});
