import { LONG_WAIT_DAYS } from "@/domain/application/list";
import { cn } from "@/lib/utils";
import palette from "@/ui/dashboard/palette.module.css";
import { messages } from "@/ui/messages";
import { Illustration } from "./Illustration";
import { LABEL_CLASS } from "./illustration-classes";
import { sampleDashboard } from "./samples";

const t = messages.home.visuals;

// The chart's own units; the SVG scales to the card's width.
const chartDimensions = { width: 400, height: 130, baseline: 120, plot: 110, top: 15 } as const;

function buildChartPath(values: readonly number[]): string {
  const step = chartDimensions.width / (values.length - 1);
  return values
    .map((value, index) => {
      const x = (index * step).toFixed(1);
      const y = (
        chartDimensions.baseline -
        (value / chartDimensions.top) * chartDimensions.plot
      ).toFixed(1);
      return `${index === 0 ? "M" : "L"}${x} ${y}`;
    })
    .join(" ");
}

/** 03: the dashboard's numbers, flat, in a grid. */
export function DashboardIllustration() {
  const { sent, answered, stalled, overTime, bySource } = sampleDashboard;
  const largestCount = Math.max(...bySource.map(({ count }) => count));
  const tileClass = "rounded-[6px] border bg-card shadow-[0_22px_50px_rgb(0_0_0/0.3)]";
  const lines = [
    { values: overTime.sent, color: "var(--series-sent)" },
    { values: overTime.rejections, color: "var(--series-rejections)" },
    { values: overTime.interviews, color: "var(--series-interviews)" },
  ];

  return (
    <Illustration narrowClassName="max-medium:h-auto">
      <div
        className={cn(
          palette.palette,
          "absolute inset-0 grid grid-cols-[1.3fr_1fr] content-center gap-3.5 max-medium:static max-medium:gap-2.5",
        )}
      >
        <div
          className={cn(tileClass, "flex min-w-0 flex-col gap-1.5 px-5.5 py-5 max-medium:p-3.5")}
        >
          <span className={LABEL_CLASS}>{messages.dashboard.responseRate.title}</span>
          <span className="font-display text-[76px] leading-none font-semibold text-primary max-medium:text-[44px]">
            {messages.dashboard.summary.share(Math.round((answered / sent) * 100))}
          </span>
          <span className="text-xs text-muted-foreground">
            {messages.dashboard.responseRate.answered(answered, sent)}
          </span>
        </div>
        <div
          className={cn(
            tileClass,
            "flex min-w-0 flex-col justify-end gap-1.5 px-5.5 py-5 max-medium:p-3.5",
          )}
        >
          <span className="font-display text-[44px] leading-none font-semibold max-medium:text-[32px]">
            {stalled}
          </span>
          <span className="text-xs text-muted-foreground">{t.stalled(LONG_WAIT_DAYS)}</span>
        </div>
        <div className={cn(tileClass, "min-w-0 px-4.5 py-4 max-medium:p-3")}>
          <span className={LABEL_CLASS}>{messages.dashboard.overTime.title}</span>
          <svg
            viewBox={`0 0 ${chartDimensions.width} ${chartDimensions.height}`}
            className="mt-2 block w-full"
            fill="none"
          >
            <g className="stroke-border">
              {[
                chartDimensions.baseline,
                chartDimensions.baseline - 50,
                chartDimensions.baseline - 100,
              ].map((y) => (
                <line key={y} x1="0" x2={chartDimensions.width} y1={y} y2={y} />
              ))}
            </g>
            {lines.map(({ values, color }) => (
              <path
                key={color}
                d={buildChartPath(values)}
                stroke={color}
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
          </svg>
        </div>
        <div className={cn(tileClass, "flex min-w-0 flex-col gap-2.25 px-4.5 py-4 max-medium:p-3")}>
          <span className={LABEL_CLASS}>{messages.dashboard.breakdown.bySource}</span>
          {bySource.map(({ source, count }) => (
            // Narrow: each bar under its label.
            <span
              key={source}
              className="grid grid-cols-[112px_minmax(0,1fr)_24px] items-center gap-2.5 text-xs max-medium:grid-cols-[minmax(0,1fr)_auto] max-medium:gap-x-2 max-medium:gap-y-1"
            >
              <span className="truncate">{source}</span>
              <span className="flex max-medium:col-span-2 max-medium:row-start-2">
                <span
                  className="h-2.25 rounded-r-[3px] bg-(--series-sent)"
                  style={{ width: `${(count / largestCount) * 100}%` }}
                />
              </span>
              <span className="text-right font-mono">{count}</span>
            </span>
          ))}
        </div>
      </div>
    </Illustration>
  );
}
