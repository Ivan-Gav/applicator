import { z } from "zod";
import { cleanSource } from "@/domain/source/rules";
import { blankToNull } from "@/lib/blank-to-null";
import {
  applicationStatuses,
  channels,
  DEFAULT_CHANNEL,
  DEFAULT_CURRENCY,
  DEFAULT_SALARY_PERIOD,
  DEFAULT_STATUS,
  MAX_JOB_DESCRIPTION_LENGTH,
  MAX_NAME_LENGTH,
  MAX_SALARY_AMOUNT,
  salaryPeriods,
  seniorities,
  workModes,
} from "./model";
import { isAppliedDateRequired } from "./rules";

const optionalText = z.preprocess(blankToNull, z.string().trim().min(1).nullable());
const optionalUrl = z.preprocess(blankToNull, z.url({ protocol: /^https?$/ }).nullable());
const optionalEmail = z.preprocess(blankToNull, z.email().nullable());
// Kept exactly as given, leading and trailing whitespace included: markdown reads it.
const optionalMarkdown = z.preprocess(
  blankToNull,
  z.string().max(MAX_JOB_DESCRIPTION_LENGTH).nullable(),
);
const optionalSource = z.preprocess(blankToNull, z.string().transform(cleanSource).nullable());

// An instant. A day picked in a form becomes one in the browser, which alone
// knows the user's time zone.
const optionalInstant = z.date().nullable();

const amount = z.int().nonnegative().max(MAX_SALARY_AMOUNT).nullable().default(null);

export const salaryRangeSchema = z
  .object({ min: amount, max: amount })
  .refine((range) => range.min === null || range.max === null || range.min <= range.max, {
    path: ["min"],
  });

export const salarySchema = z.object({
  advertised: salaryRangeSchema.default({ min: null, max: null }),
  estimated: salaryRangeSchema.default({ min: null, max: null }),
  asked: salaryRangeSchema.default({ min: null, max: null }),
  currency: z.preprocess(
    blankToNull,
    z
      .string()
      .trim()
      .regex(/^[A-Za-z]{3}$/)
      .toUpperCase()
      .nullable()
      .default(DEFAULT_CURRENCY),
  ),
  period: z.enum(salaryPeriods).default(DEFAULT_SALARY_PERIOD),
});

export const contactSchema = z.object({
  name: optionalText.default(null),
  role: optionalText.default(null),
  email: optionalEmail.default(null),
  phone: optionalText.default(null),
  url: optionalUrl.default(null),
});

export const applicationStatusSchema = z.enum(applicationStatuses);

// Once created, status, appliedAt and lastContactAt change only through the
// transition rules.
const editableFields = {
  companyName: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  positionTitle: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  seniority: z.enum(seniorities).nullable(),
  city: optionalText,
  country: optionalText,
  workMode: z.enum(workModes).nullable(),
  channel: z.enum(channels),
  source: optionalSource,
  sourceUrl: optionalUrl,
  applicationUrl: optionalUrl,
  salary: salarySchema,
  contact: contactSchema,
  notes: optionalText,
  jobDescription: optionalMarkdown,
};

/** Every field of the form, checked one by one; see {@link createApplicationSchema}. */
export const applicationFieldsSchema = z.object({
  companyName: editableFields.companyName,
  positionTitle: editableFields.positionTitle,
  // Any status may start a record, as any status may follow any other.
  status: applicationStatusSchema.default(DEFAULT_STATUS),
  appliedAt: optionalInstant.default(null),
  seniority: editableFields.seniority.default(null),
  city: editableFields.city.default(null),
  country: editableFields.country.default(null),
  workMode: editableFields.workMode.default(null),
  channel: editableFields.channel.default(DEFAULT_CHANNEL),
  source: editableFields.source.default(null),
  sourceUrl: editableFields.sourceUrl.default(null),
  applicationUrl: editableFields.applicationUrl.default(null),
  salary: editableFields.salary.default({
    advertised: { min: null, max: null },
    estimated: { min: null, max: null },
    asked: { min: null, max: null },
    currency: DEFAULT_CURRENCY,
    period: DEFAULT_SALARY_PERIOD,
  }),
  contact: editableFields.contact.default({
    name: null,
    role: null,
    email: null,
    phone: null,
    url: null,
  }),
  notes: editableFields.notes.default(null),
  jobDescription: editableFields.jobDescription.default(null),
});

const appliedDateFields = applicationFieldsSchema.pick({ status: true, appliedAt: true });

/** A new application, its applied date given where isAppliedDateRequired() says so. */
export const createApplicationSchema = applicationFieldsSchema.refine(
  ({ status, appliedAt }) => appliedAt !== null || !isAppliedDateRequired(status),
  {
    path: ["appliedAt"],
    // Also when other fields are invalid, so that every problem is reported at once.
    when: ({ value }) => appliedDateFields.safeParse(value).success,
  },
);

// Must not derive from applicationFieldsSchema: its defaults would fill absent
// keys and reset every field the patch leaves out.
export const updateApplicationSchema = z
  .object(editableFields)
  .partial()
  .refine((patch) => Object.values(patch).some((value) => value !== undefined));

export const applicationIdSchema = z.uuid();

/** The most applications one call of an action on several takes; more are sent in batches. */
export const MAX_BULK_APPLICATIONS = 100;

/** The applications one action is applied to, each once. */
export const applicationIdsSchema = z
  .array(applicationIdSchema)
  .min(1)
  .max(MAX_BULK_APPLICATIONS)
  .transform((ids) => [...new Set(ids)]);

/** The versions to attach to an application, in the order they are listed, each once. */
export const attachedVersionIdsSchema = z
  .array(z.uuid())
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length);

// A move to `status`. It is dated when it is stored, never by the caller.
export const statusChangeSchema = z.object({
  status: applicationStatusSchema,
});

/**
 * A move of several applications to `status`. One already in it moves only
 * when another round is asked for (see isStatusChange).
 */
export const bulkStatusChangeSchema = statusChangeSchema.extend({
  isAnotherRound: z.boolean(),
});

export type CreateApplicationInput = z.input<typeof createApplicationSchema>;
export type CreateApplication = z.output<typeof createApplicationSchema>;
export type UpdateApplication = z.output<typeof updateApplicationSchema>;
export type StatusChange = z.output<typeof statusChangeSchema>;
export type BulkStatusChange = z.output<typeof bulkStatusChangeSchema>;

type SalaryPart = keyof z.output<typeof salarySchema>;

/**
 * A field the create or update input can be rejected on: a top-level field, or
 * one part of the salary block, so that a failure names the amount it concerns.
 */
export type ApplicationField =
  | keyof CreateApplicationInput
  | `salary.${SalaryPart}`
  // The attached versions, which travel beside the fields.
  | "attachments";

/** Returned by the create and update actions when the input is rejected. */
export type ApplicationRejection = { invalidFields: ApplicationField[] };

const topLevelFields = new Set<PropertyKey>(Object.keys(applicationFieldsSchema.shape));
const salaryParts = new Set<PropertyKey>(Object.keys(salarySchema.shape));

function toApplicationField([top, part]: readonly PropertyKey[]): ApplicationField | null {
  if (top === "salary" && salaryParts.has(part as PropertyKey)) {
    return `salary.${part as SalaryPart}`;
  }
  return topLevelFields.has(top as PropertyKey) ? (top as keyof CreateApplicationInput) : null;
}

/** The fields a failed parse of the create or update input complained about, each once. */
export function findInvalidApplicationFields(error: z.ZodError): ApplicationField[] {
  const fields = error.issues.map((issue) => toApplicationField(issue.path));
  return [...new Set(fields)].filter((field) => field !== null);
}
