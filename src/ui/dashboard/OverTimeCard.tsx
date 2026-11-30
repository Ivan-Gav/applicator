"use client";

import { useState } from "react";
import {
  type ChartLine,
  ChartSeries,
  ChartStep,
  chartSteps,
  type OverTime,
} from "@/domain/application/dashboard";
import type { CalendarDay } from "@/lib/calendar-day";
import { cn } from "@/lib/utils";
import { messages } from "@/ui/messages";
import {
  SEGMENTED_ITEM_CLASS,
  SEGMENTED_ITEM_OFF_CLASS,
  SEGMENTED_ITEM_ON_CLASS,
  SEGMENTED_TRACK_CLASS,
} from "@/ui/segmented";
import {
  formatDayLabel,
  formatDayTitle,
  formatMonthLabel,
  formatMonthTitle,
} from "./calendar-labels";
import { calculateXLabelInterval, calculateYScale, calculateYTicks } from "./chart-scale";
import { DashboardCard, HINT_CLASS } from "./DashboardCard";

const t = messages.dashboard.overTime;

// How each line is drawn. The colours are the dashboard palette's.
const styleBySeries: Record<ChartSeries, { color: string; dash?: string }> = {
  [ChartSeries.Sent]: { color: "var(--series-sent)" },
  [ChartSeries.Screening]: { color: "var(--series-screening)", dash: "6 4" },
  [ChartSeries.Assignments]: { color: "var(--series-assignments)", dash: "10 3 2 3" },
  [ChartSeries.Interviews]: { color: "var(--series-interviews)" },
  [ChartSeries.Offers]: { color: "var(--series-offers)" },
  [ChartSeries.Rejections]: { color: "var(--series-rejections)" },
  [ChartSeries.Withdrawn]: { color: "var(--series-withdrawn)", dash: "2 4" },
};

// The drawing's own units; the SVG scales to the card's width.
const CHART_WIDTH = 1100;
const CHART_HEIGHT = 280;
const PLOT_LEFT = 40;
const PLOT_RIGHT = 12;
const PLOT_TOP = 14;
const PLOT_BOTTOM = 30;
const PLOT_WIDTH = CHART_WIDTH - PLOT_LEFT - PLOT_RIGHT;
const PLOT_HEIGHT = CHART_HEIGHT - PLOT_TOP - PLOT_BOTTOM;

// Past this many points, thinner lines and no dots.
const DENSE_POINT_COUNT = 60;

function formatBucketLabel(bucket: CalendarDay, step: ChartStep): string {
  return step === ChartStep.Month ? formatMonthLabel(bucket) : formatDayLabel(bucket);
}

function formatBucketTitle(bucket: CalendarDay, step: ChartStep): string {
  return step === ChartStep.Month ? formatMonthTitle(bucket) : formatDayTitle(bucket);
}

function toPercent(value: number, whole: number): string {
  return `${((value / whole) * 100).toFixed(2)}%`;
}

export type OverTimeCardProps = {
  overTime: OverTime;
  stepsOffered: Record<ChartStep, boolean>;
  /** Shown, in {@link chartSeries} order. */
  lines: readonly ChartSeries[];
  onStepChange: (step: ChartStep) => void;
  onLinesChange: (lines: ChartSeries[]) => void;
};

export function OverTimeCard({
  overTime,
  stepsOffered,
  lines,
  onStepChange,
  onLinesChange,
}: OverTimeCardProps) {
  const { step, buckets, lines: allLines } = overTime;
  const shownLines = allLines.filter(({ series }) => lines.includes(series));

  function handleSeriesToggle(series: ChartSeries) {
    onLinesChange(
      allLines
        .map((line) => line.series)
        .filter((candidate) => (candidate === series) !== lines.includes(candidate)),
    );
  }

  return (
    <DashboardCard
      title={t.title}
      aside={<StepSwitch step={step} stepsOffered={stepsOffered} onStepChange={onStepChange} />}
    >
      <div
        role="group"
        aria-label={t.lines}
        className="flex flex-wrap items-center gap-x-5.5 gap-y-2"
      >
        {allLines.map(({ series, total }) => (
          <label
            key={series}
            className="inline-flex cursor-pointer items-center gap-1.75 text-[13px]"
          >
            <input
              type="checkbox"
              checked={lines.includes(series)}
              onChange={() => handleSeriesToggle(series)}
              className="size-3.75 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
            <LineSample series={series} />
            {t.series[series]}
            <span className="font-mono text-xs text-muted-foreground">{total}</span>
          </label>
        ))}
      </div>
      <LineChart step={step} buckets={buckets} lines={shownLines} />
    </DashboardCard>
  );
}

type StepSwitchProps = {
  step: ChartStep;
  stepsOffered: Record<ChartStep, boolean>;
  onStepChange: (step: ChartStep) => void;
};

function StepSwitch({ step, stepsOffered, onStepChange }: StepSwitchProps) {
  function handleStepClick(candidate: ChartStep) {
    if (stepsOffered[candidate] && candidate !== step) {
      onStepChange(candidate);
    }
  }

  return (
    <div role="group" aria-label={t.steps.label} className={SEGMENTED_TRACK_CLASS}>
      {chartSteps.map((candidate) => {
        const isOffered = stepsOffered[candidate];
        const isOn = candidate === step;
        return (
          <button
            key={candidate}
            type="button"
            aria-pressed={isOn}
            aria-disabled={!isOffered}
            title={isOffered ? undefined : t.stepTooLong[candidate]}
            onClick={() => handleStepClick(candidate)}
            className={cn(
              SEGMENTED_ITEM_CLASS,
              "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              isOn ? SEGMENTED_ITEM_ON_CLASS : SEGMENTED_ITEM_OFF_CLASS,
              !isOffered && "cursor-not-allowed opacity-45 hover:text-muted-foreground",
            )}
          >
            {t.steps[candidate]}
          </button>
        );
      })}
    </div>
  );
}

type LineSampleProps = {
  series: ChartSeries;
};

function LineSample({ series }: LineSampleProps) {
  const { color, dash } = styleBySeries[series];

  return (
    <svg aria-hidden focusable="false" width="18" height="6" className="shrink-0">
      <line
        x1="1"
        y1="3"
        x2="17"
        y2="3"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={dash}
      />
    </svg>
  );
}

type LineChartProps = {
  step: ChartStep;
  buckets: readonly CalendarDay[];
  lines: readonly ChartLine[];
};

function LineChart({ step, buckets, lines }: LineChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const bucketCount = buckets.length;
  const scale = calculateYScale(Math.max(0, ...lines.flatMap(({ values }) => values)));
  const isDense = bucketCount > DENSE_POINT_COUNT;
  const labelEvery = calculateXLabelInterval(bucketCount);
  const hoveredBucket = hoveredIndex === null ? undefined : buckets[hoveredIndex];

  function toX(index: number): number {
    const offset = bucketCount === 1 ? PLOT_WIDTH / 2 : (PLOT_WIDTH * (index + 0.5)) / bucketCount;
    return PLOT_LEFT + offset;
  }

  function toY(value: number): number {
    return PLOT_TOP + PLOT_HEIGHT - (value / scale.top) * PLOT_HEIGHT;
  }

  function buildLinePath(values: readonly number[]): string {
    return values
      .map((value, index) => `${index === 0 ? "M" : "L"}${toX(index)} ${toY(value)}`)
      .join(" ");
  }

  return (
    <div className="grid grid-cols-[22px_minmax(0,1fr)] items-stretch gap-1">
      <div className="relative">
        <span className="absolute top-[45%] left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-90 text-xs font-semibold whitespace-nowrap">
          {t.yAxis}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="relative">
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            width="100%"
            role="img"
            aria-label={t.description(
              step,
              lines.map(({ series, total }) => ({ label: t.series[series], total })),
            )}
            className="block overflow-visible"
            onMouseLeave={() => setHoveredIndex(null)}
          >
            {calculateYTicks(scale).map((tick) => (
              <line
                key={tick}
                x1={PLOT_LEFT}
                x2={CHART_WIDTH - PLOT_RIGHT}
                y1={toY(tick)}
                y2={toY(tick)}
                stroke="var(--border)"
                strokeWidth="1"
              />
            ))}
            {buckets.map((bucket, index) => (
              <rect
                key={bucket}
                x={PLOT_LEFT + (PLOT_WIDTH * index) / bucketCount}
                y={PLOT_TOP}
                width={PLOT_WIDTH / bucketCount}
                height={PLOT_HEIGHT}
                className={index === hoveredIndex ? "fill-accent" : "fill-transparent"}
                onMouseEnter={() => setHoveredIndex(index)}
              />
            ))}
            {lines.map(({ series, values }) => (
              <g key={series} pointerEvents="none">
                <path
                  d={buildLinePath(values)}
                  fill="none"
                  stroke={styleBySeries[series].color}
                  strokeWidth={isDense ? 1.5 : 2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={styleBySeries[series].dash}
                />
                {!isDense &&
                  values.map((value, index) => (
                    <circle
                      key={buckets[index]}
                      cx={toX(index)}
                      cy={toY(value)}
                      r="4"
                      fill={styleBySeries[series].color}
                      stroke="var(--card)"
                      strokeWidth="2"
                    />
                  ))}
              </g>
            ))}
          </svg>
          {calculateYTicks(scale).map((tick) => (
            <span
              key={tick}
              aria-hidden
              className="absolute -translate-y-1/2 font-mono text-[11px] leading-none text-muted-foreground"
              style={{
                right: toPercent(CHART_WIDTH - PLOT_LEFT + 8, CHART_WIDTH),
                top: toPercent(toY(tick), CHART_HEIGHT),
              }}
            >
              {tick}
            </span>
          ))}
          {buckets.map(
            (bucket, index) =>
              index % labelEvery === 0 && (
                <span
                  key={bucket}
                  aria-hidden
                  className="absolute -translate-x-1/2 font-mono text-[11px] leading-none whitespace-nowrap text-muted-foreground"
                  style={{
                    left: toPercent(toX(index), CHART_WIDTH),
                    top: toPercent(PLOT_TOP + PLOT_HEIGHT + 10, CHART_HEIGHT),
                  }}
                >
                  {formatBucketLabel(bucket, step)}
                </span>
              ),
          )}
          {hoveredIndex !== null && hoveredBucket !== undefined && lines.length > 0 && (
            <div
              aria-hidden
              className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap text-popover-foreground shadow-md"
              style={{
                left: toPercent(toX(hoveredIndex), CHART_WIDTH),
                top: toPercent(PLOT_TOP, CHART_HEIGHT),
              }}
            >
              <div className="mb-1 font-semibold">{formatBucketTitle(hoveredBucket, step)}</div>
              {lines.map(({ series, values }) => (
                <div key={series} className="flex items-center gap-1.5">
                  <LineSample series={series} />
                  {t.series[series]}
                  <span className="ml-auto pl-3 font-mono">{values[hoveredIndex]}</span>
                </div>
              ))}
            </div>
          )}
          {lines.length === 0 && (
            <p className={cn(HINT_CLASS, "absolute inset-x-0 top-[40%] text-center")}>
              {t.noLines}
            </p>
          )}
        </div>
        <span className="text-center text-xs font-semibold">{t.xAxis[step]}</span>
      </div>
      <table className="sr-only">
        <caption>{t.tableCaption}</caption>
        <thead>
          <tr>
            <th scope="col">{t.xAxis[step]}</th>
            {lines.map(({ series }) => (
              <th key={series} scope="col">
                {t.series[series]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {buckets.map((bucket, index) => (
            <tr key={bucket}>
              <th scope="row">{formatBucketTitle(bucket, step)}</th>
              {lines.map(({ series, values }) => (
                <td key={series}>{values[index]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
