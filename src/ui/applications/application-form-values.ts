import type { ApplicationJsonReading } from "@/domain/application/json";
import {
  type Application,
  type Contact,
  contactParts,
  DEFAULT_CHANNEL,
  DEFAULT_CURRENCY,
  DEFAULT_SALARY_PERIOD,
  DEFAULT_STATUS,
  type SalaryRange,
  salaryAmounts,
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
      jobDescription: "",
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
    jobDescription: toText(application.jobDescription),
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

/** Whether any salary amount is known; currency and period say nothing alone. */
export function hasSalary(salary: Application["salary"]): boolean {
  return salaryAmounts.some((amount) => salary[amount].min !== null || salary[amount].max !== null);
}

// A form value holds something unless it is absent or blank text.
function isFilled(value: unknown): boolean {
  return (
    value !== null && value !== undefined && !(typeof value === "string" && value.trim() === "")
  );
}

/** Whether the salary boxes of the form hold any amount, valid or not. */
export function hasSalaryInput(salary: CreateApplicationInput["salary"]): boolean {
  return salaryAmounts.some(
    (amount) => isFilled(salary?.[amount]?.min) || isFilled(salary?.[amount]?.max),
  );
}

/** Whether any contact field of the form holds text. */
export function hasContactInput(contact: CreateApplicationInput["contact"]): boolean {
  return contactParts.some((part) => isFilled(contact?.[part]));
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
