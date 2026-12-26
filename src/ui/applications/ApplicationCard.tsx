import Link from "next/link";
import { isClosedStatus } from "@/domain/application/rules";
import { formatShortDay, toIsoDay } from "@/lib/date";
import { cn } from "@/lib/utils";
import { messages } from "@/ui/messages";
import { CELL_LINK_CLASS } from "@/ui/row-link";
import { ApplicationActions } from "./ApplicationActions";
import type { ApplicationRowProps } from "./ApplicationRow";
import { SelectRowCheckbox } from "./SelectRowCheckbox";
import { StatusTag } from "./StatusTag";

const t = messages.applications;

export type ApplicationCardProps = ApplicationRowProps;

/**
 * One application on narrow, where the table becomes cards: no days waiting,
 * the day applied in their place. The company is the link; the rest is text.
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
    <li className="flex gap-3.5 px-3.5 py-3 hover:bg-accent">
      {/* Level with the company line. */}
      <div className="flex h-5.5 shrink-0 items-center">
        <SelectRowCheckbox id={id} name={name} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2.5">
          <Link
            href={href}
            aria-label={name}
            className={cn(
              CELL_LINK_CLASS,
              "block min-w-0 truncate text-[15px] font-semibold",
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
          <StatusTag application={{ id, name, status }} changeStatus={actions.changeStatus} />
          <div className="ml-auto">
            <ApplicationActions
              application={{ id, name, isArchived: archivedAt !== null }}
              actions={actions}
            />
          </div>
        </div>
      </div>
    </li>
  );
}
