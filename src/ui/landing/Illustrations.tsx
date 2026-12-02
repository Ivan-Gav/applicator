import type { ReactNode } from "react";
import { LONG_WAIT_DAYS } from "@/domain/application/list";
import { cn } from "@/lib/utils";
import { StatusLabel } from "@/ui/applications/StatusLabel";
import { StatusSwatch } from "@/ui/applications/StatusSwatch";
import palette from "@/ui/dashboard/palette.module.css";
import { TypeTag } from "@/ui/documents/TypeTag";
import {
  FILTER_CHIP_CLASS,
  FILTER_CHIP_COUNT_OFF_CLASS,
  FILTER_CHIP_COUNT_ON_CLASS,
  FILTER_CHIP_OFF_CLASS,
  FILTER_CHIP_ON_CLASS,
} from "@/ui/filter-chip";
import { SearchIcon } from "@/ui/icons/SearchIcon";
import { messages } from "@/ui/messages";
import {
  type SampleRow,
  sampleApplication,
  sampleChips,
  sampleDashboard,
  sampleFieldBars,
  sampleRows,
  sampleSearch,
} from "./samples";

const t = messages.home.visuals;
const applicationsText = messages.applications;

// A piece lifted off the page; the pictures' only depth cue besides the layers.
const CARD_CLASS = "absolute rounded-[6px] border bg-card shadow-[0_22px_50px_rgb(0_0_0/0.3)]";
const BACK_LAYER_CLASS = "opacity-40 blur-[1.2px] saturate-50";
const LABEL_CLASS = "font-mono text-[11px] tracking-[.03em] text-muted-foreground uppercase";
// Narrow: no day applied, which leaves room for the company.
const ROW_GRID_CLASS =
  "grid grid-cols-[76px_minmax(0,1fr)_108px_46px] items-center gap-x-3 border-t px-4 py-2.25 text-[13px] max-medium:grid-cols-[minmax(0,1fr)_auto_36px] max-medium:gap-x-2 max-medium:px-3";
// A picture's chips keep the wide size: touch sizes are for controls.
const PICTURE_CHIP_CLASS = "max-wide:h-7.5 max-wide:px-2.75";

/** The frame of one picture: hidden from assistive technology and from the pointer. */
type IllustrationProps = {
  /** Its height on narrow, where each picture is recomposed for the width. */
  narrowClassName: string;
  children: ReactNode;
};

function Illustration({ narrowClassName, children }: IllustrationProps) {
  return (
    <div
      aria-hidden
      inert
      className={cn(
        "pointer-events-none relative h-115 min-w-0 flex-[1_1_520px] select-none",
        narrowClassName,
      )}
    >
      {children}
    </div>
  );
}

type ListRowProps = {
  row: SampleRow;
};

function ListRow({ row }: ListRowProps) {
  const { applied, company, city, status, waiting } = row;

  return (
    <div className={ROW_GRID_CLASS}>
      <span className="font-mono text-xs max-medium:hidden">{applied}</span>
      <span className="flex min-w-0 flex-col gap-px">
        <span className="truncate font-semibold">{company}</span>
        <span className="text-xs text-muted-foreground">{city}</span>
      </span>
      <StatusLabel status={status} />
      <span
        className={cn(
          "text-right font-mono text-xs",
          waiting !== null && waiting >= LONG_WAIT_DAYS ? "font-semibold" : "text-muted-foreground",
        )}
      >
        {waiting === null ? applicationsText.waiting.none : applicationsText.waiting.days(waiting)}
      </span>
    </div>
  );
}

/** 01: the whole list behind, and in front the search for a city with the filter chips. */
export function ListIllustration() {
  const matchingRows = sampleRows
    .filter((row) => row.city === sampleSearch.city)
    .slice(0, sampleSearch.shownRows);

  return (
    <Illustration narrowClassName="max-medium:h-82.5">
      <div
        className={cn(
          CARD_CLASS,
          BACK_LAYER_CLASS,
          "top-0 right-17.5 left-0 h-100 overflow-hidden max-medium:right-9 max-medium:h-full",
        )}
      >
        <div className={cn(ROW_GRID_CLASS, "border-t-0 pt-3 text-xs text-muted-foreground")}>
          <span className="font-semibold text-foreground max-medium:hidden">
            {applicationsText.columns.appliedAt} {messages.list.sortIndicator.desc}
          </span>
          <span>{applicationsText.columns.company}</span>
          <span>{applicationsText.columns.status}</span>
          <span className="text-right">{applicationsText.columns.waiting}</span>
        </div>
        {sampleRows.map((row) => (
          <ListRow key={row.company} row={row} />
        ))}
      </div>

      <div
        className={cn(
          CARD_CLASS,
          "top-32.5 right-0 left-17.5 overflow-hidden max-medium:top-24 max-medium:left-7",
        )}
      >
        <div className="flex h-11 items-center gap-2.5 border-b px-3.5">
          <SearchIcon className="size-3.75 shrink-0 text-muted-foreground" />
          <span className="text-[15px]">{sampleSearch.text}</span>
          <span className="h-4.5 w-0.5 bg-foreground" />
          <span className="ml-auto font-mono text-xs text-muted-foreground">
            {t.count(sampleSearch.matching, sampleSearch.total)}
          </span>
        </div>
        <div className="flex flex-wrap gap-2 border-b px-3.5 py-2.5">
          {sampleChips.map(({ status, count, isOn, isShownNarrow }) => (
            <span
              key={status ?? "waiting"}
              className={cn(
                FILTER_CHIP_CLASS,
                PICTURE_CHIP_CLASS,
                isOn ? FILTER_CHIP_ON_CLASS : FILTER_CHIP_OFF_CLASS,
                !isShownNarrow && "max-medium:hidden",
              )}
            >
              {status !== null && <StatusSwatch status={status} />}
              {status === null
                ? applicationsText.filters.waitingLong(LONG_WAIT_DAYS)
                : applicationsText.status[status]}
              <span
                className={cn(
                  "font-mono text-xs",
                  isOn ? FILTER_CHIP_COUNT_ON_CLASS : FILTER_CHIP_COUNT_OFF_CLASS,
                )}
              >
                {count}
              </span>
            </span>
          ))}
        </div>
        {matchingRows.map((row, index) => (
          <div
            key={row.company}
            className={cn(index >= sampleSearch.shownRowsNarrow && "max-medium:hidden")}
          >
            <ListRow row={row} />
          </div>
        ))}
      </div>
    </Illustration>
  );
}

/** 02: the application page behind, and in front its history, contact and the documents sent. */
export function ApplicationIllustration() {
  const {
    company,
    position,
    status,
    waiting,
    history,
    contact: { name: contactName, role: contactRole, email: contactEmail },
    documents,
  } = sampleApplication;
  const sideCardClass = cn(CARD_CLASS, "right-0 w-70 px-3.5 py-3 max-medium:w-[66%]");

  return (
    <Illustration narrowClassName="max-medium:h-75">
      <div
        className={cn(
          CARD_CLASS,
          "top-0 left-0 flex h-115 w-[64%] flex-col gap-4 overflow-hidden p-5.5 opacity-68 blur-[0.6px] saturate-75 max-medium:h-full max-medium:w-[72%] max-medium:p-4",
        )}
      >
        <div className="flex flex-col gap-2.5">
          <span className="font-display text-2xl leading-none font-semibold">{company}</span>
          <span className="text-sm text-muted-foreground">{position}</span>
          <div className="mt-1 flex items-center gap-4">
            <StatusLabel status={status} />
            <span className="font-mono text-xs text-muted-foreground">{t.waiting(waiting)}</span>
          </div>
        </div>
        <div className="mt-2.5 flex flex-col gap-2.5">
          {sampleFieldBars.map((width, index) => (
            // A fixed picture: the bars never reorder, and widths repeat.
            <span
              key={index}
              className="h-2.5 rounded-xs bg-border"
              style={{ width: `${width}%` }}
            />
          ))}
        </div>
      </div>

      <div className={cn(sideCardClass, "top-5 flex flex-wrap gap-x-3 gap-y-2 max-medium:top-8.5")}>
        <span className={cn(LABEL_CLASS, "w-full")}>{applicationsText.page.history}</span>
        {history.map(({ status: eventStatus, date }, index) => (
          // A status may repeat; the list is fixed.
          <span key={index} className="inline-flex items-center gap-1.5 text-xs">
            <StatusSwatch status={eventStatus} />
            <span className="font-semibold">{applicationsText.status[eventStatus]}</span>
            <span className="font-mono text-muted-foreground">{date}</span>
          </span>
        ))}
      </div>

      <div className={cn(sideCardClass, "top-37.5 flex flex-col gap-0.75 max-medium:hidden")}>
        <span className={LABEL_CLASS}>{applicationsText.form.contact.title}</span>
        <span className="text-sm font-semibold">{contactName}</span>
        <span className="text-xs text-muted-foreground">{contactRole}</span>
        <span className="font-mono text-[11px]">{contactEmail}</span>
      </div>

      <div className={cn(sideCardClass, "top-67.5 flex flex-col gap-2 max-medium:top-42.5")}>
        <span className={LABEL_CLASS}>{t.documentsSent}</span>
        {documents.map(({ title, version, type }) => (
          <span
            key={title}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5 text-xs"
          >
            <span className="flex min-w-0 flex-col gap-0.75">
              <span className="truncate font-semibold">{title}</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {version ?? t.singleFile}
              </span>
            </span>
            <TypeTag type={type} isCompact />
          </span>
        ))}
      </div>
    </Illustration>
  );
}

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
          <span className={LABEL_CLASS}>{t.responseRate}</span>
          <span className="font-display text-[76px] leading-none font-semibold text-primary max-medium:text-[44px]">
            {messages.dashboard.summary.share(Math.round((answered / sent) * 100))}
          </span>
          <span className="text-xs text-muted-foreground">{t.answered(answered, sent)}</span>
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
