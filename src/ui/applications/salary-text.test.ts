import { describe, expect, it } from "vitest";
import { messages } from "@/ui/messages";
import { formatAdvertisedSalary, formatSalary } from "./salary-text";

const t = messages.applications.salary;
const eurPerYear = { currency: "EUR", period: "year" } as const;
const formatPerYear = (range: string) => t.amount(range, "EUR", t.period.year);

describe("formatSalary", () => {
  it.each([
    [{ min: 70_000, max: 70_000 }, formatPerYear(t.range.exact({ amount: "70,000" }))],
    [
      { min: 60_000, max: 70_000 },
      formatPerYear(t.range.between({ min: "60,000", max: "70,000" })),
    ],
    [{ min: 60_000, max: null }, formatPerYear(t.range.from({ min: "60,000" }))],
    [{ min: null, max: 80_000 }, formatPerYear(t.range.upTo({ max: "80,000" }))],
  ])("reads %j as %j", (range, text) => {
    expect(formatSalary(range, eurPerYear)).toBe(text);
  });

  it("says the amount is not stated, without units, when both ends are unknown", () => {
    expect(formatSalary({ min: null, max: null }, eurPerYear)).toBe(t.range.unknown());
  });

  it("leaves out a currency that is unknown", () => {
    const range = { min: 45, max: 45 };
    const amount = t.range.exact({ amount: "45" });

    expect(formatSalary(range, { currency: null, period: "hour" })).toBe(
      t.amount(amount, null, t.period.hour),
    );
    expect(t.amount(amount, null, t.period.hour)).toBe(`${amount} ${t.period.hour}`);
  });
});

describe("formatAdvertisedSalary", () => {
  it("phrases the advertised range from the form's raw values", () => {
    expect(formatAdvertisedSalary([60_000, 70_000, "eur", "year"])).toBe(
      formatPerYear(t.range.between({ min: "60,000", max: "70,000" })),
    );
  });

  it.each([
    ["no amount", [null, null, "EUR", "year"]],
    ["amounts not yet numbers", ["60k", "", "EUR", "year"]],
    ["an unknown period", [60_000, 70_000, "EUR", "fortnight"]],
  ])("is empty for %s", (_, values) => {
    expect(formatAdvertisedSalary(values)).toBe("");
  });

  it("leaves out a blank currency", () => {
    expect(formatAdvertisedSalary([70_000, 70_000, "  ", "month"])).toBe(
      t.amount(t.range.exact({ amount: "70,000" }), null, t.period.month),
    );
  });
});
