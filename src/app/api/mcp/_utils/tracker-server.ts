import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { type ApplicationJson, readApplicationObject } from "@/domain/application/json";
import { matchesCompany } from "@/domain/application/list";
import {
  type Application,
  applicationStatuses,
  channels,
  salaryPeriods,
  seniorities,
  workModes,
} from "@/domain/application/model";
import type { ApplicationRepository } from "@/domain/application/repository";
import { applicationsToCompany } from "@/domain/application/rules";
import {
  applicationIdSchema,
  createApplicationSchema,
  invalidApplicationFields,
} from "@/domain/application/schema";
import { DocumentSort, sortDocuments } from "@/domain/document/list";
import { documentTypes } from "@/domain/document/model";
import type { DocumentRepository } from "@/domain/document/repository";
import { dayInZone } from "@/lib/calendar-day";
import { startOfDayIn } from "@/lib/date";
import { SortDirection } from "@/lib/sort-direction";
import packageJson from "../../../../../package.json" with { type: "json" };
import { applicationRecord, documentRecord, fullApplicationRecord } from "./records";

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

const quoted = (values: readonly string[]) => values.map((value) => `"${value}"`).join(", ");

// The JSON format, field by field. Listed for the assistant only: what is
// valid is decided by readApplicationObject() and createApplicationSchema.
const formatFields = {
  companyName: "The employer's name, up to 200 characters. Required.",
  positionTitle: "The job title as advertised, up to 200 characters. Required.",
  seniority: `One of ${quoted(seniorities)}.`,
  status: `One of ${quoted(applicationStatuses)}; "draft" (not applied yet) when left out. "assignment" is a take-home task.`,
  appliedAt: 'The day the application was sent, as "YYYY-MM-DD". Leave out if not sent yet.',
  city: 'Any city name, e.g. "Munich".',
  country: 'Any country name, e.g. "Germany".',
  workMode: `One of ${quoted(workModes)}.`,
  channel: `How the application is sent: one of ${quoted(channels)}; "direct" when left out.`,
  source: 'Where the vacancy was found, e.g. "LinkedIn".',
  sourceUrl: "The vacancy's web address, http:// or https://.",
  applicationUrl: "Where to apply, http:// or https://.",
  notes: "Free text.",
  salary:
    'An object: "advertised" (what the vacancy states), "estimated" and "asked" (what the ' +
    'application asks for) are ranges { "min": whole number, "max": whole number }, either ' +
    'end left out when unknown, min no higher than max; "currency" is a three-letter ISO 4217 ' +
    `code, "EUR" when left out; "period" is one of ${quoted(salaryPeriods)}, "year" when left out.`,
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
    "The application's fields in Applicator's JSON format. Every field but companyName and " +
      "positionTitle is optional: leave out what is unknown, never write placeholders.",
  );

const instructions =
  "Applicator is the owner's job application tracker. Before writing an application, look up " +
  `the company with ${ToolName.ListApplications}: it may have been applied to before. ` +
  `${ToolName.ListDocuments} shows which CVs and letters exist, so they need not be written ` +
  "from scratch. Days are YYYY-MM-DD in the owner's time zone. Applications are read and " +
  `created in one shape; ${ToolName.CreateApplication} takes the "application" object the ` +
  "other tools return.";

function json(value: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value) }] };
}

function refused(value: unknown): CallToolResult {
  return { ...json(value), isError: true };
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
    { instructions },
  );
  const day = dayInZone(timeZone);
  const record = (application: Application) => applicationRecord(application, day);

  async function allApplications() {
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
      const all = await allApplications();
      const shown = company === undefined ? all : all.filter((one) => matchesCompany(one, company));
      return json(shown.map(record));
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
        return refused({ error: `There is no application with the id ${id}.` });
      }
      const [history, attached, allDocuments] = await Promise.all([
        applications.statusHistory(userId, id),
        applications.attachedVersions(userId, id),
        documents.list(userId),
      ]);
      return json(fullApplicationRecord(application, history, attached, allDocuments, day));
    },
  );

  server.registerTool(
    ToolName.ListDocuments,
    {
      title: "Documents",
      description:
        `Every document (CVs, cover letters, certificates, ...) with its versions, newest ` +
        `first; the first version is the current one. Types: ${quoted(documentTypes)}. ` +
        "File contents are not returned.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const all = await documents.list(userId);
      return json(
        sortDocuments(all, DocumentSort.Type, SortDirection.Ascending).map((document) =>
          documentRecord(document, day),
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
        appliedAt: values.appliedAt === undefined ? null : startOfDayIn(values.appliedAt, timeZone),
      });
      if (!parsed.success || rejected.length > 0 || unknownKeys.length > 0) {
        return refused({
          refusal: CreateRefusal.Invalid,
          invalidFields: parsed.success ? [] : invalidApplicationFields(parsed.error),
          rejectedValues: rejected,
          unknownKeys,
        });
      }
      const existing = applicationsToCompany(await allApplications(), parsed.data.companyName);
      if (existing.length > 0) {
        return refused({
          refusal: CreateRefusal.Duplicate,
          existing: existing.map(record),
        });
      }
      return json(record(await applications.create(userId, parsed.data)));
    },
  );

  return server;
}
