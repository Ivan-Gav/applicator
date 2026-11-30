import Link from "next/link";
import type { Application } from "@/domain/application/model";
import { countDaysWithoutResponse, isClosedStatus } from "@/domain/application/rules";
import { cn } from "@/lib/utils";
import { FormattedDay } from "@/ui/FormattedDay";
import { TableCell, TableRow } from "@/ui/kit/table";
import { messages } from "@/ui/messages";
import { ABOVE_ROW_LINK_CLASS, STRETCHED_ROW_LINK_CLASS } from "@/ui/row-link";
import { type ApplicationActionHandlers, ApplicationActions } from "./ApplicationActions";
import { type ChangeStatus, StatusTag } from "./StatusTag";
import { WaitingDays } from "./WaitingDays";

const t = messages.applications;
const SECOND_LINE_CLASS = "block text-[13px] text-muted-foreground";

export type ApplicationRowActions = ApplicationActionHandlers & { changeStatus: ChangeStatus };

export type ApplicationRowProps = {
  // The whole record, not only what the row shows.
  application: Application;
  href: string;
  // The viewer's zone; dates show the day they fall on there.
  timeZone: string;
  // What "waiting" is counted up to.
  now: Date;
  actions: ApplicationRowActions;
};

export function ApplicationRow({ application, href, timeZone, now, actions }: ApplicationRowProps) {
  const { id, appliedAt, companyName, positionTitle, city, workMode, status, archivedAt } =
    application;
  const name = t.name(application);

  return (
    <TableRow className="relative hover:bg-accent">
      <TableCell>
        {appliedAt === null ? (
          <span className="text-muted-foreground">{t.notApplied}</span>
        ) : (
          <FormattedDay instant={appliedAt} timeZone={timeZone} className="font-mono text-[13px]" />
        )}
      </TableCell>
      <TableCell className="min-w-65 whitespace-normal">
        {/* The one link of the row; its ::after covers the whole row. */}
        <Link href={href} aria-label={name} className={STRETCHED_ROW_LINK_CLASS}>
          <span
            className={cn("block font-semibold", isClosedStatus(status) && "text-muted-foreground")}
          >
            {companyName}
          </span>
          <span className={SECOND_LINE_CLASS}>{positionTitle}</span>
        </Link>
      </TableCell>
      <TableCell>
        {city}
        {workMode !== null && <span className={SECOND_LINE_CLASS}>{t.workMode[workMode]}</span>}
      </TableCell>
      <TableCell>
        <div className={cn(ABOVE_ROW_LINK_CLASS, "w-fit")}>
          <StatusTag application={application} changeStatus={actions.changeStatus} />
        </div>
      </TableCell>
      <TableCell className="text-right font-mono text-[13px]">
        <WaitingDays days={countDaysWithoutResponse(application, now)} />
      </TableCell>
      <TableCell>
        <div className={ABOVE_ROW_LINK_CLASS}>
          <ApplicationActions
            application={{ id, name, isArchived: archivedAt !== null }}
            actions={actions}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}
