"use client";

import { useEffect, useRef, useState } from "react";
import {
  type ChartLine,
  ChartSeries,
  ChartStep,
  ChartStepRefusal,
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
import {
  calculateXLabelInterval,
  calculateYScale,
  calculateYTicks,
  NARROW_MAX_X_LABELS,
} from "./chart-scale";
import { DashboardCard, HINT_CLASS } from "./DashboardCard";
import { PeriodSpan } from "./PeriodSpan";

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

// The drawing's own units; the SVG scales to the card's width. Each is about
// its width in pixels, so lines and dots keep their size: on narrow the
// chart is about 200px tall at a 360px screen.
type ChartFrame = {
  width: number;
  height: number;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBottom: number;
};

const WIDE_FRAME: ChartFrame = {
  width: 1100,
  height: 280,
  plotLeft: 40,
  plotRight: 12,
  plotTop: 14,
  plotBottom: 30,
};

const NARROW_FRAME: ChartFrame = {
  width: 320,
  height: 200,
  plotLeft: 28,
  plotRight: 8,
  plotTop: 12,
  plotBottom: 26,
};

// Within this share of the width from either edge, a label or the tooltip
// grows inwards from its point rather than centring on it, so it stays inside the card.
const EDGE_LABEL_SHARE = 0.08;
const EDGE_TOOLTIP_SHARE = 0.3;

function getEdgeAlignClass(position: number, edgeShare: number): string {
  if (position < edgeShare) {
    return "translate-x-0";
  }
  return position > 1 - edgeShare ? "-translate-x-full" : "-translate-x-1/2";
}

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
  /** The period, as shown under the title. */
  span: string;
  /** Why each step is not offered; null for those that are. */
  stepRefusals: Record<ChartStep, ChartStepRefusal | null>;
  /** Whether the viewport is narrow: a smaller drawing, fewer labels, no y-axis title. */
  isNarrow: boolean;
  /** Shown, in {@link chartSeries} order. */
  lines: readonly ChartSeries[];
  onStepChange: (step: ChartStep) => void;
  onLinesChange: (lines: ChartSeries[]) => void;
};

export function OverTimeCard({
  overTime,
  span,
  stepRefusals,
  isNarrow,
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
      subtitle={<PeriodSpan span={span} />}
      aside={<StepSwitch step={step} stepRefusals={stepRefusals} onStepChange={onStepChange} />}
    >
      <div
        role="group"
        aria-label={t.lines}
        className="flex flex-wrap items-center gap-x-5.5 gap-y-2 max-medium:gap-x-3 max-medium:gap-y-0"
      >
        {allLines.map(({ series, total }) => (
          <label
            key={series}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.75 text-[13px] whitespace-nowrap max-wide:min-h-9"
          >
            <input
              type="checkbox"
              checked={lines.includes(series)}
              onChange={() => handleSeriesToggle(series)}
              className="size-3.75 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-medium:size-4.5"
            />
            <LineSample series={series} />
            {t.series[series]}
            <span className="font-mono text-xs text-muted-foreground">{total}</span>
          </label>
        ))}
      </div>
      <LineChart step={step} buckets={buckets} lines={shownLines} isNarrow={isNarrow} />
    </DashboardCard>
  );
}

type StepSwitchProps = {
  step: ChartStep;
  stepRefusals: Record<ChartStep, ChartStepRefusal | null>;
  onStepChange: (step: ChartStep) => void;
};

function formatRefusal(step: ChartStep, refusal: ChartStepRefusal): string {
  return refusal === ChartStepRefusal.TooManyPoints ? t.tooManyPoints : t.stepTooLong[step];
}

// 32px tall on narrow, beside the card's title.
function StepSwitch({ step, stepRefusals, onStepChange }: StepSwitchProps) {
  function handleStepClick(candidate: ChartStep) {
    if (stepRefusals[candidate] === null && candidate !== step) {
      onStepChange(candidate);
    }
  }

  return (
    <div role="group" aria-label={t.steps.label} className={SEGMENTED_TRACK_CLASS}>
      {chartSteps.map((candidate) => {
        const refusal = stepRefusals[candidate];
        const isOffered = refusal === null;
        const isOn = candidate === step;
        return (
          <button
            key={candidate}
            type="button"
            aria-pressed={isOn}
            aria-disabled={!isOffered}
            title={refusal === null ? undefined : formatRefusal(candidate, refusal)}
            onClick={() => handleStepClick(candidate)}
            className={cn(
              SEGMENTED_ITEM_CLASS,
              "outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-medium:h-6.5 max-medium:py-0",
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
  isNarrow: boolean;
};

function LineChart({ step, buckets, lines, isNarrow }: LineChartProps) {
  const [hovered, setHovered] = useState<{ step: ChartStep; bucket: CalendarDay } | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const frame = isNarrow ? NARROW_FRAME : WIDE_FRAME;
  const {
    width: chartWidth,
    height: chartHeight,
    plotLeft,
    plotRight,
    plotTop,
    plotBottom,
  } = frame;
  const plotWidth = chartWidth - plotLeft - plotRight;
  const plotHeight = chartHeight - plotTop - plotBottom;
  const bucketCount = buckets.length;
  const scale = calculateYScale(Math.max(0, ...lines.flatMap(({ values }) => values)));
  const isDense = bucketCount > DENSE_POINT_COUNT;
  const labelEvery = isNarrow
    ? calculateXLabelInterval(bucketCount, NARROW_MAX_X_LABELS)
    : calculateXLabelInterval(bucketCount);
  // One day may start a bucket of two steps, so the step must match as well.
  const hoveredIndex = hovered?.step === step ? buckets.indexOf(hovered.bucket) : -1;
  const hoveredBucket = buckets[hoveredIndex];

  // A tap shows a column's tooltip; a tap anywhere outside the chart hides it.
  useEffect(() => {
    if (hovered === null) {
      return;
    }
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !chartRef.current?.contains(event.target)) {
        setHovered(null);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [hovered]);

  function toX(index: number): number {
    const offset = bucketCount === 1 ? plotWidth / 2 : (plotWidth * (index + 0.5)) / bucketCount;
    return plotLeft + offset;
  }

  function toY(value: number): number {
    return plotTop + plotHeight - (value / scale.top) * plotHeight;
  }

  function buildLinePath(values: readonly number[]): string {
    return values
      .map((value, index) => `${index === 0 ? "M" : "L"}${toX(index)} ${toY(value)}`)
      .join(" ");
  }

  return (
    <div className="grid grid-cols-[22px_minmax(0,1fr)] items-stretch gap-1 max-medium:grid-cols-1">
      <div className="relative max-medium:hidden">
        <span className="absolute top-[45%] left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-90 text-xs font-semibold whitespace-nowrap">
          {t.yAxis}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <div ref={chartRef} className="relative">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            width="100%"
            role="img"
            aria-label={t.description(
              step,
              lines.map(({ series, total }) => ({ label: t.series[series], total })),
            )}
            className="block overflow-visible"
            onMouseLeave={() => setHovered(null)}
          >
            {calculateYTicks(scale).map((tick) => (
              <line
                key={tick}
                x1={plotLeft}
                x2={chartWidth - plotRight}
                y1={toY(tick)}
                y2={toY(tick)}
                stroke="var(--border)"
                strokeWidth="1"
              />
            ))}
            {buckets.map((bucket, index) => (
              <rect
                key={bucket}
                x={plotLeft + (plotWidth * index) / bucketCount}
                y={plotTop}
                width={plotWidth / bucketCount}
                height={plotHeight}
                className={index === hoveredIndex ? "fill-accent" : "fill-transparent"}
                onMouseEnter={() => setHovered({ step, bucket })}
                onClick={() => setHovered({ step, bucket })}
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
                right: toPercent(chartWidth - plotLeft + 8, chartWidth),
                top: toPercent(toY(tick), chartHeight),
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
                  className={cn(
                    "absolute font-mono text-[11px] leading-none whitespace-nowrap text-muted-foreground",
                    getEdgeAlignClass(toX(index) / chartWidth, EDGE_LABEL_SHARE),
                  )}
                  style={{
                    left: toPercent(toX(index), chartWidth),
                    top: toPercent(plotTop + plotHeight + 10, chartHeight),
                  }}
                >
                  {formatBucketLabel(bucket, step)}
                </span>
              ),
          )}
          {hoveredBucket !== undefined && lines.length > 0 && (
            <div
              aria-hidden
              className={cn(
                "pointer-events-none absolute z-10 rounded-md border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap text-popover-foreground shadow-md",
                getEdgeAlignClass(toX(hoveredIndex) / chartWidth, EDGE_TOOLTIP_SHARE),
              )}
              style={{
                left: toPercent(toX(hoveredIndex), chartWidth),
                top: toPercent(plotTop, chartHeight),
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
      {/* On a wrapper: a table set to sr-only still widens to its content. */}
      <div className="sr-only">
        <table>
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
    </div>
  );
}
