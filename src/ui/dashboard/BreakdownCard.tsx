"use client";

import { useState } from "react";
import { type Breakdown, type BreakdownRow, capRows } from "@/domain/application/dashboard";
import { cn } from "@/lib/utils";
import { messages } from "@/ui/messages";
import { DashboardCard } from "./DashboardCard";
import { Figure } from "./Figure";
import palette from "./palette.module.css";

const t = messages.dashboard.breakdown;

export type BreakdownCardProps = {
  title: string;
  /** The word under the number of distinct values: "sources". */
  word: (count: number) => string;
  breakdown: Breakdown;
  /** Applications sent in the period, which shares are of. */
  sent: number;
  shouldShowShares: boolean;
  /** Lists this many values, then the rest summed, until shown all. Without it, every value. */
  cap?: number;
  /** Rows in two columns, for a card as wide as the page. */
  hasTwoColumns?: boolean;
};

export function BreakdownCard({
  title,
  word,
  breakdown,
  sent,
  shouldShowShares,
  cap,
  hasTwoColumns = false,
}: BreakdownCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const { rows, distinct, largest, notSpecified } = breakdown;
  const cappedView =
    cap === undefined ? { shown: rows, other: null } : capRows(breakdown, cap, sent);
  const { shown: shownRows, other } = isExpanded ? { shown: rows, other: null } : cappedView;

  function getBarWidth(count: number): number {
    return Math.max(2, (count / Math.max(1, largest)) * 100);
  }

  return (
    <DashboardCard title={title} className="gap-3">
      <div className="pt-1 pb-1.5">
        <Figure value={distinct} word={word(distinct)} />
      </div>
      {(rows.length > 0 || notSpecified !== null) && (
        <ul
          className={
            hasTwoColumns ? "columns-[340px_2] gap-x-12 max-medium:columns-1" : "flex flex-col"
          }
        >
          {shownRows.map((row) => (
            <BreakdownBar
              key={row.label}
              row={row}
              width={getBarWidth(row.count)}
              shouldShowShare={shouldShowShares}
            />
          ))}
          {other !== null && (
            <BreakdownBar
              row={{ label: t.otherCities(other.values), count: other.count, share: other.share }}
              width={getBarWidth(other.count)}
              shouldShowShare={shouldShowShares}
              isRest
            />
          )}
          {notSpecified !== null && (
            <BreakdownBar
              row={{ ...notSpecified, label: t.notSpecified }}
              width={getBarWidth(notSpecified.count)}
              shouldShowShare={shouldShowShares}
              isRest
            />
          )}
        </ul>
      )}
      {cappedView.other !== null && (
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
          className="self-start rounded-xs py-0.5 text-[13px] font-semibold underline underline-offset-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-wide:min-h-11"
        >
          {isExpanded ? t.showFewer : t.showAll(distinct)}
        </button>
      )}
    </DashboardCard>
  );
}

type BreakdownBarProps = {
  row: BreakdownRow;
  width: number;
  shouldShowShare: boolean;
  /** "Other" or "Not specified": muted and hatched. */
  isRest?: boolean;
};

function BreakdownBar({ row, width, shouldShowShare, isRest = false }: BreakdownBarProps) {
  const { label, count, share } = row;

  return (
    <li
      title={t.rowTitle(label, count)}
      className="mb-1 grid min-h-7 break-inside-avoid grid-cols-[minmax(0,128px)_minmax(0,1fr)_30px_40px] items-center gap-x-2.5 max-medium:grid-cols-[104px_minmax(0,1fr)_30px_40px]"
    >
      <span className={cn("truncate text-sm", isRest && "text-muted-foreground")}>{label}</span>
      <span className="flex">
        <span
          className={cn("h-2.5 rounded-r-[3px]", isRest ? palette.hatched : "bg-(--series-sent)")}
          style={{ width: `${width}%` }}
        />
      </span>
      <span className="text-right font-mono text-[13px]">{count}</span>
      <span className="text-right font-mono text-xs text-muted-foreground">
        {shouldShowShare && share !== null ? messages.dashboard.summary.share(share) : null}
      </span>
    </li>
  );
}
