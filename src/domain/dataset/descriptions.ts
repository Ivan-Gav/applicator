import { z } from "zod";
import type { ApplicationRepository } from "@/domain/application/repository";
import {
  applicationIdSchema,
  type UpdateApplication,
  updateApplicationSchema,
} from "@/domain/application/schema";
import { blankToNull } from "@/lib/blank-to-null";

// What came of collecting one job description.
export const CollectionResult = {
  Collected: "collected",
  Gone: "gone",
  Blocked: "blocked",
  Empty: "empty",
} as const;
export type CollectionResult = (typeof CollectionResult)[keyof typeof CollectionResult];

// Why an entry of a descriptions file was refused.
export const DescriptionProblemKind = {
  // Not an object, or an id, result or markdown of the wrong form.
  Malformed: "malformed",
  RepeatedId: "repeated_id",
  UnknownApplication: "unknown_application",
  MissingText: "missing_text",
  UnexpectedText: "unexpected_text",
  TooLong: "too_long",
  // A NUL character or half of a surrogate pair: JSON can carry them, storage refuses them.
  UnstorableText: "unstorable_text",
} as const;
export type DescriptionProblemKind =
  (typeof DescriptionProblemKind)[keyof typeof DescriptionProblemKind];

/** `index` is the entry's place in the file, counted from 0. */
export type DescriptionProblem = { index: number; kind: DescriptionProblemKind };

export type DescriptionWrite = {
  applicationId: string;
  patch: UpdateApplication;
  /** The application already has a description, which this one replaces. */
  isReplacement: boolean;
};

export type DescriptionPlan = {
  writes: DescriptionWrite[];
  /** Entries left alone, by result. */
  skippedCountByResult: Record<Exclude<CollectionResult, "collected">, number>;
};

export type DescriptionCheck =
  | { isOk: true; plan: DescriptionPlan }
  | { isOk: false; problems: DescriptionProblem[] };

const entrySchema = z.object({
  id: applicationIdSchema,
  result: z.enum(CollectionResult),
  markdown: z.string().nullable(),
});

function isStorableText(text: string): boolean {
  return !text.includes("\0") && text.isWellFormed();
}

/**
 * Checks every entry of a descriptions file against the user's applications
 * and returns what loading it would write, or every problem found. Writes nothing.
 */
export async function planDescriptions(
  applications: ApplicationRepository,
  userId: string,
  entries: readonly unknown[],
): Promise<DescriptionCheck> {
  const problems: DescriptionProblem[] = [];
  const plan: DescriptionPlan = {
    writes: [],
    skippedCountByResult: { gone: 0, blocked: 0, empty: 0 },
  };
  const seenIds = new Set<string>();

  for (const [index, given] of entries.entries()) {
    const entry = entrySchema.safeParse(given);
    if (!entry.success) {
      problems.push({ index, kind: DescriptionProblemKind.Malformed });
      continue;
    }
    const { id, result, markdown } = entry.data;
    if (seenIds.has(id)) {
      problems.push({ index, kind: DescriptionProblemKind.RepeatedId });
    }
    seenIds.add(id);

    const application = await applications.find(userId, id);
    if (application === null) {
      problems.push({ index, kind: DescriptionProblemKind.UnknownApplication });
    }

    if (result !== CollectionResult.Collected) {
      if (blankToNull(markdown) !== null) {
        problems.push({ index, kind: DescriptionProblemKind.UnexpectedText });
      }
      plan.skippedCountByResult[result] += 1;
      continue;
    }

    const patch = updateApplicationSchema.safeParse({ jobDescription: markdown });
    if (!patch.success) {
      // Length is all the schema refuses in a string.
      problems.push({ index, kind: DescriptionProblemKind.TooLong });
    } else if (patch.data.jobDescription === null) {
      problems.push({ index, kind: DescriptionProblemKind.MissingText });
    } else if (markdown !== null && !isStorableText(markdown)) {
      problems.push({ index, kind: DescriptionProblemKind.UnstorableText });
    } else if (application !== null) {
      plan.writes.push({
        applicationId: id,
        patch: patch.data,
        isReplacement: application.jobDescription !== null,
      });
    }
  }

  return problems.length > 0 ? { isOk: false, problems } : { isOk: true, plan };
}

export type DescriptionOutcome = {
  written: DescriptionWrite[];
  /** What stopped the run before the last write; null when all were written. */
  error: Error | null;
};

/** Writes the planned descriptions one by one, stopping at the first that fails. */
export async function writeDescriptions(
  applications: ApplicationRepository,
  userId: string,
  writes: readonly DescriptionWrite[],
): Promise<DescriptionOutcome> {
  const written: DescriptionWrite[] = [];
  for (const write of writes) {
    const { applicationId, patch } = write;
    try {
      if ((await applications.update(userId, applicationId, patch)) === null) {
        throw new Error("The application no longer exists");
      }
    } catch (cause) {
      return { written, error: new Error(`Application ${applicationId} failed`, { cause }) };
    }
    written.push(write);
  }
  return { written, error: null };
}
