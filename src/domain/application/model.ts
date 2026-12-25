export const applicationStatuses = [
  "draft",
  "applied",
  "screening",
  // A take-home task. Its date is the status history's; the interview table holds conversations only.
  "assignment",
  "interview",
  "offer",
  "rejected",
  "withdrawn",
] as const;
export type ApplicationStatus = (typeof applicationStatuses)[number];
export const DEFAULT_STATUS: ApplicationStatus = "draft";

export const seniorities = ["junior", "mid", "senior", "lead"] as const;
export type Seniority = (typeof seniorities)[number];

export const workModes = ["on_site", "hybrid", "remote"] as const;
export type WorkMode = (typeof workModes)[number];

export const channels = ["direct", "agency", "referral"] as const;
export type Channel = (typeof channels)[number];
export const DEFAULT_CHANNEL: Channel = "direct";

export const salaryPeriods = ["year", "month", "day", "hour"] as const;
export type SalaryPeriod = (typeof salaryPeriods)[number];
export const DEFAULT_CURRENCY = "EUR";
export const DEFAULT_SALARY_PERIOD: SalaryPeriod = "year";

/** The largest salary amount the database column holds. */
export const MAX_SALARY_AMOUNT = 2 ** 31 - 1;

/** The longest company name or position title. */
export const MAX_NAME_LENGTH = 200;

/** The longest job description, in characters. */
export const MAX_JOB_DESCRIPTION_LENGTH = 50_000;

/**
 * Encoding convention, so that no extra flags are needed:
 *   exact figure  -> min = max
 *   range         -> both set
 *   "from 60k"    -> min set, max null
 *   "up to 80k"   -> min null, max set
 *   unknown       -> both null
 */
export type SalaryRange = {
  min: number | null;
  max: number | null;
};

// How a SalaryRange reads under the encoding above.
export const SalaryRangeKind = {
  Unknown: "unknown",
  Exact: "exact",
  Between: "between",
  From: "from",
  UpTo: "upTo",
} as const;
export type SalaryRangeKind = (typeof SalaryRangeKind)[keyof typeof SalaryRangeKind];

export type SalaryRangeShape =
  | { kind: typeof SalaryRangeKind.Unknown }
  | { kind: typeof SalaryRangeKind.Exact; amount: number }
  | { kind: typeof SalaryRangeKind.Between; min: number; max: number }
  | { kind: typeof SalaryRangeKind.From; min: number }
  | { kind: typeof SalaryRangeKind.UpTo; max: number };

export const salaryAmounts = ["advertised", "estimated", "asked"] as const;
export type SalaryAmount = (typeof salaryAmounts)[number];

export type Salary = {
  /** What the employer stated in the vacancy. */
  advertised: SalaryRange;
  /** An estimate for the role, from AI tools or experts. */
  estimated: SalaryRange;
  /** What was stated in the application. */
  asked: SalaryRange;
  currency: string | null;
  period: SalaryPeriod;
};

export const contactParts = ["name", "role", "email", "phone", "url"] as const;
export type ContactPart = (typeof contactParts)[number];

// One contact per application; every part may be unknown.
export type Contact = Record<ContactPart, string | null>;

export type Application = {
  id: string;
  companyName: string;
  positionTitle: string;
  seniority: Seniority | null;
  city: string | null;
  country: string | null;
  workMode: WorkMode | null;
  channel: Channel;
  source: string | null;
  sourceUrl: string | null;
  applicationUrl: string | null;
  status: ApplicationStatus;
  /** When the current status was entered. */
  statusChangedAt: Date;
  appliedAt: Date | null;
  lastContactAt: Date | null;
  salary: Salary;
  contact: Contact;
  notes: string | null;
  /** Markdown, as it was typed or pasted. */
  jobDescription: string | null;
  archivedAt: Date | null;
};

/** One entry of an application's status history. */
export type StatusEvent = {
  status: ApplicationStatus;
  occurredAt: Date;
};

/** An application with every status it has held, oldest first. */
export type ApplicationWithHistory = {
  application: Application;
  history: StatusEvent[];
};

// Why a status change was refused.
export const StatusChangeFailure = {
  // The request does not describe a status change.
  Invalid: "invalid",
  // The application is gone, or its status changed since it was read.
  Outdated: "outdated",
} as const;
export type StatusChangeFailure = (typeof StatusChangeFailure)[keyof typeof StatusChangeFailure];

/** What one action on several applications came to; any other application asked for was not done. */
export type BulkOutcome = {
  succeededIds: string[];
};

/**
 * A document attached to an application, naming the version that was sent.
 * Stored as given: a newer version of the document leaves it as it is.
 */
export type AttachedVersion = {
  documentId: string;
  versionId: string;
};

/** A document version attached to an application, with that application. */
export type DocumentUse = AttachedVersion & {
  application: Application;
};
