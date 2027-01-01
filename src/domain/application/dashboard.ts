import {
  addDays,
  addMonths,
  type CalendarDay,
  getDayInZone,
  getFirstOfMonth,
  getLaterDay,
  getEarlierDay,
  getMondayOf,
} from "@/lib/calendar-day";
import { countWholeDaysBetween } from "@/lib/date";
import { calculateRoundedMedian } from "@/lib/median";
import { normalizeForSearch } from "@/lib/normalize-for-search";
import { SortDirection } from "@/lib/sort-direction";
import { waitsLong } from "./list";
import {
  type Application,
  type ApplicationStatus,
  type ApplicationWithHistory,
  type StatusEvent,
} from "./model";
import { isWaiting } from "./rules";

/** What the dashboard reads of one application. */
export type DashboardApplication = Pick<
  Application,
  | "id"
  | "companyName"
  | "positionTitle"
  | "status"
  | "appliedAt"
  | "lastContactAt"
  | "archivedAt"
  | "source"
  | "city"
  | "country"
> & {
  /** Oldest first. */
  history: readonly StatusEvent[];
};

export function toDashboardApplication({
  application,
  history,
}: ApplicationWithHistory): DashboardApplication {
  const {
    id,
    companyName,
    positionTitle,
    status,
    appliedAt,
    lastContactAt,
    archivedAt,
    source,
    city,
    country,
  } = application;
  return {
    id,
    companyName,
    positionTitle,
    status,
    appliedAt,
    lastContactAt,
    archivedAt,
    source,
    city,
    country,
    history,
  };
}

// The period the dashboard covers.
export const DashboardRange = {
  All: "all",
  Today: "today",
  /** From Monday. */
  ThisWeek: "week",
  /** From the first. */
  ThisMonth: "month",
  Custom: "custom",
} as const;
export type DashboardRange = (typeof DashboardRange)[keyof typeof DashboardRange];

// The width of one point on the chart.
export const ChartStep = {
  Day: "day",
  Week: "week",
  Month: "month",
} as const;
export type ChartStep = (typeof ChartStep)[keyof typeof ChartStep];

/** In the order the steps are offered. */
export const chartSteps: readonly ChartStep[] = [ChartStep.Day, ChartStep.Week, ChartStep.Month];

// A line of the chart: what it counts.
export const ChartSeries = {
  Sent: "sent",
  Screening: "scr",
  Assignments: "asg",
  Interviews: "iv",
  Offers: "off",
  Rejections: "rej",
  Withdrawn: "wd",
} as const;
export type ChartSeries = (typeof ChartSeries)[keyof typeof ChartSeries];

/** In the order the lines are offered. */
export const chartSeries: readonly ChartSeries[] = [
  ChartSeries.Sent,
  ChartSeries.Screening,
  ChartSeries.Assignments,
  ChartSeries.Interviews,
  ChartSeries.Offers,
  ChartSeries.Rejections,
  ChartSeries.Withdrawn,
];

// Every series but Sent counts each entry into one status; Sent goes by the day applied.
const seriesStatus = {
  [ChartSeries.Screening]: "screening",
  [ChartSeries.Assignments]: "assignment",
  [ChartSeries.Interviews]: "interview",
  [ChartSeries.Offers]: "offer",
  [ChartSeries.Rejections]: "rejected",
  [ChartSeries.Withdrawn]: "withdrawn",
} as const satisfies Record<Exclude<ChartSeries, typeof ChartSeries.Sent>, ApplicationStatus>;

/** What the dashboard is asked to show. */
export type DashboardQuery = {
  range: DashboardRange;
  /** The custom period's days; for other ranges, ignored. */
  from: CalendarDay | null;
  to: CalendarDay | null;
  /** The step asked for; {@link chooseStep} says which one is shown. */
  step: ChartStep;
  lines: readonly ChartSeries[];
  shouldIncludeArchived: boolean;
};

export const defaultDashboardQuery: DashboardQuery = {
  range: DashboardRange.All,
  from: null,
  to: null,
  step: ChartStep.Week,
  lines: [ChartSeries.Sent, ChartSeries.Interviews, ChartSeries.Rejections],
  shouldIncludeArchived: false,
};

/** Statuses an employer moves an application to: any of them is an answer. Withdrawn is not. */
export const responseStatuses: readonly ApplicationStatus[] = [
  "screening",
  "assignment",
  "interview",
  "offer",
  "rejected",
];

/** Below this many applications sent in the period, no percentages are shown. */
export const MIN_SENT_FOR_SHARES = 20;

/** How many cities the city breakdown lists before grouping the rest. */
export const LISTED_CITY_COUNT = 10;

/** Both days included. */
export type Period = {
  from: CalendarDay;
  to: CalendarDay;
};

function isCounted(application: DashboardApplication, shouldIncludeArchived: boolean): boolean {
  return shouldIncludeArchived || application.archivedAt === null;
}

/** When a draft still not sent was created; `null` for any other application. */
function getDraftCreatedAt({ status, appliedAt, history }: DashboardApplication): Date | null {
  const isUnsentDraft = status === "draft" && appliedAt === null;
  return isUnsentDraft ? (history[0]?.occurredAt ?? null) : null;
}

/**
 * The days the query covers, in `timeZone`. All time runs to today from the first
 * day an application was sent or a draft still not sent was created. A custom period is kept within all time
 * and put in order; a missing end takes all time's.
 */
export function calculateDashboardPeriod(
  applications: readonly DashboardApplication[],
  query: DashboardQuery,
  now: Date,
  timeZone: string,
): Period {
  const dayOf = getDayInZone(timeZone);
  const today = dayOf(now);
  const firstDay = applications
    .filter((application) => isCounted(application, query.shouldIncludeArchived))
    .flatMap((application) => {
      const startedAt = application.appliedAt ?? getDraftCreatedAt(application);
      return startedAt ? [dayOf(startedAt)] : [];
    })
    .reduce(getEarlierDay, today);

  switch (query.range) {
    case DashboardRange.All:
      return { from: firstDay, to: today };
    case DashboardRange.Today:
      return { from: today, to: today };
    case DashboardRange.ThisWeek:
      return { from: getMondayOf(today), to: today };
    case DashboardRange.ThisMonth:
      return { from: getFirstOfMonth(today), to: today };
    case DashboardRange.Custom: {
      const clampToAllTime = (day: CalendarDay) => getLaterDay(firstDay, getEarlierDay(day, today));
      const from = clampToAllTime(query.from ?? firstDay);
      const to = clampToAllTime(query.to ?? today);
      return from <= to ? { from, to } : { from: to, to: from };
    }
  }
}

function isInPeriod(day: CalendarDay, period: Period): boolean {
  return period.from <= day && day <= period.to;
}

/** The first move to a status the employer makes, from the status history. */
export function findFirstResponse(history: readonly StatusEvent[]): StatusEvent | null {
  return history.find(({ status }) => responseStatuses.includes(status)) ?? null;
}

/** Whole days from sending to the first response; `null` for one not sent or not answered. */
export function countDaysToFirstResponse(
  application: Pick<DashboardApplication, "appliedAt" | "history">,
): number | null {
  const response = findFirstResponse(application.history);
  if (application.appliedAt === null || response === null) {
    return null;
  }
  return Math.max(0, countWholeDaysBetween(application.appliedAt, response.occurredAt));
}

/** When each event a series counts happened; only a sent application has any. */
export function listSeriesEvents(application: DashboardApplication, series: ChartSeries): Date[] {
  if (application.appliedAt === null) {
    return [];
  }
  if (series === ChartSeries.Sent) {
    return [application.appliedAt];
  }
  const status = seriesStatus[series];
  return application.history
    .filter((event) => event.status === status)
    .map(({ occurredAt }) => occurredAt);
}

/** The first day of the bucket holding `day`; weeks start on Monday. */
export function getBucketStart(day: CalendarDay, step: ChartStep): CalendarDay {
  switch (step) {
    case ChartStep.Day:
      return day;
    case ChartStep.Week:
      return getMondayOf(day);
    case ChartStep.Month:
      return getFirstOfMonth(day);
  }
}

function getNextBucket(bucket: CalendarDay, step: ChartStep): CalendarDay {
  switch (step) {
    case ChartStep.Day:
      return addDays(bucket, 1);
    case ChartStep.Week:
      return addDays(bucket, 7);
    case ChartStep.Month:
      return addMonths(bucket, 1);
  }
}

/** The first day of every bucket the period touches, in order. */
export function buildChartBuckets(period: Period, step: ChartStep): CalendarDay[] {
  const buckets: CalendarDay[] = [];
  for (
    let bucket = getBucketStart(period.from, step);
    bucket <= period.to;
    bucket = getNextBucket(bucket, step)
  ) {
    buckets.push(bucket);
  }
  return buckets;
}

/** Whether the period spans more than one of the step's buckets; {@link findStepRefusal} adds the point limit. */
export function isStepOffered(period: Period, step: ChartStep): boolean {
  return getBucketStart(period.from, step) !== getBucketStart(period.to, step);
}

/** Why a step is not offered for a period. */
export const ChartStepRefusal = {
  /** The whole period fits in one of its buckets. */
  OneBucket: "oneBucket",
  /** It would give more points than the chart has room for. */
  TooManyPoints: "tooManyPoints",
} as const;
export type ChartStepRefusal = (typeof ChartStepRefusal)[keyof typeof ChartStepRefusal];

/**
 * Why `step` is not offered for the period, or null when it is. With
 * `maxPoints`, a step giving more points than that is refused too, except
 * month: nothing coarser is left to fall back to.
 */
export function findStepRefusal(
  period: Period,
  step: ChartStep,
  maxPoints: number | null = null,
): ChartStepRefusal | null {
  if (!isStepOffered(period, step)) {
    return ChartStepRefusal.OneBucket;
  }
  if (
    maxPoints !== null &&
    step !== ChartStep.Month &&
    buildChartBuckets(period, step).length > maxPoints
  ) {
    return ChartStepRefusal.TooManyPoints;
  }
  return null;
}

/**
 * The step asked for while it is offered. Otherwise, refused for too many
 * points, the first offered of week, month, day; refused as one bucket, the
 * first offered of week, day, month. Day for a single day, where none is.
 */
export function chooseStep(
  period: Period,
  asked: ChartStep,
  maxPoints: number | null = null,
): ChartStep {
  const refusal = findStepRefusal(period, asked, maxPoints);
  if (refusal === null) {
    return asked;
  }
  const fallbacks =
    refusal === ChartStepRefusal.TooManyPoints
      ? [ChartStep.Week, ChartStep.Month, ChartStep.Day]
      : [ChartStep.Week, ChartStep.Day, ChartStep.Month];
  return (
    fallbacks.find((step) => findStepRefusal(period, step, maxPoints) === null) ?? ChartStep.Day
  );
}

/** One line of the chart: a count per bucket, and their sum. */
export type ChartLine = {
  series: ChartSeries;
  values: number[];
  total: number;
};

export type OverTime = {
  step: ChartStep;
  /** The first day of each bucket. */
  buckets: CalendarDay[];
  /** Every series, in {@link chartSeries} order; the query picks which are shown. */
  lines: ChartLine[];
};

/** Events counted by their own day in the period, whenever the application was sent. */
export function buildOverTime(
  applications: readonly DashboardApplication[],
  period: Period,
  step: ChartStep,
  timeZone: string,
): OverTime {
  const dayOf = getDayInZone(timeZone);
  const buckets = buildChartBuckets(period, step);
  const index = new Map(buckets.map((bucket, position) => [bucket, position]));
  const lines = chartSeries.map((series) => {
    const values = buckets.map(() => 0);
    for (const application of applications) {
      for (const at of listSeriesEvents(application, series)) {
        const day = dayOf(at);
        const position = index.get(getBucketStart(day, step));
        if (isInPeriod(day, period) && position !== undefined) {
          values[position] = (values[position] ?? 0) + 1;
        }
      }
    }
    return { series, values, total: values.reduce((sum, value) => sum + value, 0) };
  });
  return { step, buckets, lines };
}

/** A percentage of the applications sent, or `null` when too few were sent to show one. */
export function calculateShare(count: number, sent: number): number | null {
  return sent < MIN_SENT_FOR_SHARES ? null : Math.round((count * 100) / sent);
}

export type StatusTally = {
  status: ApplicationStatus;
  /** Moves to the status in the period; for drafts, {@link Summary.drafts}. */
  count: number;
};

export type Summary = {
  /** Sent in the period, and drafts created in it. */
  total: number;
  sent: number;
  /** Created in the period and still not sent. */
  drafts: number;
  /** Every status in process order, zeros included. */
  statuses: StatusTally[];
};

/** Drafts still not sent, by the day they were created. */
function countDrafts(
  applications: readonly DashboardApplication[],
  period: Period,
  timeZone: string,
): number {
  const dayOf = getDayInZone(timeZone);
  return applications.filter((application) => {
    const createdAt = getDraftCreatedAt(application);
    return createdAt !== null && isInPeriod(dayOf(createdAt), period);
  }).length;
}

/** The totals of the chart's lines, as statuses, and the drafts. */
export function buildSummary(lines: readonly ChartLine[], drafts: number): Summary {
  const sent = lines.find(({ series }) => series === ChartSeries.Sent)?.total ?? 0;
  return {
    total: sent + drafts,
    sent,
    drafts,
    statuses: [
      { status: "draft", count: drafts },
      ...lines.map(({ series, total }) => ({
        status: series === ChartSeries.Sent ? ("applied" as const) : seriesStatus[series],
        count: total,
      })),
    ],
  };
}

export type FirstResponseSummary = {
  /** Whole days; `null` when no application sent in the period has an answer. */
  median: number | null;
  answers: number;
};

export function summarizeFirstResponses(
  sent: readonly DashboardApplication[],
): FirstResponseSummary {
  const days = sent.flatMap((application) => {
    const elapsed = countDaysToFirstResponse(application);
    return elapsed === null ? [] : [elapsed];
  });
  return { median: calculateRoundedMedian(days), answers: days.length };
}

export type ResponseRate = {
  /** Applications sent in the period that have any answer. */
  answered: number;
  sent: number;
  /** Of those sent; `null` when too few were sent to show one. */
  share: number | null;
};

export function calculateResponseRate(sent: readonly DashboardApplication[]): ResponseRate {
  const answered = sent.filter(({ history }) => findFirstResponse(history) !== null).length;
  return { answered, sent: sent.length, share: calculateShare(answered, sent.length) };
}

export type BreakdownRow = {
  /** As first met; spellings differing only in case or accents count as one. */
  label: string;
  count: number;
  share: number | null;
};

export type Breakdown = {
  /** Most applications first, then alphabetically. */
  rows: BreakdownRow[];
  /** Applications with no value, listed last; `null` when every one has a value. */
  notSpecified: BreakdownRow | null;
  /** How many distinct values; not specified is not one. */
  distinct: number;
  /** The largest count of any row, not specified included; bars are drawn relative to it. */
  largest: number;
};

export type BreakdownField = "source" | "country" | "city";

/** How the applications sent split by one field. */
export function buildBreakdown(
  sent: readonly DashboardApplication[],
  field: BreakdownField,
): Breakdown {
  const groups = new Map<string, { label: string; count: number }>();
  let blank = 0;
  for (const application of sent) {
    const value = application[field]?.trim() ?? "";
    if (value === "") {
      blank += 1;
      continue;
    }
    const key = normalizeForSearch(value);
    const group = groups.get(key) ?? { label: value, count: 0 };
    groups.set(key, { ...group, count: group.count + 1 });
  }
  const buildRow = (label: string, count: number) => ({
    label,
    count,
    share: calculateShare(count, sent.length),
  });
  const rows = [...groups.values()]
    .sort(
      (a, b) =>
        b.count - a.count || a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
    )
    .map(({ label, count }) => buildRow(label, count));
  return {
    rows,
    notSpecified: blank > 0 ? buildRow("", blank) : null,
    distinct: rows.length,
    largest: Math.max(blank, ...rows.map(({ count }) => count), 0),
  };
}

export type CappedRows = {
  shown: BreakdownRow[];
  /** The values past the cap, summed; `null` when nothing is grouped. */
  other: { values: number; count: number; share: number | null } | null;
};

/**
 * The first `cap` rows and the rest summed. Grouping a single value would
 * hide it to save no space, so the rest is grouped only when it holds two or more.
 */
export function capRows(breakdown: Breakdown, cap: number, sent: number): CappedRows {
  if (breakdown.rows.length <= cap + 1) {
    return { shown: breakdown.rows, other: null };
  }
  const rest = breakdown.rows.slice(cap);
  const count = rest.reduce((sum, row) => sum + row.count, 0);
  return {
    shown: breakdown.rows.slice(0, cap),
    other: { values: rest.length, count, share: calculateShare(count, sent) },
  };
}

export type Waiting = {
  /** Active applications in a waiting status, by the day sent; unsent ones last. */
  open: DashboardApplication[];
  /** Of those, how many wait long, as {@link waitsLong} judges. */
  waitingLong: number;
};

/**
 * What waits on an answer now, as {@link isWaiting} judges, whatever the period.
 */
export function findWaitingNow(
  applications: readonly DashboardApplication[],
  now: Date,
  direction: SortDirection,
): Waiting {
  const sign = direction === SortDirection.Ascending ? 1 : -1;
  const open = applications.filter(isWaiting).sort((a, b) => {
    if (a.appliedAt === null || b.appliedAt === null) {
      return a.appliedAt === b.appliedAt ? 0 : a.appliedAt === null ? 1 : -1;
    }
    return sign * (a.appliedAt.getTime() - b.appliedAt.getTime());
  });
  return { open, waitingLong: open.filter((application) => waitsLong(application, now)).length };
}

export type Dashboard = {
  period: Period;
  /** The step shown: the one asked for unless it is refused; see {@link chooseStep}. */
  step: ChartStep;
  /** Why each step is not offered for the period; null for those that are. */
  stepRefusals: Record<ChartStep, ChartStepRefusal | null>;
  /** Whether percentages are shown: enough applications were sent in the period. */
  shouldShowShares: boolean;
  summary: Summary;
  firstResponse: FirstResponseSummary;
  responseRate: ResponseRate;
  overTime: OverTime;
  bySource: Breakdown;
  byCountry: Breakdown;
  byCity: Breakdown;
};

/**
 * Every card but Waiting now, for `applications` read once. First response,
 * response rate and the breakdowns count applications sent in the period; the
 * summary and the chart count events by their own day, whenever the application
 * was sent; drafts count in the summary only, by the day created.
 */
export function buildDashboard(
  applications: readonly DashboardApplication[],
  query: DashboardQuery,
  now: Date,
  timeZone: string,
  /** The most points the chart has room for; null for no limit. */
  maxChartPoints: number | null = null,
): Dashboard {
  const dayOf = getDayInZone(timeZone);
  const counted = applications.filter((application) =>
    isCounted(application, query.shouldIncludeArchived),
  );
  const period = calculateDashboardPeriod(applications, query, now, timeZone);
  const sent = counted.filter(
    ({ appliedAt }) => appliedAt !== null && isInPeriod(dayOf(appliedAt), period),
  );
  const step = chooseStep(period, query.step, maxChartPoints);
  const overTime = buildOverTime(counted, period, step, timeZone);

  return {
    period,
    step,
    stepRefusals: {
      [ChartStep.Day]: findStepRefusal(period, ChartStep.Day, maxChartPoints),
      [ChartStep.Week]: findStepRefusal(period, ChartStep.Week, maxChartPoints),
      [ChartStep.Month]: findStepRefusal(period, ChartStep.Month, maxChartPoints),
    },
    shouldShowShares: sent.length >= MIN_SENT_FOR_SHARES,
    summary: buildSummary(overTime.lines, countDrafts(counted, period, timeZone)),
    firstResponse: summarizeFirstResponses(sent),
    responseRate: calculateResponseRate(sent),
    overTime,
    bySource: buildBreakdown(sent, "source"),
    byCountry: buildBreakdown(sent, "country"),
    byCity: buildBreakdown(sent, "city"),
  };
}
