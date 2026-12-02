import Link from "next/link";
import { isClosedStatus } from "@/domain/application/rules";
import { formatShortDay, toIsoDay } from "@/lib/date";
import { cn } from "@/lib/utils";
import { messages } from "@/ui/messages";
import { ABOVE_ROW_LINK_CLASS, STRETCHED_ROW_LINK_CLASS } from "@/ui/row-link";
import { ApplicationActions } from "./ApplicationActions";
import type { ApplicationRowProps } from "./ApplicationRow";
import { StatusTag } from "./StatusTag";

const t = messages.applications;

export type ApplicationCardProps = ApplicationRowProps;

/**
 * One application on narrow, where the table becomes cards: no days waiting,
 * the day applied in their place. The whole card is the link; the status tag
 * and the actions sit above it.
 */
export function ApplicationCard({
  application,
  href,
  timeZone,
  now,
  actions,
}: ApplicationCardProps) {
  const { id, appliedAt, companyName, positionTitle, city, status, archivedAt } = application;
  const name = t.name(application);

  return (
    <li className="relative flex flex-col gap-1 px-3.5 py-3 hover:bg-accent">
      <div className="flex items-baseline justify-between gap-2.5">
        {/* The one link of the card; its ::after covers the whole card. */}
        <Link
          href={href}
          aria-label={name}
          className={cn(
            STRETCHED_ROW_LINK_CLASS,
            "min-w-0 truncate text-[15px] font-semibold",
            isClosedStatus(status) && "text-muted-foreground",
          )}
        >
          {companyName}
        </Link>
        {appliedAt === null ? (
          <span className="text-[13px] whitespace-nowrap text-muted-foreground">
            {t.notApplied}
          </span>
        ) : (
          <time
            dateTime={toIsoDay(appliedAt, timeZone)}
            className="font-mono text-[13px] whitespace-nowrap text-muted-foreground"
          >
            {formatShortDay(appliedAt, timeZone, now)}
          </time>
        )}
      </div>
      <p className="truncate text-[13px] text-muted-foreground">
        {t.positionAndCity(positionTitle, city)}
      </p>
      <div className="flex items-center gap-2.5">
        <div className={ABOVE_ROW_LINK_CLASS}>
          <StatusTag application={application} changeStatus={actions.changeStatus} />
        </div>
        <div className={cn(ABOVE_ROW_LINK_CLASS, "ml-auto")}>
          <ApplicationActions
            application={{ id, name, isArchived: archivedAt !== null }}
            actions={actions}
          />
        </div>
      </div>
    </li>
  );
}
