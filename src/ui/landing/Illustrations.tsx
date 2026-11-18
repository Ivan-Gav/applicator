import type { ReactNode } from "react";
import { longWaitDays } from "@/domain/application/list";
import { cn } from "@/lib/utils";
import { StatusLabel } from "@/ui/applications/StatusLabel";
import { StatusSwatch } from "@/ui/applications/StatusSwatch";
import palette from "@/ui/dashboard/palette.module.css";
import { TypeTag } from "@/ui/documents/TypeTag";
import {
  filterChipClass,
  filterChipCountOffClass,
  filterChipCountOnClass,
  filterChipOffClass,
  filterChipOnClass,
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
const a = messages.applications;

// A piece lifted off the page; the pictures' only depth cue besides the layers.
const card = "absolute rounded-[6px] border bg-card shadow-[0_22px_50px_rgb(0_0_0/0.3)]";
const backLayer = "opacity-40 blur-[1.2px] saturate-50";
const label = "font-mono text-[11px] tracking-[.03em] text-muted-foreground uppercase";
const rowGrid =
  "grid grid-cols-[76px_minmax(0,1fr)_108px_46px] items-center gap-x-3 border-t px-4 py-2.25 text-[13px]";

/** The frame of one picture: hidden from assistive technology and from the pointer. */
function Illustration({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden
      inert
      className="pointer-events-none relative h-115 min-w-0 flex-[1_1_520px] select-none"
    >
      {children}
    </div>
  );
}

function ListRow({ row }: { row: SampleRow }) {
  return (
    <div className={rowGrid}>
      <span className="font-mono text-xs">{row.applied}</span>
      <span className="flex min-w-0 flex-col gap-px">
        <span className="truncate font-semibold">{row.company}</span>
        <span className="text-xs text-muted-foreground">{row.city}</span>
      </span>
      <StatusLabel status={row.status} />
      <span
        className={cn(
          "text-right font-mono text-xs",
          row.waiting !== null && row.waiting >= longWaitDays
            ? "font-semibold"
            : "text-muted-foreground",
        )}
      >
        {row.waiting === null ? a.waiting.none : a.waiting.days(row.waiting)}
      </span>
    </div>
  );
}

/** 01: the whole list behind, and in front the search for a city with the filter chips. */
export function ListIllustration() {
  const found = sampleRows
    .filter((row) => row.city === sampleSearch.city)
    .slice(0, sampleSearch.shownRows);

  return (
    <Illustration>
      <div className={cn(card, backLayer, "top-0 right-17.5 left-0 h-100 overflow-hidden")}>
        <div className={cn(rowGrid, "border-t-0 pt-3 text-xs text-muted-foreground")}>
          <span className="font-semibold text-foreground">
            {a.columns.appliedAt} {messages.list.sortIndicator.desc}
          </span>
          <span>{a.columns.company}</span>
          <span>{a.columns.status}</span>
          <span className="text-right">{a.columns.waiting}</span>
        </div>
        {sampleRows.map((row) => (
          <ListRow key={row.company} row={row} />
        ))}
      </div>

      <div className={cn(card, "top-32.5 right-0 left-17.5 overflow-hidden")}>
        <div className="flex h-11 items-center gap-2.5 border-b px-3.5">
          <SearchIcon className="size-3.75 shrink-0 text-muted-foreground" />
          <span className="text-[15px]">{sampleSearch.text}</span>
          <span className="h-4.5 w-0.5 bg-foreground" />
          <span className="ml-auto font-mono text-xs text-muted-foreground">
            {t.count(sampleSearch.matching, sampleSearch.total)}
          </span>
        </div>
        <div className="flex flex-wrap gap-2 border-b px-3.5 py-2.5">
          {sampleChips.map(({ status, count, on }) => (
            <span
              key={status ?? "waiting"}
              className={cn(filterChipClass, on ? filterChipOnClass : filterChipOffClass)}
            >
              {status && <StatusSwatch status={status} />}
              {status ? a.status[status] : a.filters.waitingLong(longWaitDays)}
              <span
                className={cn(
                  "font-mono text-xs",
                  on ? filterChipCountOnClass : filterChipCountOffClass,
                )}
              >
                {count}
              </span>
            </span>
          ))}
        </div>
        {found.map((row) => (
          <ListRow key={row.company} row={row} />
        ))}
      </div>
    </Illustration>
  );
}

/** 02: the application page behind, and in front its history, contact and the documents sent. */
export function ApplicationIllustration() {
  const { company, position, status, waiting, history, contact, documents } = sampleApplication;
  const side = cn(card, "right-0 w-70 px-3.5 py-3");

  return (
    <Illustration>
      <div
        className={cn(
          card,
          "top-0 left-0 flex h-115 w-[64%] flex-col gap-4 overflow-hidden p-5.5 opacity-68 blur-[0.6px] saturate-75",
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

      <div className={cn(side, "top-5 flex flex-wrap gap-x-3 gap-y-2")}>
        <span className={cn(label, "w-full")}>{a.page.history}</span>
        {history.map((event, index) => (
          // A status may repeat; the list is fixed.
          <span key={index} className="inline-flex items-center gap-1.5 text-xs">
            <StatusSwatch status={event.status} />
            <span className="font-semibold">{a.status[event.status]}</span>
            <span className="font-mono text-muted-foreground">{event.date}</span>
          </span>
        ))}
      </div>

      <div className={cn(side, "top-37.5 flex flex-col gap-0.75")}>
        <span className={label}>{a.form.contact.title}</span>
        <span className="text-sm font-semibold">{contact.name}</span>
        <span className="text-xs text-muted-foreground">{contact.role}</span>
        <span className="font-mono text-[11px]">{contact.email}</span>
      </div>

      <div className={cn(side, "top-67.5 flex flex-col gap-2")}>
        <span className={label}>{t.documentsSent}</span>
        {documents.map((document) => (
          <span
            key={document.title}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5 text-xs"
          >
            <span className="flex min-w-0 flex-col gap-0.75">
              <span className="truncate font-semibold">{document.title}</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {document.version ?? t.singleFile}
              </span>
            </span>
            <TypeTag type={document.type} compact />
          </span>
        ))}
      </div>
    </Illustration>
  );
}

// The chart's own units; the SVG scales to the card's width.
const chart = { width: 400, height: 130, baseline: 120, plot: 110, top: 15 } as const;

function chartPath(values: readonly number[]): string {
  const step = chart.width / (values.length - 1);
  return values
    .map((value, index) => {
      const x = (index * step).toFixed(1);
      const y = (chart.baseline - (value / chart.top) * chart.plot).toFixed(1);
      return `${index === 0 ? "M" : "L"}${x} ${y}`;
    })
    .join(" ");
}

/** 03: the dashboard's numbers, flat, in a grid. */
export function DashboardIllustration() {
  const { sent, answered, stalled, overTime, bySource } = sampleDashboard;
  const largest = Math.max(...bySource.map(({ count }) => count));
  const tile = "rounded-[6px] border bg-card shadow-[0_22px_50px_rgb(0_0_0/0.3)]";
  const lines = [
    { values: overTime.sent, color: "var(--series-sent)" },
    { values: overTime.rejections, color: "var(--series-rejections)" },
    { values: overTime.interviews, color: "var(--series-interviews)" },
  ];

  return (
    <Illustration>
      <div
        className={cn(
          palette.palette,
          "absolute inset-0 grid grid-cols-[1.3fr_1fr] content-center gap-3.5",
        )}
      >
        <div className={cn(tile, "flex flex-col gap-1.5 px-5.5 py-5")}>
          <span className={label}>{t.responseRate}</span>
          <span className="font-display text-[76px] leading-none font-semibold text-primary">
            {messages.dashboard.summary.share(Math.round((answered / sent) * 100))}
          </span>
          <span className="text-xs text-muted-foreground">{t.answered(answered, sent)}</span>
        </div>
        <div className={cn(tile, "flex flex-col justify-end gap-1.5 px-5.5 py-5")}>
          <span className="font-display text-[44px] leading-none font-semibold">{stalled}</span>
          <span className="text-xs text-muted-foreground">{t.stalled(longWaitDays)}</span>
        </div>
        <div className={cn(tile, "px-4.5 py-4")}>
          <span className={label}>{messages.dashboard.overTime.title}</span>
          <svg
            viewBox={`0 0 ${chart.width} ${chart.height}`}
            className="mt-2 block w-full"
            fill="none"
          >
            <g className="stroke-border">
              {[chart.baseline, chart.baseline - 50, chart.baseline - 100].map((y) => (
                <line key={y} x1="0" x2={chart.width} y1={y} y2={y} />
              ))}
            </g>
            {lines.map(({ values, color }) => (
              <path
                key={color}
                d={chartPath(values)}
                stroke={color}
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
          </svg>
        </div>
        <div className={cn(tile, "flex flex-col gap-2.25 px-4.5 py-4")}>
          <span className={label}>{messages.dashboard.breakdown.bySource}</span>
          {bySource.map(({ source, count }) => (
            <span
              key={source}
              className="grid grid-cols-[112px_minmax(0,1fr)_24px] items-center gap-2.5 text-xs"
            >
              <span>{source}</span>
              <span className="flex">
                <span
                  className="h-2.25 rounded-r-[3px] bg-(--series-sent)"
                  style={{ width: `${(count / largest) * 100}%` }}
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
