import { describe, expect, it } from "vitest";
import type { ApplicationJsonReading } from "@/domain/application/json";
import { buildApplication } from "@/test/application.fixture";
import {
  hasContactInput,
  hasSalary,
  hasSalaryInput,
  jsonReadingToFormValues,
  toApplicationFormValues,
} from "./application-form-values";

function buildReading(overrides: Partial<ApplicationJsonReading>): ApplicationJsonReading {
  return { values: {}, rejected: [], unknownKeys: [], ...overrides };
}

describe("jsonReadingToFormValues", () => {
  const blank = toApplicationFormValues();

  it("is a new form with each accepted value in its field", () => {
    const filled = jsonReadingToFormValues(
      buildReading({
        values: {
          companyName: "Initech",
          workMode: "remote",
          salary: { advertised: { min: 60_000, max: null }, period: "month" },
          contact: { name: "Jane Doe" },
        },
      }),
    );

    expect(filled).toEqual({
      ...blank,
      companyName: "Initech",
      workMode: "remote",
      salary: { ...blank.salary, advertised: { min: 60_000, max: null }, period: "month" },
      contact: { ...blank.contact, name: "Jane Doe" },
    });
  });

  it("starts the applied day at midnight in this runtime's time zone", () => {
    const filled = jsonReadingToFormValues(buildReading({ values: { appliedAt: "2026-09-01" } }));

    expect(filled.appliedAt).toEqual(new Date(2026, 8, 1));
  });

  it("leaves a field whose value was rejected as a new form starts it", () => {
    const filled = jsonReadingToFormValues(
      buildReading({
        values: { companyName: "Initech" },
        rejected: [
          { field: "workMode", value: "Full-time" },
          { field: "status", value: "ghosted" },
          { field: "appliedAt", value: "09/01/2026" },
        ],
      }),
    );

    expect(filled).toEqual({ ...blank, companyName: "Initech" });
  });

  it("leaves a rejected currency empty rather than at the default", () => {
    const filled = jsonReadingToFormValues(
      buildReading({ rejected: [{ field: "salary.currency", value: "$" }] }),
    );

    expect(filled.salary?.currency).toBe("");
  });
});

describe("hasSalary", () => {
  const { salary } = buildApplication();

  it("is false for currency and period alone, whatever they are", () => {
    expect(hasSalary({ ...salary, currency: "CHF", period: "month" })).toBe(false);
  });

  it("is true for any one amount", () => {
    expect(hasSalary({ ...salary, asked: { min: null, max: 70_000 } })).toBe(true);
  });
});

describe("hasSalaryInput", () => {
  const blank = toApplicationFormValues().salary;

  it("is false for blank boxes, currency and period included", () => {
    expect(hasSalaryInput({ ...blank, currency: "CHF", period: "month" })).toBe(false);
    expect(hasSalaryInput({ ...blank, estimated: { min: " " as never, max: null } })).toBe(false);
  });

  it("is true for any box holding something, a number or text not yet valid", () => {
    expect(hasSalaryInput({ ...blank, asked: { min: null, max: 1 } })).toBe(true);
    expect(hasSalaryInput({ ...blank, advertised: { min: "60k" as never, max: null } })).toBe(true);
  });
});

describe("hasContactInput", () => {
  const blank = toApplicationFormValues().contact;

  it("is false while every field is blank", () => {
    expect(hasContactInput({ ...blank, role: "  " })).toBe(false);
  });

  it("is true for any one field with text", () => {
    expect(hasContactInput({ ...blank, phone: "+49" })).toBe(true);
  });
});
