"use client";

import { type ChangeEvent, useMemo, useState } from "react";
import {
  LISTED_CITY_COUNT,
  type DashboardApplication,
  type DashboardQuery,
  DashboardRange,
  buildDashboard,
  type Period,
  findWaitingNow,
} from "@/domain/application/dashboard";
import { getDayInZone, isCalendarDay } from "@/lib/calendar-day";
import { reverseDirection, SortDirection } from "@/lib/sort-direction";
import { cn } from "@/lib/utils";
import { FILTER_CHIP_CLASS, FILTER_CHIP_OFF_CLASS, FILTER_CHIP_ON_CLASS } from "@/ui/filter-chip";
import { useIsHydrated } from "@/ui/hooks/use-is-hydrated";
import { useIsNarrow } from "@/ui/hooks/use-is-narrow";
import { messages } from "@/ui/messages";
import { BreakdownCard } from "./BreakdownCard";
import { formatDayTitle } from "./calendar-labels";
import { NARROW_MAX_CHART_POINTS } from "./chart-scale";
import { FirstResponseCard } from "./FirstResponseCard";
import { OverTimeCard } from "./OverTimeCard";
import palette from "./palette.module.css";
import { ResponseRateCard } from "./ResponseRateCard";
import { SummaryCard } from "./SummaryCard";
import { WaitingCard } from "./WaitingCard";

const t = messages.dashboard;

const ranges = [DashboardRange.All, DashboardRange.Last30Days, DashboardRange.Last90Days] as const;

// Cards in one row share a basis, so they are equal and fill the row; a card alone takes it all.
const ROW_CLASS = "flex flex-wrap items-stretch gap-5 [&>*]:min-w-0";
const DATE_INPUT_CLASS =
  "h-7.5 min-w-0 rounded-[3px] border border-input bg-card px-2 font-mono text-[13px] text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-wide:h-11 max-medium:w-full max-medium:px-1.5";
// Narrow: the label above its field, the two fields in equal columns.
const DATE_LABEL_CLASS =
  "inline-flex items-center gap-1.5 text-[13px] text-muted-foreground max-medium:flex-col max-medium:items-stretch";

export type DashboardViewProps = {
  /** Every application of the user, archived ones included, read once. */
  applications: readonly DashboardApplication[];
  query: DashboardQuery;
  onQueryChange: (query: DashboardQuery) => void;
  applicationHref: (id: string) => string;
  /** The applications list, showing what waits. */
  waitingListHref: string;
  // What "today" and "waiting" are counted up to.
  now: Date;
  // The viewer's zone; days and periods are its days.
  timeZone: string;
};

/** The dashboard, recomputed in the browser whenever the query changes. */
export function DashboardView({
  applications,
  query,
  onQueryChange,
  applicationHref,
  waitingListHref,
  now,
  timeZone,
}: DashboardViewProps) {
  const isHydrated = useIsHydrated();
  const isNarrow = useIsNarrow();
  const [waitingDirection, setWaitingDirection] = useState<SortDirection>(SortDirection.Ascending);
  const view = useMemo(
    () =>
      buildDashboard(applications, query, now, timeZone, isNarrow ? NARROW_MAX_CHART_POINTS : null),
    [applications, query, now, timeZone, isNarrow],
  );
  const waiting = useMemo(
    () => findWaitingNow(applications, now, waitingDirection),
    [applications, now, waitingDirection],
  );
  const {
    period,
    summary,
    shouldShowShares,
    firstResponse,
    responseRate,
    overTime,
    stepRefusals,
    bySource,
    byCountry,
    byCity,
  } = view;
  const span = t.period.span(formatDayTitle(period.from), formatDayTitle(period.to));

  function handleQueryChange(changed: Partial<DashboardQuery>) {
    onQueryChange({ ...query, ...changed });
  }

  function handleWaitingReverse() {
    setWaitingDirection(reverseDirection(waitingDirection));
  }

  return (
    // Every control waits for hydration: a click before it would be lost.
    <fieldset disabled={!isHydrated} className={cn(palette.palette, "flex min-w-0 flex-col gap-5")}>
      <PeriodBar
        query={query}
        period={period}
        today={getDayInZone(timeZone)(now)}
        onChange={handleQueryChange}
      />
      <div className={cn(ROW_CLASS, "[&>*]:basis-105 [&>*]:grow")}>
        <SummaryCard summary={summary} span={span} shouldShowShares={shouldShowShares} />
        <div className="flex flex-col gap-5">
          <FirstResponseCard firstResponse={firstResponse} span={span} />
          <ResponseRateCard responseRate={responseRate} span={span} />
        </div>
      </div>
      <OverTimeCard
        span={span}
        overTime={overTime}
        stepRefusals={stepRefusals}
        isNarrow={isNarrow}
        lines={query.lines}
        onStepChange={(step) => handleQueryChange({ step })}
        onLinesChange={(lines) => handleQueryChange({ lines })}
      />
      <div className={cn(ROW_CLASS, "[&>*]:basis-75 [&>*]:grow")}>
        <WaitingCard
          waiting={waiting}
          direction={waitingDirection}
          onReverse={handleWaitingReverse}
          applicationHref={applicationHref}
          allHref={waitingListHref}
          now={now}
          timeZone={timeZone}
        />
        <BreakdownCard
          title={t.breakdown.bySource}
          word={t.breakdown.sources}
          breakdown={bySource}
          sent={summary.sent}
          shouldShowShares={shouldShowShares}
        />
        <BreakdownCard
          title={t.breakdown.byCountry}
          word={t.breakdown.countries}
          breakdown={byCountry}
          sent={summary.sent}
          shouldShowShares={shouldShowShares}
        />
      </div>
      <BreakdownCard
        title={t.breakdown.byCity}
        word={t.breakdown.cities}
        breakdown={byCity}
        sent={summary.sent}
        shouldShowShares={shouldShowShares}
        cap={LISTED_CITY_COUNT}
        hasTwoColumns
      />
    </fieldset>
  );
}

type PeriodBarProps = {
  query: DashboardQuery;
  period: Period;
  today: string;
  onChange: (changed: Partial<DashboardQuery>) => void;
};

function PeriodBar({ query, period, today, onChange }: PeriodBarProps) {
  const { range: currentRange, shouldIncludeArchived } = query;

  // Editing either end makes the period custom, keeping the other end as shown.
  function handleDayChange(end: "from" | "to", event: ChangeEvent<HTMLInputElement>) {
    const day = event.target.value;
    if (isCalendarDay(day)) {
      onChange({ range: DashboardRange.Custom, ...period, [end]: day });
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 max-medium:flex-col max-medium:items-stretch max-medium:gap-3">
      {/* Narrow: the ranges, then the two days on the row below. */}
      <div
        role="group"
        aria-label={t.period.label}
        className="flex flex-wrap items-center gap-2 max-medium:flex-col max-medium:items-stretch max-medium:gap-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          {ranges.map((range) => {
            const isOn = currentRange === range;
            return (
              <button
                key={range}
                type="button"
                aria-pressed={isOn}
                onClick={() => onChange({ range, from: null, to: null })}
                className={cn(
                  FILTER_CHIP_CLASS,
                  isOn ? FILTER_CHIP_ON_CLASS : FILTER_CHIP_OFF_CLASS,
                )}
              >
                {t.period.ranges[range]}
              </button>
            );
          })}
        </div>
        <span aria-hidden className="mx-1 h-5 w-px bg-border max-medium:hidden" />
        <div className="flex items-center gap-2 max-medium:grid max-medium:grid-cols-2 max-medium:gap-3">
          <label className={DATE_LABEL_CLASS}>
            {t.period.from}
            <input
              type="date"
              value={period.from}
              max={today}
              onChange={(event) => handleDayChange("from", event)}
              className={DATE_INPUT_CLASS}
            />
          </label>
          <label className={DATE_LABEL_CLASS}>
            {t.period.to}
            <input
              type="date"
              value={period.to}
              max={today}
              onChange={(event) => handleDayChange("to", event)}
              className={DATE_INPUT_CLASS}
            />
          </label>
        </div>
      </div>
      <label className="ml-auto inline-flex cursor-pointer items-center gap-1.75 text-[13px] max-wide:min-h-11 max-medium:ml-0">
        <input
          type="checkbox"
          checked={shouldIncludeArchived}
          onChange={(event) => onChange({ shouldIncludeArchived: event.target.checked })}
          className="size-3.75 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        {t.period.includeArchived}
      </label>
    </div>
  );
}
