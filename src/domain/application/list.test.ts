import { describe, expect, it } from "vitest";
import { buildCityIndex } from "@/domain/city/search";
import { buildApplication } from "@/test/application.fixture";
import {
  ApplicationSort,
  buildApplicationFilter,
  buildApplicationListView,
  defaultListQuery,
  getFirstDirection,
  isFiltered,
  LONG_WAIT_DAYS,
  matchesCompany,
  matchesCompanyOrPosition,
  matchesSearch,
  SortDirection,
  sortApplications,
  waitsLong,
} from "./list";
import { type Application, applicationStatuses } from "./model";
import { waitingStatuses } from "./rules";

const now = new Date("2026-10-06T12:00:00.000Z");
const getDaysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

const cities = buildCityIndex([
  {
    id: 1,
    name: "Munich",
    countryCode: "DE",
    country: "Germany",
    region: "Bavaria",
    district: null,
    population: 1_260_000,
    alternateNames: ["München", "Мюнхен"],
  },
]);

function listCompanies(applications: readonly Application[]) {
  return applications.map((application) => application.companyName);
}

describe("matchesSearch", () => {
  const application = buildApplication({
    companyName: "Globex",
    positionTitle: "Platform Engineer",
    city: "Berlin",
  });

  it.each(["globex", "PLATFORM", "engineer", "berl", "  Globex  "])(
    "finds %j in company, position or city, ignoring case and outer spaces",
    (search) => {
      expect(matchesSearch(application, search, cities)).toBe(true);
    },
  );

  it("finds nothing that is not there", () => {
    expect(matchesSearch(application, "Munich", cities)).toBe(false);
  });

  it("finds company and position without their accents, and the other way round", () => {
    const accented = buildApplication({
      companyName: "Lindgrün Health",
      positionTitle: "Geschäftsführer",
      city: null,
    });

    expect(matchesSearch(accented, "lindgrun", cities)).toBe(true);
    expect(matchesSearch(accented, "geschaftsfuhrer", cities)).toBe(true);
    expect(matchesSearch(application, "glöbex", cities)).toBe(true);
  });

  it("finds the city as stored, ignoring accents", () => {
    expect(matchesSearch(buildApplication({ city: "Zürich" }), "zurich", cities)).toBe(true);
  });

  it("finds a city by another name the reference list knows it by, in a country it knows", () => {
    const inMunich = buildApplication({ city: "Munich", country: "Germany" });

    expect(matchesSearch(inMunich, "münchen", cities)).toBe(true);
    expect(matchesSearch(inMunich, "мюнхен", cities)).toBe(true);
    expect(
      matchesSearch(buildApplication({ city: "Munich", country: null }), "мюнхен", cities),
    ).toBe(false);
  });

  it("lets everything through a blank search", () => {
    expect(matchesSearch(buildApplication({ city: null }), "   ", cities)).toBe(true);
  });
});

describe("waitsLong", () => {
  it(`counts from ${LONG_WAIT_DAYS} days without a response`, () => {
    expect(waitsLong(buildApplication({ appliedAt: getDaysAgo(LONG_WAIT_DAYS) }), now)).toBe(true);
    expect(waitsLong(buildApplication({ appliedAt: getDaysAgo(LONG_WAIT_DAYS - 1) }), now)).toBe(
      false,
    );
  });

  it.each(applicationStatuses)(
    `counts %s at ${LONG_WAIT_DAYS} days only while it waits`,
    (status) => {
      const isWaiting = waitingStatuses.includes(status);
      const atLimit = buildApplication({ status, appliedAt: getDaysAgo(LONG_WAIT_DAYS) });
      const contactedAtLimit = buildApplication({
        status,
        lastContactAt: getDaysAgo(LONG_WAIT_DAYS),
      });
      const belowLimit = buildApplication({ status, appliedAt: getDaysAgo(LONG_WAIT_DAYS - 1) });

      expect(waitsLong(atLimit, now)).toBe(isWaiting);
      expect(waitsLong(contactedAtLimit, now)).toBe(isWaiting);
      expect(waitsLong(belowLimit, now)).toBe(false);
    },
  );
});

describe("waitsLong of an archived application", () => {
  it("is false however long ago the contact was", () => {
    expect(
      waitsLong(buildApplication({ appliedAt: getDaysAgo(90), archivedAt: getDaysAgo(1) }), now),
    ).toBe(false);
  });
});

const context = { now, cities, timeZone: "UTC" };

describe("buildApplicationFilter", () => {
  it("lets any of the chosen statuses through, and only those", () => {
    const query = { ...defaultListQuery, statuses: ["applied", "offer"] as const };
    const passes = buildApplicationFilter(query, context);

    expect(passes(buildApplication({ status: "offer" }))).toBe(true);
    expect(passes(buildApplication({ status: "applied" }))).toBe(true);
    expect(passes(buildApplication({ status: "interview" }))).toBe(false);
  });

  it("asks every filter at once", () => {
    const query = {
      ...defaultListQuery,
      search: "acme",
      statuses: ["applied"] as const,
      isWaitingLongOnly: true,
    };
    const passes = buildApplicationFilter(query, context);

    expect(passes(buildApplication({ appliedAt: getDaysAgo(50) }))).toBe(true);
    expect(passes(buildApplication({ appliedAt: getDaysAgo(5) }))).toBe(false);
    expect(passes(buildApplication({ companyName: "Globex", appliedAt: getDaysAgo(50) }))).toBe(
      false,
    );
  });

  it("lets through any of the chosen cities, ignoring case and accents, and only those", () => {
    const query = { ...defaultListQuery, cities: ["munchen", "Berlin"] };
    const passes = buildApplicationFilter(query, context);

    expect(passes(buildApplication({ city: "München" }))).toBe(true);
    expect(passes(buildApplication({ city: "berlin" }))).toBe(true);
    expect(passes(buildApplication({ city: "Munich" }))).toBe(false);
    expect(passes(buildApplication({ city: null }))).toBe(false);
  });

  it("lets through any of the chosen countries, ignoring case and accents, and only those", () => {
    const query = { ...defaultListQuery, countries: ["osterreich", "Germany"] };
    const passes = buildApplicationFilter(query, context);

    expect(passes(buildApplication({ country: "Österreich" }))).toBe(true);
    expect(passes(buildApplication({ country: "germany" }))).toBe(true);
    expect(passes(buildApplication({ country: "Austria" }))).toBe(false);
    expect(passes(buildApplication({ country: null }))).toBe(false);
  });

  it("lets through what was applied between both days, each included", () => {
    const query = { ...defaultListQuery, appliedFrom: "2026-09-01", appliedTo: "2026-09-30" };
    const passes = buildApplicationFilter(query, context);

    expect(passes(buildApplication({ appliedAt: new Date("2026-09-01T00:00:00Z") }))).toBe(true);
    expect(passes(buildApplication({ appliedAt: new Date("2026-09-30T23:59:59Z") }))).toBe(true);
    expect(passes(buildApplication({ appliedAt: new Date("2026-08-31T23:59:59Z") }))).toBe(false);
    expect(passes(buildApplication({ appliedAt: new Date("2026-10-01T00:00:00Z") }))).toBe(false);
  });

  it("leaves an empty end open", () => {
    const appliedAt = new Date("2026-09-15T12:00:00Z");

    expect(
      buildApplicationFilter(
        { ...defaultListQuery, appliedFrom: "2026-09-15" },
        context,
      )(buildApplication({ appliedAt })),
    ).toBe(true);
    expect(
      buildApplicationFilter(
        { ...defaultListQuery, appliedTo: "2026-09-15" },
        context,
      )(buildApplication({ appliedAt })),
    ).toBe(true);
    expect(
      buildApplicationFilter(
        { ...defaultListQuery, appliedFrom: "2026-09-16" },
        context,
      )(buildApplication({ appliedAt })),
    ).toBe(false);
  });

  it("reads the day applied in the viewer's zone", () => {
    // 22:30 UTC on 31 August is already 1 September in Berlin.
    const appliedAt = new Date("2026-08-31T22:30:00Z");
    const query = { ...defaultListQuery, appliedFrom: "2026-09-01" };

    expect(buildApplicationFilter(query, context)(buildApplication({ appliedAt }))).toBe(false);
    expect(
      buildApplicationFilter(query, { ...context, timeZone: "Europe/Berlin" })(
        buildApplication({ appliedAt }),
      ),
    ).toBe(true);
  });

  it("keeps out what has no date applied once either end is set", () => {
    const undated = buildApplication({ status: "draft", appliedAt: null });

    expect(buildApplicationFilter(defaultListQuery, context)(undated)).toBe(true);
    expect(
      buildApplicationFilter({ ...defaultListQuery, appliedFrom: "2000-01-01" }, context)(undated),
    ).toBe(false);
    expect(
      buildApplicationFilter({ ...defaultListQuery, appliedTo: "2100-01-01" }, context)(undated),
    ).toBe(false);
  });
});

describe("isFiltered", () => {
  it("is false for the default query and for a different order alone", () => {
    expect(isFiltered(defaultListQuery)).toBe(false);
    expect(
      isFiltered({
        ...defaultListQuery,
        sort: ApplicationSort.Company,
        direction: SortDirection.Ascending,
      }),
    ).toBe(false);
    expect(isFiltered({ ...defaultListQuery, search: "  " })).toBe(false);
  });

  it.each([
    { search: "acme" },
    { cities: ["Munich"] },
    { countries: ["Germany"] },
    { appliedFrom: "2026-09-01" },
    { appliedTo: "2026-09-30" },
    { statuses: ["draft"] as const },
    { isWaitingLongOnly: true },
  ])("is true for %j", (narrowing) => {
    expect(isFiltered({ ...defaultListQuery, ...narrowing })).toBe(true);
  });
});

describe("getFirstDirection", () => {
  it.each([
    [ApplicationSort.AppliedAt, SortDirection.Descending],
    [ApplicationSort.Waiting, SortDirection.Descending],
    [ApplicationSort.Company, SortDirection.Ascending],
    [ApplicationSort.City, SortDirection.Ascending],
    [ApplicationSort.Status, SortDirection.Ascending],
  ])("sorts %s %s first", (sort, direction) => {
    expect(getFirstDirection(sort)).toBe(direction);
  });
});

describe("sortApplications", () => {
  const sortBy = (applications: Application[], sort: ApplicationSort, direction: SortDirection) =>
    listCompanies(sortApplications(applications, sort, direction, now));

  it("orders by applied day, the undated last either way", () => {
    const applications = [
      buildApplication({ companyName: "Undated", appliedAt: null }),
      buildApplication({ companyName: "Old", appliedAt: getDaysAgo(30) }),
      buildApplication({ companyName: "New", appliedAt: getDaysAgo(2) }),
    ];

    expect(sortBy(applications, ApplicationSort.AppliedAt, SortDirection.Descending)).toEqual([
      "New",
      "Old",
      "Undated",
    ]);
    expect(sortBy(applications, ApplicationSort.AppliedAt, SortDirection.Ascending)).toEqual([
      "Old",
      "New",
      "Undated",
    ]);
  });

  it("orders companies alphabetically, ignoring case", () => {
    const applications = ["initech", "Acme", "globex"].map((companyName) =>
      buildApplication({ companyName }),
    );

    expect(sortBy(applications, ApplicationSort.Company, SortDirection.Ascending)).toEqual([
      "Acme",
      "globex",
      "initech",
    ]);
    expect(sortBy(applications, ApplicationSort.Company, SortDirection.Descending)).toEqual([
      "initech",
      "globex",
      "Acme",
    ]);
  });

  it("orders by city, the ones without a city last either way", () => {
    const applications = [
      buildApplication({ companyName: "Nowhere", city: null }),
      buildApplication({ companyName: "Munich", city: "Munich" }),
      buildApplication({ companyName: "Berlin", city: "Berlin" }),
    ];

    expect(sortBy(applications, ApplicationSort.City, SortDirection.Ascending)).toEqual([
      "Berlin",
      "Munich",
      "Nowhere",
    ]);
    expect(sortBy(applications, ApplicationSort.City, SortDirection.Descending)).toEqual([
      "Munich",
      "Berlin",
      "Nowhere",
    ]);
  });

  it("orders statuses along the process, not alphabetically", () => {
    const applications = (["withdrawn", "offer", "applied", "draft", "interview"] as const).map(
      (status) => buildApplication({ companyName: status, status }),
    );

    expect(sortBy(applications, ApplicationSort.Status, SortDirection.Ascending)).toEqual([
      "draft",
      "applied",
      "interview",
      "offer",
      "withdrawn",
    ]);
  });

  it("orders by days waited, those not waiting last either way", () => {
    const applications = [
      buildApplication({ companyName: "Closed", status: "rejected", appliedAt: getDaysAgo(90) }),
      buildApplication({ companyName: "Short", appliedAt: getDaysAgo(3) }),
      buildApplication({ companyName: "Long", appliedAt: getDaysAgo(60) }),
    ];

    expect(sortBy(applications, ApplicationSort.Waiting, SortDirection.Descending)).toEqual([
      "Long",
      "Short",
      "Closed",
    ]);
    expect(sortBy(applications, ApplicationSort.Waiting, SortDirection.Ascending)).toEqual([
      "Short",
      "Long",
      "Closed",
    ]);
  });

  it("orders archived applications by days since contact, closed ones included", () => {
    const archivedAt = now;
    const applications = [
      buildApplication({ companyName: "Recent", archivedAt, appliedAt: getDaysAgo(3) }),
      buildApplication({
        companyName: "Closed",
        status: "rejected",
        archivedAt,
        appliedAt: getDaysAgo(90),
      }),
      buildApplication({ companyName: "Unsent", status: "draft", archivedAt, appliedAt: null }),
    ];

    expect(sortBy(applications, ApplicationSort.Waiting, SortDirection.Descending)).toEqual([
      "Closed",
      "Recent",
      "Unsent",
    ]);
  });

  it("keeps the incoming order between equals, and leaves the input alone", () => {
    const applications = ["First", "Second", "Third"].map((companyName) =>
      buildApplication({ companyName, status: "applied" }),
    );

    expect(sortBy(applications, ApplicationSort.Status, SortDirection.Descending)).toEqual([
      "First",
      "Second",
      "Third",
    ]);
    expect(listCompanies(applications)).toEqual(["First", "Second", "Third"]);
  });
});

describe("buildApplicationListView", () => {
  const applications = [
    buildApplication({ companyName: "Acme", status: "applied", appliedAt: getDaysAgo(50) }),
    buildApplication({ companyName: "Globex", status: "applied", appliedAt: getDaysAgo(10) }),
    buildApplication({ companyName: "Hooli", status: "interview", appliedAt: getDaysAgo(20) }),
    buildApplication({ companyName: "Initech", status: "rejected", appliedAt: getDaysAgo(70) }),
  ];

  it("shows the first matching applications in the query's order, and counts the rest", () => {
    const view = buildApplicationListView(
      applications,
      { ...defaultListQuery, statuses: ["applied", "interview"] },
      2,
      context,
    );

    expect(listCompanies(view.shown)).toEqual(["Globex", "Hooli"]);
    expect(view.matching).toBe(3);
    expect(view.total).toBe(4);
  });

  it("names every matching application with its status, those not shown included, in the query's order", () => {
    const withIds = applications.map((application, index) => ({
      ...application,
      id: `00000000-0000-4000-8000-00000000000${index}`,
    }));

    const view = buildApplicationListView(
      withIds,
      { ...defaultListQuery, statuses: ["applied", "interview"] },
      1,
      context,
    );

    // Globex, Hooli, Acme: applied most recently first.
    expect(view.allMatching).toEqual([
      { id: "00000000-0000-4000-8000-000000000001", status: "applied" },
      { id: "00000000-0000-4000-8000-000000000002", status: "interview" },
      { id: "00000000-0000-4000-8000-000000000000", status: "applied" },
    ]);
  });

  it("counts every status the view holds, in process order, whatever the filters", () => {
    const view = buildApplicationListView(
      applications,
      { ...defaultListQuery, search: "acme" },
      50,
      context,
    );

    expect(view.statusCounts).toEqual([
      { status: "applied", count: 2 },
      { status: "interview", count: 1 },
      { status: "rejected", count: 1 },
    ]);
    expect(view.waitingLongCount).toBe(1);
  });

  it("counts every city of the view alphabetically, spellings differing in case or accents as one", () => {
    const view = buildApplicationListView(
      [
        buildApplication({ city: "München" }),
        buildApplication({ city: "Munchen" }),
        buildApplication({ city: "Munich", country: "Germany" }),
        buildApplication({ city: "Berlin" }),
        buildApplication({ city: "berlin" }),
        buildApplication({ city: null }),
      ],
      { ...defaultListQuery, cities: ["Berlin"] },
      50,
      context,
    );

    expect(view.cityCounts).toEqual([
      { name: "Berlin", count: 2 },
      { name: "München", count: 2 },
      { name: "Munich", count: 1 },
    ]);
    expect(view.matching).toBe(2);
  });

  it("counts every country of the view as it counts cities", () => {
    const view = buildApplicationListView(
      [
        buildApplication({ country: "Österreich" }),
        buildApplication({ country: "Osterreich" }),
        buildApplication({ country: "Austria" }),
        buildApplication({ country: "Germany" }),
        buildApplication({ country: "germany" }),
        buildApplication({ country: null }),
      ],
      { ...defaultListQuery, countries: ["Germany"] },
      50,
      context,
    );

    expect(view.countryCounts).toEqual([
      { name: "Austria", count: 1 },
      { name: "Germany", count: 2 },
      { name: "Österreich", count: 2 },
    ]);
    expect(view.matching).toBe(2);
  });
});

describe("matchesCompanyOrPosition", () => {
  const application = { companyName: "Kestrel Robotics", positionTitle: "Frontend Engineer" };

  it("ignores accents", () => {
    const accented = { companyName: "Lindgrün Health", positionTitle: "Geschäftsführer" };

    expect(matchesCompanyOrPosition(accented, "lindgrun")).toBe(true);
    expect(matchesCompanyOrPosition(accented, "geschaftsfuhrer")).toBe(true);
  });

  it("finds the text in company or position, ignoring case", () => {
    expect(matchesCompanyOrPosition(application, "KESTREL")).toBe(true);
    expect(matchesCompanyOrPosition(application, "frontend")).toBe(true);
    expect(matchesCompanyOrPosition(application, "backend")).toBe(false);
  });

  it("matches everything for blank text", () => {
    expect(matchesCompanyOrPosition(application, " ")).toBe(true);
  });
});

describe("matchesCompany", () => {
  const application = { companyName: "Zürich Re-Insurance" };

  it("finds the text in the company name, ignoring case, accents and punctuation", () => {
    expect(matchesCompany(application, "zurich re")).toBe(true);
    expect(matchesCompany(application, "REINSURANCE")).toBe(false);
    expect(matchesCompany(application, "insurance")).toBe(true);
    expect(matchesCompany(application, "Initech")).toBe(false);
  });

  it("matches everything for blank text", () => {
    expect(matchesCompany(application, " ")).toBe(true);
  });
});
