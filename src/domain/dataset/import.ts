import { z } from "zod";
import { readApplicationObject } from "@/domain/application/json";
import {
  type ApplicationStatus,
  type ApplicationWithHistory,
  applicationStatuses,
  DEFAULT_STATUS,
} from "@/domain/application/model";
import { isAppliedDateRequired } from "@/domain/application/rules";
import {
  type ApplicationField,
  applicationFieldsSchema,
  applicationStatusSchema,
  createApplicationSchema,
  findInvalidApplicationFields,
} from "@/domain/application/schema";
import { MS_PER_DAY } from "@/lib/calendar-day";
import type { DatasetApplication, DatasetStatusStep } from "./model";

/**
 * Days after the first step at which a current status the history does not
 * reach is dated: the owner's estimate of how long an answer took.
 */
export const UNDATED_STATUS_DAYS_AFTER_FIRST_STEP = 14;

// Why a record of an import file was refused.
export const ImportProblemKind = {
  NotAnObject: "not_an_object",
  // A value that does not fit its field, kept as it arrived.
  RejectedValue: "rejected_value",
  UnknownKey: "unknown_key",
  // The domain schema refused the field once every value was read.
  InvalidField: "invalid_field",
  HistoryNotOldestFirst: "history_not_oldest_first",
} as const;

export type ImportProblem =
  | { kind: typeof ImportProblemKind.NotAnObject }
  | { kind: typeof ImportProblemKind.RejectedValue; field: string; value: unknown }
  | { kind: typeof ImportProblemKind.UnknownKey; key: string }
  | { kind: typeof ImportProblemKind.InvalidField; field: ApplicationField }
  | { kind: typeof ImportProblemKind.HistoryNotOldestFirst };

export type ImportReading =
  | {
      isOk: true;
      application: DatasetApplication;
      /** The current status was dated by {@link UNDATED_STATUS_DAYS_AFTER_FIRST_STEP}. */
      isCurrentStatusUndated: boolean;
    }
  | { isOk: false; problems: ImportProblem[] };

const HISTORY_KEY = "statusHistory";

// ISO 8601 in UTC, as the import file promises.
const statusStepSchema = z.object({
  status: applicationStatusSchema,
  at: z.iso.datetime().transform((text) => new Date(text)),
});

// A dataset application's fields: its status and applied date follow from its history.
const datasetFieldsSchema = applicationFieldsSchema.omit({ status: true, appliedAt: true });

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOldestFirst(steps: readonly DatasetStatusStep[]): boolean {
  return steps.every((step, index) => index === 0 || steps[index - 1]!.at <= step.at);
}

/** Whether the history has steps and the last of them is not the current status. */
export function isCurrentStatusUndated(
  history: readonly DatasetStatusStep[],
  status: ApplicationStatus,
): boolean {
  const last = history.at(-1);
  return last !== undefined && last.status !== status;
}

/**
 * The status steps an imported application is written with, oldest first.
 * An empty history becomes the current status, reached at `now`. A current
 * status the history does not end with is added after it, dated
 * {@link UNDATED_STATUS_DAYS_AFTER_FIRST_STEP} days after the first step.
 */
export function toStatusSteps(
  history: readonly DatasetStatusStep[],
  status: ApplicationStatus,
  now: Date,
): DatasetStatusStep[] {
  const [first] = history;
  if (first === undefined) {
    return [{ status, at: now }];
  }
  if (!isCurrentStatusUndated(history, status)) {
    return [...history];
  }
  const at = new Date(first.at.getTime() + UNDATED_STATUS_DAYS_AFTER_FIRST_STEP * MS_PER_DAY);
  return [...history, { status, at }];
}

function readStatusHistory(value: unknown, problems: ImportProblem[]): DatasetStatusStep[] | null {
  if (!Array.isArray(value)) {
    problems.push({ kind: ImportProblemKind.RejectedValue, field: HISTORY_KEY, value });
    return null;
  }
  const steps: DatasetStatusStep[] = [];
  value.forEach((given: unknown, index) => {
    const parsed = statusStepSchema.safeParse(given);
    if (parsed.success) {
      steps.push(parsed.data);
      return;
    }
    const fields = new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? "")));
    for (const field of fields) {
      problems.push({
        kind: ImportProblemKind.RejectedValue,
        field: field === "" ? `${HISTORY_KEY}[${index}]` : `${HISTORY_KEY}[${index}].${field}`,
        value: field === "" || !isJsonObject(given) ? given : given[field],
      });
    }
  });
  return steps.length === value.length ? steps : null;
}

/**
 * Reads one record of an import file: an application in the JSON format
 * (docs/application-json.md) with its `statusHistory`. Its fields are read
 * by readApplicationObject() and checked by createApplicationSchema, with
 * the status and applied date of the first step, as importDataset() writes
 * them. Every problem the record has is returned at once.
 */
export function readImportedApplication(record: unknown, now: Date): ImportReading {
  if (!isJsonObject(record)) {
    return { isOk: false, problems: [{ kind: ImportProblemKind.NotAnObject }] };
  }
  const { [HISTORY_KEY]: history, ...fields } = record;
  const { values, rejected, unknownKeys } = readApplicationObject(fields);
  const problems: ImportProblem[] = [
    ...rejected.map(({ field, value }) => ({
      kind: ImportProblemKind.RejectedValue,
      field,
      value,
    })),
    ...unknownKeys.map((key) => ({ kind: ImportProblemKind.UnknownKey, key })),
  ];

  const status = values.status ?? DEFAULT_STATUS;
  const recorded = readStatusHistory(history, problems);
  const steps = recorded === null ? null : toStatusSteps(recorded, status, now);
  if (steps !== null && !isOldestFirst(steps)) {
    problems.push({ kind: ImportProblemKind.HistoryNotOldestFirst });
  }

  const [first] = steps ?? [];
  const parsed = createApplicationSchema.safeParse({
    ...values,
    status: first?.status ?? DEFAULT_STATUS,
    appliedAt: first && isAppliedDateRequired(first.status) ? first.at : null,
  });
  if (!parsed.success) {
    for (const field of findInvalidApplicationFields(parsed.error)) {
      problems.push({ kind: ImportProblemKind.InvalidField, field });
    }
  }

  if (!parsed.success || steps === null || problems.length > 0) {
    return { isOk: false, problems };
  }
  return {
    isOk: true,
    application: {
      fields: datasetFieldsSchema.parse(parsed.data),
      history: steps,
      archivedAt: null,
      attachments: [],
    },
    isCurrentStatusUndated: recorded !== null && isCurrentStatusUndated(recorded, status),
  };
}

/** What an account holds after an import, for a person to look over. */
export type ImportSummary = {
  countByStatus: Record<ApplicationStatus, number>;
  /** The earliest and latest applied date; null without any. */
  appliedRange: { first: Date; last: Date } | null;
  /** Applications that have reached a status other than draft and applied. */
  movedPastAppliedCount: number;
};

/** Summarises the applications with their status history, archived ones included. */
export function summarizeImport(applications: readonly ApplicationWithHistory[]): ImportSummary {
  const countByStatus = Object.fromEntries(
    applicationStatuses.map((status) => [status, 0]),
  ) as Record<ApplicationStatus, number>;
  let movedPastAppliedCount = 0;
  for (const { application, history } of applications) {
    countByStatus[application.status] += 1;
    if (history.some((event) => event.status !== "draft" && event.status !== "applied")) {
      movedPastAppliedCount += 1;
    }
  }
  const appliedTimes = applications.flatMap(({ application }) =>
    application.appliedAt === null ? [] : [application.appliedAt.getTime()],
  );
  const appliedRange =
    appliedTimes.length === 0
      ? null
      : { first: new Date(Math.min(...appliedTimes)), last: new Date(Math.max(...appliedTimes)) };
  return { countByStatus, appliedRange, movedPastAppliedCount };
}
