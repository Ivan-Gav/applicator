import type { ReactNode } from "react";
import { countListedDays } from "@/domain/application/list";
import type { Application } from "@/domain/application/model";
import { FormattedDay } from "@/ui/FormattedDay";
import { messages } from "@/ui/messages";
import { WaitingDays } from "./WaitingDays";

const t = messages.applications;

export type ApplicationFactsProps = {
  application: Application;
  // The viewer's zone; dates show the day they fall on there.
  timeZone: string;
  // What "waiting" is counted up to.
  now: Date;
};

/** The dates of an application, each value under its label. */
export function ApplicationFacts({ application, timeZone, now }: ApplicationFactsProps) {
  const { appliedAt, lastContactAt, archivedAt } = application;

  return (
    // Narrow: three equal columns, under the status tag.
    <dl className="flex flex-wrap gap-x-7 gap-y-3 max-medium:grid max-medium:w-full max-medium:grid-cols-3 max-medium:gap-x-3">
      <Fact label={t.page.appliedAt}>
        {appliedAt === null ? (
          t.notApplied
        ) : (
          <FormattedDay instant={appliedAt} timeZone={timeZone} className="font-mono" />
        )}
      </Fact>
      <Fact label={t.page.lastContactAt}>
        {lastContactAt === null ? (
          t.page.noContact
        ) : (
          <FormattedDay instant={lastContactAt} timeZone={timeZone} className="font-mono" />
        )}
      </Fact>
      <Fact label={archivedAt === null ? t.page.waiting : t.page.sinceContact}>
        <span className="font-mono">
          <WaitingDays
            days={countListedDays(application, now)}
            noneSpoken={archivedAt === null ? undefined : t.waiting.noContactSpoken}
            isSpelledOut
          />
        </span>
      </Fact>
      {archivedAt !== null && (
        <Fact label={t.page.archivedAt}>
          <FormattedDay instant={archivedAt} timeZone={timeZone} className="font-mono" />
        </Fact>
      )}
    </dl>
  );
}

type FactProps = {
  label: string;
  children: ReactNode;
};

function Fact({ label, children }: FactProps) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}
