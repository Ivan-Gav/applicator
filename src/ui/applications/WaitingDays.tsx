import { messages } from "@/ui/messages";

const t = messages.applications.waiting;

/**
 * A count of days; `null` when there is nothing to count, read out as `noneSpoken`. Short ("14 d") where columns are tight, spelled out ("14 days") where there is room.
 */
export type WaitingDaysProps = {
  days: number | null;
  isSpelledOut?: boolean;
  noneSpoken?: string;
};

export function WaitingDays({
  days,
  isSpelledOut = false,
  noneSpoken = t.noneSpoken,
}: WaitingDaysProps) {
  if (isSpelledOut && days !== null) {
    return t.daysSpoken(days);
  }
  return (
    <>
      <span aria-hidden>{days === null ? t.none : t.days(days)}</span>
      <span className="sr-only">{days === null ? noneSpoken : t.daysSpoken(days)}</span>
    </>
  );
}
