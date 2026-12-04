import type { ApplicationJsonReading } from "@/domain/application/json";
import {
  type Application,
  type Contact,
  DEFAULT_CHANNEL,
  DEFAULT_CURRENCY,
  DEFAULT_SALARY_PERIOD,
  DEFAULT_STATUS,
  type SalaryRange,
} from "@/domain/application/model";
import type { CreateApplicationInput } from "@/domain/application/schema";
import { getStartOfLocalDay } from "@/lib/date";

const unknownRange: SalaryRange = { min: null, max: null };

// Text inputs hold "" for an unknown value; the schema turns it back into null.
const toText = (value: string | null) => value ?? "";

function toContactValues(contact: Contact | null): CreateApplicationInput["contact"] {
  return {
    name: toText(contact?.name ?? null),
    role: toText(contact?.role ?? null),
    email: toText(contact?.email ?? null),
    phone: toText(contact?.phone ?? null),
    url: toText(contact?.url ?? null),
  };
}

/** What the form starts with: blank for a new application, else its stored values. */
export function toApplicationFormValues(application?: Application): CreateApplicationInput {
  if (!application) {
    return {
      companyName: "",
      positionTitle: "",
      seniority: null,
      status: DEFAULT_STATUS,
      appliedAt: null,
      city: "",
      country: "",
      workMode: null,
      channel: DEFAULT_CHANNEL,
      source: "",
      sourceUrl: "",
      applicationUrl: "",
      notes: "",
      salary: {
        advertised: unknownRange,
        estimated: unknownRange,
        asked: unknownRange,
        currency: DEFAULT_CURRENCY,
        period: DEFAULT_SALARY_PERIOD,
      },
      contact: toContactValues(null),
    };
  }
  return {
    companyName: application.companyName,
    positionTitle: application.positionTitle,
    seniority: application.seniority,
    status: application.status,
    appliedAt: application.appliedAt,
    city: toText(application.city),
    country: toText(application.country),
    workMode: application.workMode,
    channel: application.channel,
    source: toText(application.source),
    sourceUrl: toText(application.sourceUrl),
    applicationUrl: toText(application.applicationUrl),
    notes: toText(application.notes),
    salary: {
      advertised: application.salary.advertised,
      estimated: application.salary.estimated,
      asked: application.salary.asked,
      currency: toText(application.salary.currency),
      period: application.salary.period,
    },
    contact: toContactValues(application.contact),
  };
}

/** Whether any part of the contact is known, so its section starts open. */
export function hasContact(contact: Contact): boolean {
  return Object.values(contact).some((value) => value !== null);
}

/** Whether any salary detail beyond the default currency and period is known. */
export function hasSalary({
  advertised,
  estimated,
  asked,
  period,
}: Application["salary"]): boolean {
  return (
    [advertised, estimated, asked].some(({ min, max }) => min !== null || max !== null) ||
    period !== DEFAULT_SALARY_PERIOD
  );
}

/**
 * A new form filled in from a JSON reading: each accepted value in its field,
 * everything else as a new form starts. A rejected currency leaves the field
 * empty rather than at the default. A day applied starts in this runtime's
 * time zone, as one picked in the form does.
 */
export function jsonReadingToFormValues({
  values,
  rejected,
}: ApplicationJsonReading): CreateApplicationInput {
  const blank = toApplicationFormValues();
  const { appliedAt, salary, contact, ...plain } = values;
  const filledSalary = { ...blank.salary, ...salary };
  if (rejected.some(({ field }) => field === "salary.currency")) {
    filledSalary.currency = "";
  }
  return {
    ...blank,
    ...plain,
    appliedAt: appliedAt === undefined ? null : getStartOfLocalDay(appliedAt),
    salary: filledSalary,
    contact: { ...blank.contact, ...contact },
  };
}
