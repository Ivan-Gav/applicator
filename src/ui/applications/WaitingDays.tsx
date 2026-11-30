import { messages } from "@/ui/messages";

const t = messages.applications.waiting;

/**
 * Days without a response, as `countDaysWithoutResponse` counts them; `null` when
 * not waiting. Short ("14 d") where columns are tight, spelled out ("14 days") where there is room.
 */
export type WaitingDaysProps = {
  days: number | null;
  isSpelledOut?: boolean;
};

export function WaitingDays({ days, isSpelledOut = false }: WaitingDaysProps) {
  if (isSpelledOut && days !== null) {
    return t.daysSpoken(days);
  }
  return (
    <>
      <span aria-hidden>{days === null ? t.none : t.days(days)}</span>
      <span className="sr-only">{days === null ? t.noneSpoken : t.daysSpoken(days)}</span>
    </>
  );
}
