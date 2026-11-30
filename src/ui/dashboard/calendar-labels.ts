import { type CalendarDay, calendarDayToUtc } from "@/lib/calendar-day";
import { formatDay } from "@/lib/date";

// Calendar days carry no zone: each is formatted as its own midnight in UTC.
const UTC = "UTC";

const shortDay = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: UTC,
});
const shortMonth = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: UTC });
const monthAndYear = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "numeric",
  timeZone: UTC,
});

/** "10 Aug" */
export function formatDayLabel(day: CalendarDay): string {
  return shortDay.format(calendarDayToUtc(day));
}

/** "Aug" */
export function formatMonthLabel(day: CalendarDay): string {
  return shortMonth.format(calendarDayToUtc(day));
}

/** "21 Sept 2026", as dates read elsewhere in the app. */
export function formatDayTitle(day: CalendarDay): string {
  return formatDay(calendarDayToUtc(day), UTC);
}

/** "Sept 2026" */
export function formatMonthTitle(day: CalendarDay): string {
  return monthAndYear.format(calendarDayToUtc(day));
}
