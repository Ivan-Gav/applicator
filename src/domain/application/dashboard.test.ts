import { describe, expect, it } from "vitest";
import { SortDirection } from "@/lib/sort-direction";
import { buildApplication } from "@/test/application.fixture";
import {
  getBucketStart,
  buildBreakdown,
  ChartSeries,
  ChartStep,
  capRows,
  buildChartBuckets,
  type DashboardApplication,
  type DashboardQuery,
  DashboardRange,
  buildDashboard,
  toDashboardApplication,
  calculateDashboardPeriod,
  countDaysToFirstResponse,
  defaultDashboardQuery,
  ChartStepRefusal,
  chooseStep,
  findStepRefusal,
  findFirstResponse,
  summarizeFirstResponses,
  MIN_SENT_FOR_SHARES,
  type Period,
  buildOverTime,
  listSeriesEvents,
  calculateShare,
  isStepOffered,
  buildSummary,
  calculateResponseRate,
  findWaitingNow,
} from "./dashboard";
import { type ApplicationStatus, applicationStatuses, type StatusEvent } from "./model";
import { countDaysWithoutResponse } from "./rules";

const UTC = "UTC";
// A Tuesday.
const now = new Date("2026-11-10T12:00:00.000Z");

const toInstant = (iso: string) => new Date(`${iso}T09:00:00.000Z`);
const event = (status: ApplicationStatus, iso: string): StatusEvent => ({
  status,
  occurredAt: toInstant(iso),
});

let nextId = 0;

/** Sent on `applied`, with a history that starts there. */
function buildSentApplication(
  applied: string,
  overrides: Partial<DashboardApplication> = {},
): DashboardApplication {
  nextId += 1;
  return {
    id: `a${nextId}`,
    companyName: `Company ${nextId}`,
    positionTitle: "Engineer",
    status: "applied",
    appliedAt: toInstant(applied),
    lastContactAt: null,
    archivedAt: null,
    source: null,
    city: null,
    country: null,
    history: [event("applied", applied)],
    ...overrides,
  };
}

function buildDraft(overrides: Partial<DashboardApplication> = {}): DashboardApplication {
  return buildSentApplication("2026-01-01", {
    status: "draft",
    appliedAt: null,
    history: [event("draft", "2026-01-01")],
    ...overrides,
  });
}

function buildQuery(overrides: Partial<DashboardQuery> = {}): DashboardQuery {
  return { ...defaultDashboardQuery, ...overrides };
}

describe("toDashboardApplication", () => {
  it("keeps only what the dashboard reads", () => {
    const application = buildApplication({ notes: "private", city: "Berlin" });
    const history = [event("applied", "2026-03-01")];

    const read = toDashboardApplication({ application, history });

    expect(read).toEqual({
      id: application.id,
      companyName: "Acme",
      positionTitle: "Engineer",
      status: "applied",
      appliedAt: application.appliedAt,
      lastContactAt: null,
      archivedAt: null,
      source: null,
      city: "Berlin",
      country: null,
      history,
    });
    expect(read).not.toHaveProperty("notes");
  });
});

describe("findFirstResponse", () => {
  it("is the first move by the employer, past applied", () => {
    const history = [
      event("draft", "2026-09-01"),
      event("applied", "2026-09-02"),
      event("screening", "2026-09-05"),
      event("rejected", "2026-09-09"),
    ];

    expect(findFirstResponse(history)).toEqual(event("screening", "2026-09-05"));
  });

  it.each(["screening", "assignment", "interview", "offer", "rejected"] as const)(
    "counts a move to %s as an answer",
    (status) => {
      expect(
        findFirstResponse([event("applied", "2026-09-01"), event(status, "2026-09-03")]),
      ).toEqual(event(status, "2026-09-03"));
    },
  );

  it("does not take withdrawing for an answer", () => {
    expect(
      findFirstResponse([event("applied", "2026-09-01"), event("withdrawn", "2026-09-03")]),
    ).toBeNull();
  });

  it("finds an answer that comes after a withdrawal", () => {
    expect(
      findFirstResponse([
        event("applied", "2026-09-01"),
        event("withdrawn", "2026-09-03"),
        event("offer", "2026-09-20"),
      ]),
    ).toEqual(event("offer", "2026-09-20"));
  });

  it("is null without an answer", () => {
    expect(findFirstResponse([event("applied", "2026-09-01")])).toBeNull();
  });
});

describe("countDaysToFirstResponse", () => {
  it("counts whole days from sending to the answer", () => {
    const application = buildSentApplication("2026-09-01", {
      history: [event("applied", "2026-09-01"), event("interview", "2026-09-08")],
    });

    expect(countDaysToFirstResponse(application)).toBe(7);
  });

  it("rounds a part of a day down", () => {
    expect(
      countDaysToFirstResponse({
        appliedAt: new Date("2026-09-01T09:00:00Z"),
        history: [{ status: "rejected", occurredAt: new Date("2026-09-03T08:59:00Z") }],
      }),
    ).toBe(1);
  });

  it("is never negative, though the answer was dated before the application", () => {
    expect(
      countDaysToFirstResponse(
        buildSentApplication("2026-09-10", { history: [event("screening", "2026-09-08")] }),
      ),
    ).toBe(0);
  });

  it("is null for an application with no response", () => {
    expect(countDaysToFirstResponse(buildSentApplication("2026-09-01"))).toBeNull();
  });

  it("is null for an application never sent", () => {
    expect(
      countDaysToFirstResponse(
        buildDraft({ history: [event("draft", "2026-09-01"), event("rejected", "2026-09-02")] }),
      ),
    ).toBeNull();
  });
});

describe("summarizeFirstResponses", () => {
  const buildAnsweredAfter = (days: number) =>
    buildSentApplication("2026-09-01", {
      history: [
        event("applied", "2026-09-01"),
        {
          status: "screening",
          occurredAt: new Date(toInstant("2026-09-01").getTime() + days * 864e5),
        },
      ],
    });

  it("is the middle value of an odd count", () => {
    expect(
      summarizeFirstResponses([
        buildAnsweredAfter(9),
        buildAnsweredAfter(2),
        buildAnsweredAfter(4),
      ]),
    ).toEqual({
      median: 4,
      answers: 3,
    });
  });

  it("is the rounded mean of the middle two of an even count", () => {
    expect(
      summarizeFirstResponses([
        buildAnsweredAfter(2),
        buildAnsweredAfter(3),
        buildAnsweredAfter(8),
        buildAnsweredAfter(30),
      ]).median,
    ).toBe(6);
    // 3 and 4: the mean 3.5 rounds up.
    expect(summarizeFirstResponses([buildAnsweredAfter(3), buildAnsweredAfter(4)]).median).toBe(4);
  });

  it("leaves applications without an answer out of the count", () => {
    expect(
      summarizeFirstResponses([buildAnsweredAfter(5), buildSentApplication("2026-09-02")]),
    ).toEqual({
      median: 5,
      answers: 1,
    });
  });

  it("has no median when nothing was answered", () => {
    expect(summarizeFirstResponses([buildSentApplication("2026-09-02")])).toEqual({
      median: null,
      answers: 0,
    });
    expect(summarizeFirstResponses([])).toEqual({ median: null, answers: 0 });
  });
});

describe("calculateResponseRate", () => {
  const buildAnswered = (status: ApplicationStatus) =>
    buildSentApplication("2026-09-01", {
      status,
      history: [event("applied", "2026-09-01"), event(status, "2026-09-05")],
    });

  it.each(["screening", "assignment", "interview", "offer", "rejected"] as const)(
    "counts a move to %s as an answer",
    (status) => {
      expect(calculateResponseRate([buildAnswered(status)])).toEqual({
        answered: 1,
        sent: 1,
        share: null,
      });
    },
  );

  it("counts neither silence nor withdrawing", () => {
    expect(
      calculateResponseRate([buildSentApplication("2026-09-01"), buildAnswered("withdrawn")]),
    ).toEqual({ answered: 0, sent: 2, share: null });
  });

  it("counts an application once, however many answers it had, and still after withdrawing", () => {
    const answeredTwice = buildSentApplication("2026-09-01", {
      status: "withdrawn",
      history: [
        event("applied", "2026-09-01"),
        event("screening", "2026-09-03"),
        event("interview", "2026-09-05"),
        event("withdrawn", "2026-09-09"),
      ],
    });

    expect(calculateResponseRate([answeredTwice]).answered).toBe(1);
  });

  it(`gives a percentage from ${MIN_SENT_FOR_SHARES} sent, and the counts alone below`, () => {
    const buildSent = (count: number) => [
      ...Array.from({ length: 5 }, () => buildAnswered("interview")),
      ...Array.from({ length: count - 5 }, () => buildSentApplication("2026-09-01")),
    ];

    expect(calculateResponseRate(buildSent(MIN_SENT_FOR_SHARES))).toEqual({
      answered: 5,
      sent: 20,
      share: 25,
    });
    expect(calculateResponseRate(buildSent(MIN_SENT_FOR_SHARES - 1))).toEqual({
      answered: 5,
      sent: 19,
      share: null,
    });
    expect(calculateResponseRate([])).toEqual({ answered: 0, sent: 0, share: null });
  });
});

describe("waiting days", () => {
  it("are the list's own count: days since the last contact", () => {
    const application = buildSentApplication("2026-09-01", {
      status: "screening",
      lastContactAt: toInstant("2026-10-01"),
    });

    const waiting = findWaitingNow([application], now, SortDirection.Ascending);

    expect(waiting.open).toEqual([application]);
    expect(countDaysWithoutResponse(application, now)).toBe(40);
    expect(waiting.waitingLong).toBe(1);
  });
});

describe("findWaitingNow", () => {
  it("lists active applications in a waiting status, oldest sent first", () => {
    const newer = buildSentApplication("2026-11-01", { status: "interview" });
    const older = buildSentApplication("2026-10-01", { status: "assignment" });
    const screening = buildSentApplication("2026-10-15", { status: "screening" });
    const closed = [
      buildSentApplication("2026-09-01", { status: "rejected" }),
      buildSentApplication("2026-09-01", { status: "withdrawn" }),
      buildSentApplication("2026-09-01", { status: "offer" }),
      buildDraft(),
    ];
    const archived = buildSentApplication("2026-09-01", { archivedAt: toInstant("2026-10-01") });

    const { open } = findWaitingNow(
      [newer, older, screening, archived, ...closed],
      now,
      SortDirection.Ascending,
    );

    expect(open).toEqual([older, screening, newer]);
  });

  it("reverses the order, and puts one never sent last either way", () => {
    const unsent = buildSentApplication("2026-09-01", { status: "screening", appliedAt: null });
    const older = buildSentApplication("2026-09-01");
    const newer = buildSentApplication("2026-10-01");

    expect(findWaitingNow([unsent, older, newer], now, SortDirection.Descending).open).toEqual([
      newer,
      older,
      unsent,
    ]);
    expect(findWaitingNow([unsent, newer, older], now, SortDirection.Ascending).open).toEqual([
      older,
      newer,
      unsent,
    ]);
  });

  it("counts those waiting forty days or more", () => {
    const applications = [
      buildSentApplication("2026-10-01"),
      buildSentApplication("2026-10-02"),
      buildSentApplication("2026-09-01", { lastContactAt: toInstant("2026-11-01") }),
    ];

    expect(findWaitingNow(applications, now, SortDirection.Ascending).waitingLong).toBe(1);
  });

  it("ignores the period: nothing in it is asked", () => {
    expect(
      findWaitingNow([buildSentApplication("2020-01-01")], now, SortDirection.Ascending).open,
    ).toHaveLength(1);
  });
});

describe("listSeriesEvents", () => {
  it("dates Sent by the day applied", () => {
    expect(listSeriesEvents(buildSentApplication("2026-09-01"), ChartSeries.Sent)).toEqual([
      toInstant("2026-09-01"),
    ]);
  });

  it("dates every other series by each move to its status", () => {
    const application = buildSentApplication("2026-09-01", {
      history: [
        event("applied", "2026-09-01"),
        event("screening", "2026-09-03"),
        event("assignment", "2026-09-05"),
        event("offer", "2026-09-20"),
        event("rejected", "2026-09-21"),
        event("withdrawn", "2026-09-22"),
      ],
    });

    expect(listSeriesEvents(application, ChartSeries.Screening)).toEqual([toInstant("2026-09-03")]);
    expect(listSeriesEvents(application, ChartSeries.Assignments)).toEqual([
      toInstant("2026-09-05"),
    ]);
    expect(listSeriesEvents(application, ChartSeries.Offers)).toEqual([toInstant("2026-09-20")]);
    expect(listSeriesEvents(application, ChartSeries.Rejections)).toEqual([
      toInstant("2026-09-21"),
    ]);
    expect(listSeriesEvents(application, ChartSeries.Withdrawn)).toEqual([toInstant("2026-09-22")]);
  });

  it("counts an application interviewed twice twice", () => {
    const application = buildSentApplication("2026-09-01", {
      history: [
        event("applied", "2026-09-01"),
        event("interview", "2026-09-10"),
        event("interview", "2026-09-17"),
      ],
    });

    expect(listSeriesEvents(application, ChartSeries.Interviews)).toEqual([
      toInstant("2026-09-10"),
      toInstant("2026-09-17"),
    ]);
  });

  it("counts every entry into a status, a corrected one included", () => {
    const application = buildSentApplication("2026-09-01", {
      history: [
        event("applied", "2026-09-01"),
        event("rejected", "2026-09-02"),
        event("applied", "2026-09-02"),
        event("rejected", "2026-09-30"),
      ],
    });

    expect(listSeriesEvents(application, ChartSeries.Rejections)).toHaveLength(2);
  });

  it("gives an application never sent no events", () => {
    const unsent = buildDraft({
      history: [event("draft", "2026-09-01"), event("withdrawn", "2026-09-02")],
    });

    expect(listSeriesEvents(unsent, ChartSeries.Withdrawn)).toEqual([]);
    expect(listSeriesEvents(unsent, ChartSeries.Sent)).toEqual([]);
  });
});

describe("getBucketStart", () => {
  it("starts a week on Monday", () => {
    // Sunday 8 November 2026, and Monday 9 November.
    expect(getBucketStart("2026-11-08", ChartStep.Week)).toBe("2026-11-02");
    expect(getBucketStart("2026-11-09", ChartStep.Week)).toBe("2026-11-09");
  });

  it("keeps a week spanning a month boundary whole, under the month it starts in", () => {
    // Monday 28 September to Sunday 4 October 2026.
    expect(getBucketStart("2026-10-01", ChartStep.Week)).toBe("2026-09-28");
    expect(getBucketStart("2026-10-04", ChartStep.Week)).toBe("2026-09-28");
  });

  it("starts a month on its first and leaves a day as it is", () => {
    expect(getBucketStart("2026-02-28", ChartStep.Month)).toBe("2026-02-01");
    expect(getBucketStart("2026-02-28", ChartStep.Day)).toBe("2026-02-28");
  });
});

describe("buildChartBuckets", () => {
  const period = { from: "2026-09-26", to: "2026-10-06" };

  it("covers every day of the period", () => {
    expect(buildChartBuckets({ from: "2026-02-27", to: "2026-03-02" }, ChartStep.Day)).toEqual([
      "2026-02-27",
      "2026-02-28",
      "2026-03-01",
      "2026-03-02",
    ]);
  });

  it("starts with the week the period starts in, which may begin before it", () => {
    expect(buildChartBuckets(period, ChartStep.Week)).toEqual([
      "2026-09-21",
      "2026-09-28",
      "2026-10-05",
    ]);
  });

  it("lists each month the period touches", () => {
    expect(buildChartBuckets(period, ChartStep.Month)).toEqual(["2026-09-01", "2026-10-01"]);
    expect(buildChartBuckets({ from: "2025-12-15", to: "2026-01-02" }, ChartStep.Month)).toEqual([
      "2025-12-01",
      "2026-01-01",
    ]);
  });
});

describe("stepFits and effectiveStep", () => {
  it("refuses a step only when the whole period fits in one of its buckets", () => {
    const withinOneMonth = { from: "2026-10-01", to: "2026-10-31" };

    expect(isStepOffered(withinOneMonth, ChartStep.Month)).toBe(false);
    expect(isStepOffered(withinOneMonth, ChartStep.Week)).toBe(true);
    // Two days of one month, but in two weeks.
    expect(isStepOffered({ from: "2026-11-08", to: "2026-11-09" }, ChartStep.Week)).toBe(true);
    expect(isStepOffered({ from: "2026-11-09", to: "2026-11-15" }, ChartStep.Week)).toBe(false);
  });

  it("allows a short step over a long period", () => {
    expect(isStepOffered({ from: "2020-01-01", to: "2026-11-10" }, ChartStep.Day)).toBe(true);
  });

  it("keeps the step asked for while it fits", () => {
    expect(chooseStep({ from: "2026-08-01", to: "2026-11-10" }, ChartStep.Month)).toBe(
      ChartStep.Month,
    );
  });

  it("falls back to week, then day, then month", () => {
    expect(chooseStep({ from: "2026-10-01", to: "2026-10-31" }, ChartStep.Month)).toBe(
      ChartStep.Week,
    );
    expect(chooseStep({ from: "2026-11-09", to: "2026-11-12" }, ChartStep.Month)).toBe(
      ChartStep.Day,
    );
  });

  it("shows days for a single day, where no step fits", () => {
    expect(chooseStep({ from: "2026-11-10", to: "2026-11-10" }, ChartStep.Week)).toBe(
      ChartStep.Day,
    );
  });
});

describe("findStepRefusal and chooseStep, with a point limit", () => {
  const maxPoints = 31;

  it("refuses a step from one point past the limit", () => {
    // 31 and 32 days.
    expect(
      findStepRefusal({ from: "2026-10-01", to: "2026-10-31" }, ChartStep.Day, maxPoints),
    ).toBeNull();
    expect(
      findStepRefusal({ from: "2026-10-01", to: "2026-11-01" }, ChartStep.Day, maxPoints),
    ).toBe(ChartStepRefusal.TooManyPoints);
  });

  it("disables day over three months, and moves a chart in days to weeks", () => {
    const threeMonths = { from: "2026-08-01", to: "2026-10-31" };

    expect(findStepRefusal(threeMonths, ChartStep.Day, maxPoints)).toBe(
      ChartStepRefusal.TooManyPoints,
    );
    expect(findStepRefusal(threeMonths, ChartStep.Week, maxPoints)).toBeNull();
    expect(chooseStep(threeMonths, ChartStep.Day, maxPoints)).toBe(ChartStep.Week);
  });

  it("moves weeks to months, not days, when weeks give too many points", () => {
    // About 52 weeks: day and week are both refused.
    const oneYear = { from: "2025-11-01", to: "2026-10-31" };

    expect(findStepRefusal(oneYear, ChartStep.Week, maxPoints)).toBe(
      ChartStepRefusal.TooManyPoints,
    );
    expect(chooseStep(oneYear, ChartStep.Week, maxPoints)).toBe(ChartStep.Month);
    expect(chooseStep(oneYear, ChartStep.Day, maxPoints)).toBe(ChartStep.Month);
  });

  it("never refuses month for its points, as nothing coarser is left", () => {
    const sixYears = { from: "2020-11-01", to: "2026-10-31" };

    expect(findStepRefusal(sixYears, ChartStep.Month, maxPoints)).toBeNull();
    expect(chooseStep(sixYears, ChartStep.Day, maxPoints)).toBe(ChartStep.Month);
  });

  it("still refuses a step that fits in one bucket for that reason first", () => {
    expect(
      findStepRefusal({ from: "2026-10-01", to: "2026-10-31" }, ChartStep.Month, maxPoints),
    ).toBe(ChartStepRefusal.OneBucket);
  });

  it("limits nothing without a limit", () => {
    expect(findStepRefusal({ from: "2020-01-01", to: "2026-11-10" }, ChartStep.Day)).toBeNull();
  });
});

describe("calculateDashboardPeriod", () => {
  const applications = [
    buildSentApplication("2026-08-10"),
    buildSentApplication("2026-09-01"),
    buildDraft({ history: [event("draft", "2026-08-20")] }),
  ];

  it("runs all time from the first day sent to today", () => {
    expect(calculateDashboardPeriod(applications, buildQuery(), now, UTC)).toEqual({
      from: "2026-08-10",
      to: "2026-11-10",
    });
  });

  it("is today alone without applications", () => {
    expect(calculateDashboardPeriod([], buildQuery(), now, UTC)).toEqual({
      from: "2026-11-10",
      to: "2026-11-10",
    });
  });

  it("reaches back to the first draft when nothing was sent, for a custom period too", () => {
    const drafts = [buildDraft({ history: [event("draft", "2026-08-01")] })];
    const custom = buildQuery({
      range: DashboardRange.Custom,
      from: "2026-08-01",
      to: "2026-08-31",
    });

    expect(calculateDashboardPeriod(drafts, buildQuery(), now, UTC)).toEqual({
      from: "2026-08-01",
      to: "2026-11-10",
    });
    expect(calculateDashboardPeriod(drafts, custom, now, UTC)).toEqual({
      from: "2026-08-01",
      to: "2026-08-31",
    });
  });

  it.each([
    [DashboardRange.Today, "2026-11-10"],
    [DashboardRange.ThisWeek, "2026-11-09"],
    [DashboardRange.ThisMonth, "2026-11-01"],
  ])("runs the range %s from its first day to today", (range, from) => {
    expect(calculateDashboardPeriod(applications, buildQuery({ range }), now, UTC)).toEqual({
      from,
      to: "2026-11-10",
    });
  });

  it("starts this week on Monday when today is Sunday, in the month before if need be", () => {
    const sunday = new Date("2026-11-01T12:00:00.000Z");

    expect(
      calculateDashboardPeriod([], buildQuery({ range: DashboardRange.ThisWeek }), sunday, UTC),
    ).toEqual({ from: "2026-10-26", to: "2026-11-01" });
  });

  it("takes today in the viewer's zone", () => {
    const lateEvening = new Date("2026-11-10T23:30:00.000Z");

    expect(calculateDashboardPeriod([], buildQuery(), lateEvening, "Europe/Berlin").to).toBe(
      "2026-11-11",
    );
    expect(calculateDashboardPeriod([], buildQuery(), lateEvening, "America/New_York").to).toBe(
      "2026-11-10",
    );
  });

  it("starts all time at an archived application only when archived ones count", () => {
    const archived = buildSentApplication("2026-01-05", { archivedAt: toInstant("2026-02-01") });

    expect(calculateDashboardPeriod([archived, ...applications], buildQuery(), now, UTC).from).toBe(
      "2026-08-10",
    );
    expect(
      calculateDashboardPeriod(
        [archived, ...applications],
        buildQuery({ shouldIncludeArchived: true }),
        now,
        UTC,
      ).from,
    ).toBe("2026-01-05");
  });

  it("keeps a custom period within all time, in order, filling a missing end", () => {
    const calculateCustomPeriod = (from: string | null, to: string | null) =>
      calculateDashboardPeriod(
        applications,
        buildQuery({ range: DashboardRange.Custom, from, to }),
        now,
        UTC,
      );

    expect(calculateCustomPeriod("2026-09-01", "2026-09-30")).toEqual({
      from: "2026-09-01",
      to: "2026-09-30",
    });
    expect(calculateCustomPeriod("2026-09-30", "2026-09-01")).toEqual({
      from: "2026-09-01",
      to: "2026-09-30",
    });
    expect(calculateCustomPeriod("2001-01-01", "2030-01-01")).toEqual({
      from: "2026-08-10",
      to: "2026-11-10",
    });
    expect(calculateCustomPeriod(null, "2026-09-30")).toEqual({
      from: "2026-08-10",
      to: "2026-09-30",
    });
  });
});

describe("buildOverTime", () => {
  it("counts each event in the bucket of its own day", () => {
    const applications = [
      buildSentApplication("2026-09-28", {
        history: [
          event("applied", "2026-09-28"),
          event("interview", "2026-10-01"),
          event("interview", "2026-10-06"),
        ],
      }),
      buildSentApplication("2026-10-04"),
    ];

    const chart = buildOverTime(
      applications,
      { from: "2026-09-28", to: "2026-10-11" },
      ChartStep.Week,
      UTC,
    );
    const findLine = (series: ChartSeries) =>
      chart.lines.find((candidate) => candidate.series === series);

    expect(chart.buckets).toEqual(["2026-09-28", "2026-10-05"]);
    // The week of 28 September holds 4 October: one week across the month boundary.
    expect(findLine(ChartSeries.Sent)).toEqual({
      series: ChartSeries.Sent,
      values: [2, 0],
      total: 2,
    });
    expect(findLine(ChartSeries.Interviews)).toEqual({
      series: ChartSeries.Interviews,
      values: [1, 1],
      total: 2,
    });
  });

  it("counts an event in the period of an application sent before it", () => {
    const application = buildSentApplication("2026-07-01", {
      history: [event("applied", "2026-07-01"), event("rejected", "2026-10-02")],
    });

    const chart = buildOverTime(
      [application],
      { from: "2026-10-01", to: "2026-10-31" },
      ChartStep.Week,
      UTC,
    );

    expect(chart.lines.find(({ series }) => series === ChartSeries.Sent)?.total).toBe(0);
    expect(chart.lines.find(({ series }) => series === ChartSeries.Rejections)?.total).toBe(1);
  });

  it("leaves out days of a first week that fall before the period", () => {
    // The period starts on Thursday 1 October; its first week starts on 28 September.
    const chart = buildOverTime(
      [buildSentApplication("2026-09-29"), buildSentApplication("2026-10-02")],
      { from: "2026-10-01", to: "2026-10-11" },
      ChartStep.Week,
      UTC,
    );

    expect(chart.lines.find(({ series }) => series === ChartSeries.Sent)?.values).toEqual([1, 0]);
  });

  it("buckets an event by the day it fell on in the viewer's zone", () => {
    // 23:30 on 30 September in UTC is already 1 October in Berlin.
    const application = buildSentApplication("2026-09-01", {
      appliedAt: new Date("2026-09-30T23:30:00.000Z"),
    });
    const period = { from: "2026-09-01", to: "2026-10-31" };

    const countSentIn = (timeZone: string) =>
      buildOverTime([application], period, ChartStep.Month, timeZone).lines[0]?.values;

    expect(countSentIn("UTC")).toEqual([1, 0]);
    expect(countSentIn("Europe/Berlin")).toEqual([0, 1]);
  });

  it("gives every series zeros for a period with no events", () => {
    const chart = buildOverTime(
      [buildSentApplication("2026-01-01")],
      { from: "2026-10-01", to: "2026-10-03" },
      ChartStep.Day,
      UTC,
    );

    expect(chart.lines.map(({ total }) => total)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(chart.lines.every(({ values }) => values.join() === "0,0,0")).toBe(true);
  });
});

describe("calculateShare", () => {
  it("is a rounded percentage of those sent", () => {
    expect(calculateShare(1, 30)).toBe(3);
    expect(calculateShare(10, MIN_SENT_FOR_SHARES)).toBe(50);
  });

  it("is withheld below twenty sent, where it would mislead", () => {
    expect(calculateShare(5, MIN_SENT_FOR_SHARES - 1)).toBeNull();
  });
});

describe("buildSummary", () => {
  const today = { from: "2026-11-10", to: "2026-11-10" };
  const summarize = (applications: readonly DashboardApplication[], period: Period, drafts = 0) =>
    buildSummary(buildOverTime(applications, period, ChartStep.Day, UTC).lines, drafts);

  it("counts what happened in the period, whenever the application was sent", () => {
    const sentToday = Array.from({ length: 9 }, () => buildSentApplication("2026-11-10"));
    const buildRejectedToday = (applied: string) =>
      buildSentApplication(applied, {
        status: "rejected",
        history: [event("applied", applied), event("rejected", "2026-11-10")],
      });

    const summary = summarize(
      [
        ...sentToday,
        buildRejectedToday("2026-11-10"),
        buildRejectedToday("2026-10-01"),
        buildRejectedToday("2026-09-01"),
      ],
      today,
      2,
    );

    expect(summary).toEqual({
      total: 12,
      sent: 10,
      drafts: 2,
      statuses: [
        { status: "draft", count: 2 },
        { status: "applied", count: 10 },
        { status: "screening", count: 0 },
        { status: "assignment", count: 0 },
        { status: "interview", count: 0 },
        { status: "offer", count: 0 },
        { status: "rejected", count: 3 },
        { status: "withdrawn", count: 0 },
      ],
    });
  });

  it("leaves out a move made outside the period, though it gave the current status", () => {
    const rejectedEarlier = buildSentApplication("2026-10-01", {
      status: "rejected",
      history: [event("applied", "2026-10-01"), event("rejected", "2026-11-09")],
    });

    expect(summarize([rejectedEarlier], today).statuses.every(({ count }) => count === 0)).toBe(
      true,
    );
  });

  it("lists every status, in process order", () => {
    expect(summarize([], today).statuses.map(({ status }) => status)).toEqual(applicationStatuses);
  });
});

describe("buildBreakdown", () => {
  it("sorts values by count, then by name, with the empty ones apart", () => {
    const sent = [
      buildSentApplication("2026-09-01", { source: "StepStone" }),
      buildSentApplication("2026-09-01", { source: "LinkedIn" }),
      buildSentApplication("2026-09-01", { source: "LinkedIn" }),
      buildSentApplication("2026-09-01", { source: "Indeed" }),
      buildSentApplication("2026-09-01", { source: null }),
      buildSentApplication("2026-09-01", { source: "  " }),
    ];

    const result = buildBreakdown(sent, "source");

    expect(result.rows.map(({ label, count }) => [label, count])).toEqual([
      ["LinkedIn", 2],
      ["Indeed", 1],
      ["StepStone", 1],
    ]);
    expect(result.notSpecified).toEqual({ label: "", count: 2, share: null });
    expect(result.distinct).toBe(3);
    expect(result.largest).toBe(2);
  });

  it("counts spellings differing only in case or accents as one value", () => {
    const sent = [
      buildSentApplication("2026-09-01", { city: "München" }),
      buildSentApplication("2026-09-01", { city: "munchen" }),
      buildSentApplication("2026-09-01", { city: "Munich" }),
    ];

    expect(buildBreakdown(sent, "city").rows).toEqual([
      { label: "München", count: 2, share: null },
      { label: "Munich", count: 1, share: null },
    ]);
  });

  it("has nothing unspecified when every application has a value", () => {
    expect(
      buildBreakdown([buildSentApplication("2026-09-01", { country: "Germany" })], "country")
        .notSpecified,
    ).toBeNull();
  });

  it("is empty for a period with no applications", () => {
    expect(buildBreakdown([], "city")).toEqual({
      rows: [],
      notSpecified: null,
      distinct: 0,
      largest: 0,
    });
  });
});

describe("capRows", () => {
  const buildBreakdownOfCities = (count: number) =>
    buildBreakdown(
      Array.from({ length: count }, (_, index) =>
        buildSentApplication("2026-09-01", { city: `City ${String(index).padStart(2, "0")}` }),
      ),
      "city",
    );

  it("lists the first ones and sums the rest", () => {
    const capped = capRows(buildBreakdownOfCities(14), 10, 14);

    expect(capped.shown).toHaveLength(10);
    expect(capped.other).toEqual({ values: 4, count: 4, share: null });
  });

  it("does not group a single value left over", () => {
    expect(capRows(buildBreakdownOfCities(11), 10, 11)).toEqual({
      shown: buildBreakdownOfCities(11).rows,
      other: null,
    });
  });
});

describe("buildDashboard", () => {
  const archivedOne = buildSentApplication("2026-10-20", {
    status: "rejected",
    archivedAt: toInstant("2026-11-01"),
    history: [event("applied", "2026-10-20"), event("rejected", "2026-10-25")],
  });
  const applications = [
    buildSentApplication("2026-08-10", {
      status: "interview",
      source: "LinkedIn",
      history: [event("applied", "2026-08-10"), event("interview", "2026-08-20")],
    }),
    buildSentApplication("2026-10-15", {
      status: "screening",
      source: "LinkedIn",
      history: [event("applied", "2026-10-15"), event("screening", "2026-10-17")],
    }),
    buildSentApplication("2026-11-01"),
    archivedOne,
    buildDraft(),
  ];

  it("counts applications sent in the period in first response, response rate and breakdowns", () => {
    const view = buildDashboard(
      applications,
      buildQuery({ range: DashboardRange.Custom, from: "2026-10-12", to: "2026-11-10" }),
      now,
      UTC,
    );

    expect(view.period).toEqual({ from: "2026-10-12", to: "2026-11-10" });
    expect(view.summary).toMatchObject({ total: 2, sent: 2, drafts: 0 });
    expect(view.firstResponse).toEqual({ median: 2, answers: 1 });
    expect(view.responseRate).toEqual({ answered: 1, sent: 2, share: null });
    expect(view.bySource.rows).toEqual([{ label: "LinkedIn", count: 1, share: null }]);
    expect(view.bySource.notSpecified?.count).toBe(1);
    expect(view.shouldShowShares).toBe(false);
  });

  it("counts drafts created in the period and still not sent", () => {
    const buildDraftCreated = (instant: string) =>
      buildDraft({ history: [{ status: "draft", occurredAt: new Date(instant) }] });
    const drafts = [
      buildDraftCreated("2026-11-10T09:00:00.000Z"),
      // Already 10 November in Berlin.
      buildDraftCreated("2026-11-09T23:30:00.000Z"),
      buildDraftCreated("2026-10-01T09:00:00.000Z"),
      buildSentApplication("2026-11-10", {
        history: [event("draft", "2026-11-10"), event("applied", "2026-11-10")],
      }),
    ];
    const summarizeToday = (timeZone: string) =>
      buildDashboard(drafts, buildQuery({ range: DashboardRange.Today }), now, timeZone).summary;

    expect(summarizeToday(UTC)).toMatchObject({ total: 2, sent: 1, drafts: 1 });
    expect(summarizeToday("Europe/Berlin")).toMatchObject({ total: 3, sent: 1, drafts: 2 });
  });

  it("counts a draft older than the first application sent, for all time and the same custom days", () => {
    const withOlderDraft = [
      buildDraft({ history: [event("draft", "2026-08-01")] }),
      buildSentApplication("2026-08-10"),
    ];
    const summarize = (query: Partial<DashboardQuery>) =>
      buildDashboard(withOlderDraft, buildQuery(query), now, UTC);
    const sameDays = { range: DashboardRange.Custom, from: "2026-08-01", to: "2026-11-10" };

    expect(summarize({}).period).toEqual({ from: "2026-08-01", to: "2026-11-10" });
    expect(summarize({}).summary.drafts).toBe(1);
    expect(summarize(sameDays)).toEqual(summarize({}));
    expect(summarize({ ...sameDays, from: "2026-08-02" }).summary.drafts).toBe(0);
  });

  it("gives the summary the chart's totals", () => {
    const { summary, overTime } = buildDashboard(
      applications,
      buildQuery({ shouldIncludeArchived: true }),
      now,
      UTC,
    );

    expect(summary.statuses.slice(1).map(({ count }) => count)).toEqual(
      overTime.lines.map(({ total }) => total),
    );
    expect(summary.statuses).toContainEqual({ status: "rejected", count: 1 });
  });

  it("counts archived applications only when asked to", () => {
    const without = buildDashboard(applications, buildQuery(), now, UTC);
    const withArchived = buildDashboard(
      applications,
      buildQuery({ shouldIncludeArchived: true }),
      now,
      UTC,
    );

    expect(without.summary.sent).toBe(3);
    expect(withArchived.summary.sent).toBe(4);
    expect(withArchived.firstResponse).toEqual({ median: 5, answers: 3 });
    expect(
      withArchived.overTime.lines.find(({ series }) => series === ChartSeries.Rejections)?.total,
    ).toBe(1);
  });

  it("shows the step asked for, or the one that fits, and says which fit", () => {
    const oneMonth = buildQuery({
      range: DashboardRange.Custom,
      from: "2026-10-01",
      to: "2026-10-31",
    });

    const view = buildDashboard(applications, { ...oneMonth, step: ChartStep.Month }, now, UTC);

    expect(view.step).toBe(ChartStep.Week);
    expect(view.stepRefusals).toEqual({
      [ChartStep.Day]: null,
      [ChartStep.Week]: null,
      [ChartStep.Month]: ChartStepRefusal.OneBucket,
    });
  });

  it("refuses steps giving more points than the chart has room for, and shows another", () => {
    const threeMonths = buildQuery({
      range: DashboardRange.Custom,
      from: "2026-08-01",
      to: "2026-10-31",
    });

    const view = buildDashboard(
      applications,
      { ...threeMonths, step: ChartStep.Day },
      now,
      UTC,
      31,
    );

    expect(view.step).toBe(ChartStep.Week);
    expect(view.overTime.buckets.length).toBeLessThanOrEqual(31);
    expect(view.stepRefusals).toEqual({
      [ChartStep.Day]: ChartStepRefusal.TooManyPoints,
      [ChartStep.Week]: null,
      [ChartStep.Month]: null,
    });
  });
});
