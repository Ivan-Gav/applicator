import type { StatusTally, Summary } from "@/domain/application/dashboard";
import { messages } from "@/ui/messages";
import { DashboardCard, HINT_CLASS, HUGE_NUMBER_CLASS } from "./DashboardCard";
import { PeriodSpan } from "./PeriodSpan";
import styles from "./StatusBox.module.css";

const t = messages.dashboard.summary;
const statusText = messages.applications.status;

export type SummaryCardProps = {
  summary: Summary;
  /** The period, as shown beside the title. */
  span: string;
  shouldShowShares: boolean;
};

export function SummaryCard({ summary, span, shouldShowShares }: SummaryCardProps) {
  const { total, sent, drafts, statuses } = summary;

  return (
    <DashboardCard title={t.title} isRoomy aside={<PeriodSpan span={span} />}>
      <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-2.5">
        <span className={HUGE_NUMBER_CLASS}>{total}</span>
        <span className="text-[15px]">{t.applications(total)}</span>
        <span className={HINT_CLASS}>{t.sentAndDrafts(sent, drafts)}</span>
      </div>
      <ul
        aria-label={t.statuses}
        className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2.5 max-medium:grid-cols-2"
      >
        {statuses.map((tally) => (
          <StatusBox key={tally.status} tally={tally} shouldShowShare={shouldShowShares} />
        ))}
      </ul>
    </DashboardCard>
  );
}

type StatusBoxProps = {
  tally: StatusTally;
  shouldShowShare: boolean;
};

function StatusBox({ tally, shouldShowShare }: StatusBoxProps) {
  const { status, count, share } = tally;

  return (
    <li data-status={status} className={styles.box}>
      {status === "draft" && <DashedCorners />}
      <span className="text-xs leading-none">{statusText[status]}</span>
      <span className="flex items-baseline gap-1.5">
        <span className="font-display text-[34px] leading-none font-semibold">{count}</span>
        {shouldShowShare && share !== null && (
          <span className="font-mono text-xs font-normal">{t.share(share)}</span>
        )}
      </span>
    </li>
  );
}

// The clipped corners cut the dashed outline; these carry it across them.
const dashedLineProps = {
  stroke: "var(--tag-border)",
  strokeWidth: 1.5,
  strokeDasharray: "3 2",
};

function DashedCorners() {
  return (
    <>
      <svg aria-hidden focusable="false" className={`${styles.corner} ${styles.topLeft}`}>
        <line x1="0" y1="7.5" x2="7.5" y2="0" {...dashedLineProps} />
      </svg>
      <svg aria-hidden focusable="false" className={`${styles.corner} ${styles.bottomRight}`}>
        <line x1="0.5" y1="8" x2="8" y2="0.5" {...dashedLineProps} />
      </svg>
    </>
  );
}
