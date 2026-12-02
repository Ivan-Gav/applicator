import Link from "next/link";
import type { DashboardApplication, Waiting } from "@/domain/application/dashboard";
import { LONG_WAIT_DAYS } from "@/domain/application/list";
import { countDaysWithoutResponse } from "@/domain/application/rules";
import { formatShortDay, toIsoDay } from "@/lib/date";
import type { SortDirection } from "@/lib/sort-direction";
import { cn } from "@/lib/utils";
import { StatusSwatch } from "@/ui/applications/StatusSwatch";
import { WaitingDays } from "@/ui/applications/WaitingDays";
import { getWaitingEmphasisClass } from "@/ui/applications/waiting-emphasis";
import { messages } from "@/ui/messages";
import { DashboardCard, HINT_CLASS } from "./DashboardCard";
import { Figure } from "./Figure";

const t = messages.dashboard.waiting;

/** Rows the card lists; the rest are on the applications list. */
const SHOWN_ROW_COUNT = 6;

export type WaitingCardProps = {
  waiting: Waiting;
  direction: SortDirection;
  onReverse: () => void;
  applicationHref: (id: string) => string;
  /** The applications list, showing what waits. */
  allHref: string;
  now: Date;
  timeZone: string;
};

export function WaitingCard({
  waiting,
  direction,
  onReverse,
  applicationHref,
  allHref,
  now,
  timeZone,
}: WaitingCardProps) {
  const { open, waitingLong } = waiting;

  return (
    <DashboardCard
      title={t.title}
      className="gap-2.5"
      aside={
        <button
          type="button"
          onClick={onReverse}
          aria-label={t.sortLabel[direction]}
          className="inline-flex h-6.5 items-center gap-1.5 rounded-xs px-1 text-[13px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 max-wide:h-11"
        >
          {t.sortButton}
          <span aria-hidden className="text-[10px]">
            {messages.list.sortIndicator[direction]}
          </span>
        </button>
      }
    >
      <div className="flex gap-8 pt-1 pb-1.5">
        <Figure value={open.length} word={t.open} />
        <Figure value={waitingLong} word={t.long(LONG_WAIT_DAYS)} isMuted={waitingLong === 0} />
      </div>
      {open.length === 0 ? (
        <p className={HINT_CLASS}>{t.none}</p>
      ) : (
        <ul className="border-t">
          {open.slice(0, SHOWN_ROW_COUNT).map((application) => (
            <WaitingRow
              key={application.id}
              application={application}
              href={applicationHref(application.id)}
              now={now}
              timeZone={timeZone}
            />
          ))}
        </ul>
      )}
      {open.length > SHOWN_ROW_COUNT && (
        <Link
          href={allHref}
          className="mt-auto inline-flex items-center self-start text-[13px] font-semibold underline underline-offset-3 max-wide:min-h-11"
        >
          {t.all(open.length)}
        </Link>
      )}
    </DashboardCard>
  );
}

type WaitingRowProps = {
  application: DashboardApplication;
  href: string;
  now: Date;
  timeZone: string;
};

function WaitingRow({ application, href, now, timeZone }: WaitingRowProps) {
  const { appliedAt, status, companyName } = application;

  return (
    <li className="border-b">
      <Link
        href={href}
        aria-label={t.rowLabel(application)}
        className="-mx-2 grid min-h-8.5 grid-cols-[52px_minmax(0,1fr)_auto] max-wide:min-h-11 items-center gap-x-3 rounded-[3px] px-2 py-1 outline-none hover:bg-accent hover:no-underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        {appliedAt === null ? (
          <span className="text-xs text-muted-foreground">
            {messages.applications.waiting.none}
          </span>
        ) : (
          <time
            dateTime={toIsoDay(appliedAt, timeZone)}
            className="font-mono text-xs whitespace-nowrap text-muted-foreground"
          >
            {formatShortDay(appliedAt, timeZone, now)}
          </time>
        )}
        <span className="flex min-w-0 items-center gap-1.75">
          <StatusSwatch status={status} />
          <span className="truncate text-sm font-semibold">{companyName}</span>
        </span>
        <span
          className={cn(
            "text-right font-mono text-[13px] whitespace-nowrap",
            getWaitingEmphasisClass(application, now),
          )}
        >
          <WaitingDays days={countDaysWithoutResponse(application, now)} />
        </span>
      </Link>
    </li>
  );
}
