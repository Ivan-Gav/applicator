import { formatDay, toIsoDay } from "@/lib/date";

export type FormattedDayProps = {
  instant: Date;
  // The viewer's zone; the day shown is the one the instant falls on there.
  timeZone: string;
  className?: string;
};

export function FormattedDay({ instant, timeZone, className }: FormattedDayProps) {
  return (
    <time dateTime={toIsoDay(instant, timeZone)} className={className}>
      {formatDay(instant, timeZone)}
    </time>
  );
}
