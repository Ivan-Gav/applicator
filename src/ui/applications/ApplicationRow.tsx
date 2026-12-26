import Link from "next/link";
import { countListedDays } from "@/domain/application/list";
import type { Application } from "@/domain/application/model";
import { isClosedStatus } from "@/domain/application/rules";
import { cn } from "@/lib/utils";
import { FormattedDay } from "@/ui/FormattedDay";
import { TableCell, TableRow } from "@/ui/kit/table";
import { messages } from "@/ui/messages";
import { CELL_LINK_CLASS } from "@/ui/row-link";
import { type ApplicationActionHandlers, ApplicationActions } from "./ApplicationActions";
import { SelectRowCheckbox } from "./SelectRowCheckbox";
import { type ChangeStatus, StatusTag } from "./StatusTag";
import { WaitingDays } from "./WaitingDays";
import { getWaitingEmphasisClass } from "./waiting-emphasis";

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

/** One application in the table, from medium up; on medium the city joins the position. */
export function ApplicationRow({ application, href, timeZone, now, actions }: ApplicationRowProps) {
  const { id, appliedAt, companyName, positionTitle, city, workMode, status, archivedAt } =
    application;
  const name = t.name(application);

  return (
    <TableRow className="hover:bg-accent">
      <TableCell>
        <SelectRowCheckbox id={id} name={name} />
      </TableCell>
      <TableCell>
        {appliedAt === null ? (
          <span className="text-muted-foreground">{t.notApplied}</span>
        ) : (
          <FormattedDay instant={appliedAt} timeZone={timeZone} className="font-mono text-[13px]" />
        )}
      </TableCell>
      <TableCell className="min-w-65 whitespace-normal max-wide:min-w-28 max-wide:wrap-anywhere">
        <Link
          href={href}
          aria-label={name}
          className={cn(CELL_LINK_CLASS, "block w-fit max-w-full")}
        >
          <span
            className={cn("block font-semibold", isClosedStatus(status) && "text-muted-foreground")}
          >
            {companyName}
          </span>
          <span className={cn(SECOND_LINE_CLASS, "max-wide:hidden")}>{positionTitle}</span>
          <span className={cn(SECOND_LINE_CLASS, "wide:hidden")}>
            {t.positionAndCity(positionTitle, city)}
          </span>
        </Link>
      </TableCell>
      <TableCell className="max-wide:hidden">
        {city}
        {workMode !== null && <span className={SECOND_LINE_CLASS}>{t.workMode[workMode]}</span>}
      </TableCell>
      <TableCell>
        <StatusTag application={{ id, name, status }} changeStatus={actions.changeStatus} />
      </TableCell>
      <TableCell
        className={cn(
          "text-right font-mono text-[13px]",
          getWaitingEmphasisClass(application, now),
        )}
      >
        <WaitingDays
          days={countListedDays(application, now)}
          noneSpoken={archivedAt === null ? undefined : t.waiting.noContactSpoken}
        />
      </TableCell>
      <TableCell>
        <ApplicationActions
          application={{ id, name, isArchived: archivedAt !== null }}
          actions={actions}
        />
      </TableCell>
    </TableRow>
  );
}
