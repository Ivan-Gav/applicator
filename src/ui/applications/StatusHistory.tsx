import type { StatusEvent } from "@/domain/application/model";
import { FormattedDay } from "@/ui/FormattedDay";
import { messages } from "@/ui/messages";
import { StatusSwatch } from "./StatusSwatch";

const t = messages.applications;

export type StatusHistoryProps = {
  /** Oldest first. */
  events: readonly StatusEvent[];
  // The viewer's zone; dates show the day they fall on there.
  timeZone: string;
};

/**
 * A chain of steps, oldest first, that wraps onto further lines; on narrow, a
 * list down a line, each date at the right.
 */
export function StatusHistory({ events, timeZone }: StatusHistoryProps) {
  return (
    <section aria-labelledby="status-history-title" className="flex flex-col gap-3.5">
      <h2 id="status-history-title" className="text-xl font-medium">
        {t.page.history}
      </h2>
      <ol className="flex flex-wrap items-center gap-y-2.5 text-sm max-medium:relative max-medium:flex-col max-medium:items-stretch max-medium:gap-y-0 max-medium:before:absolute max-medium:before:inset-y-3 max-medium:before:left-1 max-medium:before:w-px max-medium:before:bg-border">
        {events.map(({ status, occurredAt }, index) => (
          // The journal is append-only and a status may repeat at the same instant.
          <li key={index} className="flex items-center max-medium:py-1.5">
            {index > 0 && (
              <span aria-hidden className="mx-2.5 h-px w-7 bg-border max-medium:hidden" />
            )}
            <span className="relative flex items-center gap-2 max-medium:w-full">
              <StatusSwatch status={status} />
              <span className="font-semibold">{t.status[status]}</span>
              <FormattedDay
                instant={occurredAt}
                timeZone={timeZone}
                className="font-mono text-[13px] text-muted-foreground max-medium:ml-auto"
              />
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
