import { describe, expect, it } from "vitest";
import {
  formatDay,
  formatShortDay,
  toIsoDay,
  toLocalDay,
  parseDay,
  getStartOfDayIn,
  getStartOfLocalDay,
} from "./date";

// Midnight in Berlin (CEST, UTC+2) on 1 September; still 31 August in New York.
const berlinMidnight = new Date("2026-08-31T22:00:00.000Z");

describe("getStartOfLocalDay", () => {
  it("is midnight of that day in the runtime's time zone", () => {
    expect(getStartOfLocalDay("2026-09-01")).toEqual(new Date(2026, 8, 1));
  });

  it.each(["2026-02-30", "2026-13-01", "01.09.2026", "2026-9-1", ""])(
    "refuses %j, which is not a real day",
    (day) => {
      expect(getStartOfLocalDay(day)).toBeNull();
    },
  );
});

describe("formatDay", () => {
  it("shows the day the instant falls on in the given zone", () => {
    expect(formatDay(berlinMidnight, "Europe/Berlin")).toMatch(/^1 Sept? 2026$/);
    expect(formatDay(berlinMidnight, "America/New_York")).toMatch(/^31 Aug 2026$/);
  });
});

describe("formatShortDay", () => {
  const now = new Date("2026-11-08T12:00:00Z");

  it("leaves out the year of the current year", () => {
    expect(formatShortDay(new Date("2026-09-28T10:00:00Z"), "Europe/Berlin", now)).toMatch(
      /^28 Sept?$/,
    );
  });

  it("adds two digits of any other year", () => {
    expect(formatShortDay(new Date("2025-09-28T10:00:00Z"), "Europe/Berlin", now)).toMatch(
      /^28 Sept? 25$/,
    );
  });

  it("takes both days and years in the given zone", () => {
    // 31 December 23:30 in New York is already 1 January in UTC.
    const newYearsEve = new Date("2027-01-01T04:30:00Z");
    expect(formatShortDay(newYearsEve, "America/New_York", now)).toBe("31 Dec");
  });
});

describe("toIsoDay", () => {
  it("is the day in the given zone as YYYY-MM-DD", () => {
    expect(toIsoDay(berlinMidnight, "Europe/Berlin")).toBe("2026-09-01");
    expect(toIsoDay(berlinMidnight, "America/New_York")).toBe("2026-08-31");
    expect(toIsoDay(berlinMidnight, "UTC")).toBe("2026-08-31");
  });
});

describe("toLocalDay", () => {
  it("is the day of the instant in the runtime's time zone, undoing startOfLocalDay", () => {
    expect(toLocalDay(new Date(2026, 8, 1))).toBe("2026-09-01");
    expect(toLocalDay(new Date(2026, 8, 1, 23, 59))).toBe("2026-09-01");
  });
});

describe("parseDay", () => {
  it.each([
    ["2026-09-01", "2026-09-01"],
    ["2026-9-1", "2026-09-01"],
    ["2026/09/01", "2026-09-01"],
    ["2026-09-01T23:30:00+02:00", "2026-09-01"],
    ["01.09.2026", "2026-09-01"],
    ["1. 9. 2026", "2026-09-01"],
    ["13/09/2026", "2026-09-13"],
    ["09/13/2026", "2026-09-13"],
    ["05-05-2026", "2026-05-05"],
    ["1 September 2026", "2026-09-01"],
    ["1. März 2026", "2026-03-01"],
    ["September 1, 2026", "2026-09-01"],
    ["Sept 1st, 2026", "2026-09-01"],
    ["  2026-09-01  ", "2026-09-01"],
  ])("reads %j as %j", (text, day) => {
    expect(parseDay(text)).toBe(day);
  });

  it.each([
    ["09/01/2026", "day and month could be either way round"],
    ["2026-02-30", "not a real day"],
    ["31/31/2026", "neither reading is a real day"],
    ["1 Smarch 2026", "no such month"],
    ["01.09.26", "a two-digit year"],
    ["next Tuesday", "no date at all"],
    ["", "nothing"],
  ])("refuses %j: %s", (text) => {
    expect(parseDay(text)).toBeNull();
  });
});

describe("getStartOfDayIn", () => {
  it.each([
    ["2026-09-01", "Europe/Berlin", "2026-08-31T22:00:00.000Z"],
    ["2026-01-15", "Europe/Berlin", "2026-01-14T23:00:00.000Z"],
    ["2026-09-01", "America/New_York", "2026-09-01T04:00:00.000Z"],
    ["2026-09-01", "Asia/Kolkata", "2026-08-31T18:30:00.000Z"],
    ["2026-09-01", "UTC", "2026-09-01T00:00:00.000Z"],
    // The clocks go forward at 02:00, after midnight.
    ["2026-03-29", "Europe/Berlin", "2026-03-28T23:00:00.000Z"],
  ])("puts %s in %s at %s", (day, timeZone, start) => {
    expect(getStartOfDayIn(day, timeZone)).toEqual(new Date(start));
  });

  it("starts a day whose midnight the clocks skip at the first time they show", () => {
    // Santiago goes from 23:59 on 5 September straight to 01:00 on the 6th.
    expect(getStartOfDayIn("2026-09-06", "America/Santiago")).toEqual(
      new Date("2026-09-06T04:00:00.000Z"),
    );
  });

  it.each(["2026-02-30", "01.09.2026", ""])("refuses %j, which is not a real day", (day) => {
    expect(getStartOfDayIn(day, "Europe/Berlin")).toBeNull();
  });
});
