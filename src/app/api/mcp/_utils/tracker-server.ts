import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { type ApplicationJson, readApplicationObject } from "@/domain/application/json";
import { matchesCompany } from "@/domain/application/list";
import {
  type Application,
  applicationStatuses,
  channels,
  DEFAULT_CHANNEL,
  DEFAULT_CURRENCY,
  DEFAULT_SALARY_PERIOD,
  DEFAULT_STATUS,
  MAX_NAME_LENGTH,
  salaryPeriods,
  seniorities,
  workModes,
} from "@/domain/application/model";
import type { ApplicationRepository } from "@/domain/application/repository";
import { findApplicationsToCompany } from "@/domain/application/rules";
import {
  applicationIdSchema,
  createApplicationSchema,
  findInvalidApplicationFields,
} from "@/domain/application/schema";
import { DocumentSort, sortDocuments } from "@/domain/document/list";
import { documentTypes } from "@/domain/document/model";
import type { DocumentRepository } from "@/domain/document/repository";
import { getDayInZone } from "@/lib/calendar-day";
import { getStartOfDayIn } from "@/lib/date";
import { SortDirection } from "@/lib/sort-direction";
import packageJson from "../../../../../package.json" with { type: "json" };
import { toApplicationRecord, toDocumentRecord, toFullApplicationRecord } from "./records";

export const ToolName = {
  ListApplications: "list_applications",
  GetApplication: "get_application",
  ListDocuments: "list_documents",
  CreateApplication: "create_application",
} as const;

// Why create_application stored nothing.
export const CreateRefusal = {
  // The application does not pass the tracker's validation.
  Invalid: "invalid",
  // The owner has applied to this company already.
  Duplicate: "duplicate",
} as const;
export type CreateRefusal = (typeof CreateRefusal)[keyof typeof CreateRefusal];

export type TrackerServerOptions = {
  userId: string;
  /** The owner's IANA zone, in which days are read and written. */
  timeZone: string;
  applications: ApplicationRepository;
  documents: DocumentRepository;
};

const quoteValues = (values: readonly string[]) => values.map((value) => `"${value}"`).join(", ");

// The JSON format, field by field. Listed for the assistant only: what is
// valid is decided by readApplicationObject() and createApplicationSchema.
const formatFields = {
  companyName: `The employer's name, up to ${MAX_NAME_LENGTH} characters. Required.`,
  positionTitle: `The job title as advertised, up to ${MAX_NAME_LENGTH} characters. Required.`,
  seniority: `One of ${quoteValues(seniorities)}.`,
  status: `One of ${quoteValues(applicationStatuses)}; "${DEFAULT_STATUS}" (not applied yet) when left out. "assignment" is a take-home task.`,
  appliedAt:
    'The day the application was sent, as "YYYY-MM-DD". Required unless the status is "draft" or "withdrawn".',
  city: 'Any city name, e.g. "Munich".',
  country: 'Any country name, e.g. "Germany".',
  workMode: `One of ${quoteValues(workModes)}.`,
  channel: `How the application is sent: one of ${quoteValues(channels)}; "${DEFAULT_CHANNEL}" when left out.`,
  source: 'Where the vacancy was found, e.g. "LinkedIn".',
  sourceUrl: "The vacancy's web address, http:// or https://.",
  applicationUrl: "Where to apply, http:// or https://.",
  notes: "Free text.",
  salary:
    'An object: "advertised" (what the vacancy states), "estimated" and "asked" (what the ' +
    'application asks for) are ranges { "min": whole number, "max": whole number }, either ' +
    'end left out when unknown, min no higher than max; "currency" is a three-letter ISO 4217 ' +
    `code, "${DEFAULT_CURRENCY}" when left out; "period" is one of ${quoteValues(salaryPeriods)}, "${DEFAULT_SALARY_PERIOD}" when left out.`,
  contact:
    'One person: an object with any of "name", "role", "email", "phone", "url" (http:// or https://), all strings.',
} satisfies Record<keyof ApplicationJson, string>;

const applicationInput = z
  .looseObject(
    Object.fromEntries(
      Object.entries(formatFields).map(([field, description]) => [
        field,
        z.unknown().optional().describe(description),
      ]),
    ),
  )
  .describe(
    "The application's fields in Applicator's JSON format. companyName and positionTitle are " +
      "required, and so is appliedAt unless the status is draft or withdrawn; every other field is optional: " +
      "leave out what is unknown, never write placeholders.",
  );

const INSTRUCTIONS =
  "Applicator is the owner's job application tracker. Before writing an application, look up " +
  `the company with ${ToolName.ListApplications}: it may have been applied to before. ` +
  `${ToolName.ListDocuments} shows which CVs and letters exist, so they need not be written ` +
  "from scratch. Days are YYYY-MM-DD in the owner's time zone. Applications are read and " +
  `created in one shape; ${ToolName.CreateApplication} takes the "application" object the ` +
  "other tools return.";

function toJsonResult(value: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value) }] };
}

function toRefusedResult(value: unknown): CallToolResult {
  return { ...toJsonResult(value), isError: true };
}

/** The tracker's tools, acting on `userId`'s data only; none changes or deletes anything stored. */
export function createTrackerServer({
  userId,
  timeZone,
  applications,
  documents,
}: TrackerServerOptions): McpServer {
  const server = new McpServer(
    { name: packageJson.name, version: packageJson.version },
    { instructions: INSTRUCTIONS },
  );
  const day = getDayInZone(timeZone);
  const toRecord = (application: Application) => toApplicationRecord(application, day);

  async function listAllApplications() {
    const withHistory = await applications.listWithStatusHistory(userId);
    return withHistory.map(({ application }) => application);
  }

  server.registerTool(
    ToolName.ListApplications,
    {
      title: "Applications",
      description:
        "Every application, archived ones included, most recently created first. Unknown " +
        "fields are left out; an archivedAt day marks an archived one.",
      inputSchema: {
        company: z
          .string()
          .optional()
          .describe(
            "Only applications whose company name contains this, ignoring case, accents and punctuation.",
          ),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ company }) => {
      const all = await listAllApplications();
      const shown = company === undefined ? all : all.filter((one) => matchesCompany(one, company));
      return toJsonResult(shown.map(toRecord));
    },
  );

  server.registerTool(
    ToolName.GetApplication,
    {
      title: "One application",
      description:
        "One application whole: every field, its status history (oldest first) and the " +
        "document versions sent with it.",
      inputSchema: { id: applicationIdSchema.describe("The application's id.") },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      const application = await applications.find(userId, id);
      if (!application) {
        return toRefusedResult({ error: `There is no application with the id ${id}.` });
      }
      const [history, attached, allDocuments] = await Promise.all([
        applications.listStatusHistory(userId, id),
        applications.listAttachedVersions(userId, id),
        documents.list(userId),
      ]);
      return toJsonResult(
        toFullApplicationRecord(application, history, attached, allDocuments, day),
      );
    },
  );

  server.registerTool(
    ToolName.ListDocuments,
    {
      title: "Documents",
      description:
        `Every document (CVs, cover letters, certificates, ...) with its versions, newest ` +
        `first; the first version is the current one. Types: ${quoteValues(documentTypes)}. ` +
        "File contents are not returned.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const all = await documents.list(userId);
      return toJsonResult(
        sortDocuments(all, DocumentSort.Type, SortDirection.Ascending).map((document) =>
          toDocumentRecord(document, day),
        ),
      );
    },
  );

  server.registerTool(
    ToolName.CreateApplication,
    {
      title: "Create an application",
      description:
        "Records a new application with these fields; documents are not attached. Stores " +
        `nothing and says why when the fields are not valid ("${CreateRefusal.Invalid}"), or ` +
        `when an application to the same company exists ("${CreateRefusal.Duplicate}", ` +
        "with those applications): company names count as the same when they differ only in " +
        "case, accents, punctuation and spacing. Returns the stored application.",
      inputSchema: { application: applicationInput },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ application: given }) => {
      const { values, rejected, unknownKeys } = readApplicationObject(given);
      const parsed = createApplicationSchema.safeParse({
        ...values,
        appliedAt:
          values.appliedAt === undefined ? null : getStartOfDayIn(values.appliedAt, timeZone),
      });
      if (!parsed.success || rejected.length > 0 || unknownKeys.length > 0) {
        return toRefusedResult({
          refusal: CreateRefusal.Invalid,
          invalidFields: parsed.success ? [] : findInvalidApplicationFields(parsed.error),
          rejectedValues: rejected,
          unknownKeys,
        });
      }
      const existing = findApplicationsToCompany(
        await listAllApplications(),
        parsed.data.companyName,
      );
      if (existing.length > 0) {
        return toRefusedResult({
          refusal: CreateRefusal.Duplicate,
          existing: existing.map(toRecord),
        });
      }
      return toJsonResult(toRecord(await applications.create(userId, parsed.data)));
    },
  );

  return server;
}
