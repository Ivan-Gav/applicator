import { calendarDayToUtc, getDayInZone, isCalendarDay } from "./calendar-day";
import { normalizeForSearch } from "./normalize-for-search";

const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * The start of a YYYY-MM-DD day in this runtime's time zone, or null for
 * anything that is not a real day. Meaningful only where the runtime's zone
 * is the user's: in the browser.
 */
export function getStartOfLocalDay(day: string): Date | null {
  const match = dayPattern.exec(day);
  if (!match) {
    return null;
  }
  const [year, month, date] = match.slice(1).map(Number) as [number, number, number];
  const start = new Date(year, month - 1, date);
  const isSameDay =
    start.getFullYear() === year && start.getMonth() === month - 1 && start.getDate() === date;
  return isSameDay ? start : null;
}

/**
 * The first instant of a YYYY-MM-DD day in `timeZone`, or null for anything
 * that is not a real day. Where the clocks skip midnight, the day starts at
 * the first time they show.
 */
export function getStartOfDayIn(day: string, timeZone: string): Date | null {
  if (!isCalendarDay(day)) {
    return null;
  }
  const midnightUtc = calendarDayToUtc(day).getTime();
  const dayOf = getDayInZone(timeZone);
  // The zone's offset at UTC midnight may differ from its offset at its own midnight.
  const first = midnightUtc - getZoneOffset(midnightUtc, timeZone);
  const second = midnightUtc - getZoneOffset(first, timeZone);
  return new Date(dayOf(new Date(second)) === day ? second : first);
}

// How far `timeZone`'s clocks are ahead of UTC at an instant, in milliseconds.
function getZoneOffset(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(instant);
  const readPart = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((candidate) => candidate.type === type)?.value);
  const wallClock = Date.UTC(
    readPart("year"),
    readPart("month") - 1,
    readPart("day"),
    readPart("hour"),
    readPart("minute"),
    readPart("second"),
  );
  return wallClock - (instant - (instant % 1000));
}

/** The day of an instant in `timeZone`, for display, e.g. "1 Sept 2026". */
export function formatDay(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone }).format(instant);
}

/**
 * The day of an instant in `timeZone`, short: "28 Sept", with a two-digit
 * year when it is not the year of `now` there: "28 Sept 25".
 */
export function formatShortDay(instant: Date, timeZone: string, now: Date): string {
  const isSameYear =
    toIsoDay(instant, timeZone).slice(0, 4) === toIsoDay(now, timeZone).slice(0, 4);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: isSameYear ? undefined : "2-digit",
    timeZone,
  }).format(instant);
}

/** The day of an instant in `timeZone` as YYYY-MM-DD, e.g. for <time dateTime>. */
export function toIsoDay(instant: Date, timeZone: string): string {
  return getDayInZone(timeZone)(instant);
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Whole days elapsed from `from` to `to`, rounded down; negative when `to` is earlier. */
export function countWholeDaysBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / MS_PER_DAY);
}

/** The day of an instant in this runtime's time zone as YYYY-MM-DD; the inverse of getStartOfLocalDay. */
export function toLocalDay(instant: Date): string {
  const padToTwoDigits = (part: number) => String(part).padStart(2, "0");
  return `${instant.getFullYear()}-${padToTwoDigits(instant.getMonth() + 1)}-${padToTwoDigits(instant.getDate())}`;
}

// English and German month names and their common abbreviations, as
// normalizeForSearch leaves them ("März" becomes "marz"), January first.
const monthNames: readonly (readonly string[])[] = [
  ["january", "januar", "janner", "jan"],
  ["february", "februar", "feb"],
  ["march", "marz", "maerz", "mar", "mrz"],
  ["april", "apr"],
  ["may", "mai"],
  ["june", "juni", "jun"],
  ["july", "juli", "jul"],
  ["august", "aug"],
  ["september", "sept", "sep"],
  ["october", "oktober", "oct", "okt"],
  ["november", "nov"],
  ["december", "dezember", "dec", "dez"],
];

const yearFirst = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]\d{1,2}:\d{2}\S*)?$/;
const dayFirstWithDots = /^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})$/;
const yearLast = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/;
const dayThenMonthName = /^(\d{1,2}) ([a-z]+) (\d{4})$/;
const monthNameThenDay = /^([a-z]+) (\d{1,2}) (\d{4})$/;

function toDay(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const isRealDay =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isRealDay ? date.toISOString().slice(0, 10) : null;
}

// The three numbers a numeric pattern captured, in the order written.
function readNumbers(match: RegExpExecArray): [number, number, number] {
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function buildDayWithMonthName(name: string, day: string, year: string): string | null {
  const month = monthNames.findIndex((names) => names.includes(name)) + 1;
  return month === 0 ? null : toDay(Number(year), month, Number(day));
}

/**
 * A day written by a person, as YYYY-MM-DD, or null when the text does not
 * name exactly one real day. Read: year first ("2026-09-01", also with a time
 * after it), day first with dots ("01.09.2026"), a month by its English or
 * German name ("1 September 2026", "Sept 1st, 2026"), and day and month as
 * numbers with slashes or dashes only where one reading alone is a real day
 * or both readings are the same day ("13/09/2026", but not "09/01/2026").
 */
export function parseDay(text: string): string | null {
  const trimmed = text.trim();

  const isoLike = yearFirst.exec(trimmed);
  if (isoLike) {
    const [year, month, day] = readNumbers(isoLike);
    return toDay(year, month, day);
  }
  const dotted = dayFirstWithDots.exec(trimmed);
  if (dotted) {
    const [day, month, year] = readNumbers(dotted);
    return toDay(year, month, day);
  }
  const slashed = yearLast.exec(trimmed);
  if (slashed) {
    const [first, second, year] = readNumbers(slashed);
    const dayFirst = toDay(year, second, first);
    const monthFirst = toDay(year, first, second);
    if (dayFirst === null || monthFirst === null || dayFirst === monthFirst) {
      return dayFirst ?? monthFirst;
    }
    return null;
  }

  const words = normalizeForSearch(trimmed).replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/g, "$1");
  const dayThenName = dayThenMonthName.exec(words);
  if (dayThenName) {
    const [, day = "", name = "", year = ""] = dayThenName;
    return buildDayWithMonthName(name, day, year);
  }
  const nameThenDay = monthNameThenDay.exec(words);
  if (nameThenDay) {
    const [, name = "", day = "", year = ""] = nameThenDay;
    return buildDayWithMonthName(name, day, year);
  }
  return null;
}
