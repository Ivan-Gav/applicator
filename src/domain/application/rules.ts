import { countWholeDaysBetween } from "@/lib/date";
import { normalizeForSearch } from "@/lib/normalize-for-search";
import {
  type Application,
  type ApplicationStatus,
  applicationStatuses,
  type SalaryRange,
  SalaryRangeKind,
  type SalaryRangeShape,
} from "./model";

// Where an application usually goes next. A suggestion only: any status may
// follow any other. `interview` repeats, one round each.
const likelyTransitions: Readonly<Record<ApplicationStatus, readonly ApplicationStatus[]>> = {
  draft: ["applied", "withdrawn"],
  applied: ["screening", "assignment", "interview", "rejected", "withdrawn"],
  screening: ["assignment", "interview", "rejected", "withdrawn"],
  assignment: ["interview", "offer", "rejected", "withdrawn"],
  interview: ["assignment", "interview", "offer", "rejected", "withdrawn"],
  offer: ["rejected", "withdrawn"],
  rejected: [],
  withdrawn: [],
};

/**
 * The applications to the company named `companyName`: names equal but for
 * case, accents, punctuation and spacing. "Initech GmbH" and "Initech" differ.
 */
export function findApplicationsToCompany<T extends Pick<Application, "companyName">>(
  applications: readonly T[],
  companyName: string,
): T[] {
  const wanted = normalizeForSearch(companyName);
  return applications.filter(
    (application) => normalizeForSearch(application.companyName) === wanted,
  );
}

// The application is over, for now: nothing is awaited from either side.
const closedStatuses: readonly ApplicationStatus[] = ["rejected", "withdrawn"];

/** Statuses in which an answer from the employer is awaited. */
export const waitingStatuses: readonly ApplicationStatus[] = [
  "applied",
  "screening",
  "assignment",
  "interview",
];

export function isLikelyTransition(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return likelyTransitions[from].includes(to);
}

/** The statuses {@link isLikelyTransition} expects after `from`, in process order. */
export function getLikelyNextStatuses(from: ApplicationStatus): readonly ApplicationStatus[] {
  return applicationStatuses.filter((to) => isLikelyTransition(from, to));
}

/** Every status not likely after `from`, in process order; `from` itself is not a move. */
export function getOtherNextStatuses(from: ApplicationStatus): readonly ApplicationStatus[] {
  return applicationStatuses.filter((to) => to !== from && !isLikelyTransition(from, to));
}

/** The statuses to offer as moves, the likely ones apart from the rest, each list in process order. */
export type NextStatuses = {
  likely: readonly ApplicationStatus[];
  other: readonly ApplicationStatus[];
};

/**
 * The moves to offer applications in the statuses `from`: while they share
 * one status, its likely moves and then the rest; otherwise every status, none
 * of them likely.
 */
export function groupNextStatuses(from: readonly ApplicationStatus[]): NextStatuses {
  const [first] = from;
  if (first !== undefined && from.every((status) => status === first)) {
    return { likely: getLikelyNextStatuses(first), other: getOtherNextStatuses(first) };
  }
  return { likely: [], other: applicationStatuses };
}

/**
 * Whether moving from `from` to `to` changes anything: a new status, or,
 * when asked for, another round of one that repeats.
 */
export function isStatusChange(
  from: ApplicationStatus,
  to: ApplicationStatus,
  { isAnotherRound }: { isAnotherRound: boolean },
): boolean {
  return from !== to || (isAnotherRound && isLikelyTransition(from, to));
}

/**
 * Whether choosing `to` for applications in the statuses `from` asks for
 * another round: they are all in `to` already, and it repeats.
 */
export function isAnotherRound(from: readonly ApplicationStatus[], to: ApplicationStatus): boolean {
  return from.length > 0 && from.every((status) => status === to) && isLikelyTransition(to, to);
}

export function isClosedStatus(status: ApplicationStatus): boolean {
  return closedStatuses.includes(status);
}

export function isWaitingStatus(status: ApplicationStatus): boolean {
  return waitingStatuses.includes(status);
}

/** Whether an answer is awaited: the status waits, and the application is not archived. */
export function isWaiting(application: Pick<Application, "status" | "archivedAt">): boolean {
  return application.archivedAt === null && isWaitingStatus(application.status);
}

/**
 * Whether an application in `status` must have an applied date. A draft was
 * not sent, and a draft may be withdrawn without ever being sent.
 */
export function isAppliedDateRequired(status: ApplicationStatus): boolean {
  return status !== "draft" && status !== "withdrawn";
}

/**
 * Moves an application to `to`, whatever its status. `at` is when the new
 * status was entered. A status change also counts as a contact, so
 * `lastContactAt` becomes `at` as well. A move to a status that requires an
 * applied date (see {@link isAppliedDateRequired}) sets a missing one to `at`;
 * a date already there stays.
 */
export function buildStatusTransition(
  application: Application,
  to: ApplicationStatus,
  at: Date,
): Application {
  return {
    ...application,
    status: to,
    statusChangedAt: at,
    appliedAt: application.appliedAt ?? (isAppliedDateRequired(to) ? at : null),
    lastContactAt: at,
  };
}

/** The fields {@link countDaysWithoutResponse} reads. */
export type WaitingFields = Pick<
  Application,
  "status" | "appliedAt" | "lastContactAt" | "archivedAt"
>;

/** `null` for an application that does not wait, and for one with neither a last contact nor an applied day. */
export function countDaysWithoutResponse(application: WaitingFields, now: Date): number | null {
  return isWaiting(application) ? countDaysSinceContact(application, now) : null;
}

/** Days since the last contact, or since applying without one; `null` with neither. Any status. */
export function countDaysSinceContact(
  application: Pick<Application, "appliedAt" | "lastContactAt">,
  now: Date,
): number | null {
  const since = application.lastContactAt ?? application.appliedAt;
  if (since === null) {
    return null;
  }

  return Math.max(0, countWholeDaysBetween(since, now));
}

export function getSalaryRangeShape({ min, max }: SalaryRange): SalaryRangeShape {
  if (min === null) {
    return max === null ? { kind: SalaryRangeKind.Unknown } : { kind: SalaryRangeKind.UpTo, max };
  }
  if (max === null) {
    return { kind: SalaryRangeKind.From, min };
  }
  return min === max
    ? { kind: SalaryRangeKind.Exact, amount: min }
    : { kind: SalaryRangeKind.Between, min, max };
}
