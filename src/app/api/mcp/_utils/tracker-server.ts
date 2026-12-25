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
  MAX_JOB_DESCRIPTION_LENGTH,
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
import { documentFormats, MAX_DOCUMENT_FILE_BYTES } from "@/domain/document/format";
import {
  type DocumentDetails,
  documentLanguages,
  documentTypes,
  MAX_DOCUMENT_TITLE_LENGTH,
  type UploadPermission,
} from "@/domain/document/model";
import type { DocumentRepository } from "@/domain/document/repository";
import { documentFormField, documentIdSchema, documentTitleSchema } from "@/domain/document/schema";
import { getDayInZone } from "@/lib/calendar-day";
import { getStartOfDayIn } from "@/lib/date";
import { formatFileSize } from "@/lib/file-size";
import { SortDirection } from "@/lib/sort-direction";
import { takePageAfter } from "@/lib/take-page-after";
import packageJson from "../../../../../package.json" with { type: "json" };
import {
  toApplicationRecord,
  toDocumentRecord,
  toFullApplicationRecord,
  toSentDocumentRecords,
} from "./records";

export const ToolName = {
  ListApplications: "list_applications",
  GetApplication: "get_application",
  ListDocuments: "list_documents",
  CreateApplication: "create_application",
  RequestDocumentUpload: "request_document_upload",
  AttachDocument: "attach_document",
} as const;

// Why create_application stored nothing.
export const CreateRefusal = {
  // The application does not pass the tracker's validation.
  Invalid: "invalid",
  // The owner has applied to this company already.
  Duplicate: "duplicate",
} as const;
export type CreateRefusal = (typeof CreateRefusal)[keyof typeof CreateRefusal];

// Why attach_document attached nothing.
export const AttachRefusal = {
  UnknownApplication: "unknown_application",
  UnknownVersion: "unknown_version",
  // Another version of the same document is attached.
  OtherVersionAttached: "other_version_attached",
} as const;
export type AttachRefusal = (typeof AttachRefusal)[keyof typeof AttachRefusal];

export type TrackerServerOptions = {
  userId: string;
  /** The owner's IANA zone, in which days are read and written. */
  timeZone: string;
  applications: ApplicationRepository;
  documents: DocumentRepository;
  /** Where a file is posted with the token of an upload permission. */
  uploadUrl: string;
  issueUploadPermission: (details: DocumentDetails) => Promise<UploadPermission>;
};

/** The most applications list_applications returns in one answer. */
export const APPLICATIONS_PER_PAGE = 50;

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
  jobDescription:
    `The vacancy's text as markdown, up to ${MAX_JOB_DESCRIPTION_LENGTH} characters, stored ` +
    `exactly as sent. Only ${ToolName.GetApplication} returns it.`,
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
  `other tools return; only ${ToolName.GetApplication} includes the job description. ` +
  "To send documents with an application: record it with " +
  `${ToolName.CreateApplication}; for a file not in the tracker yet, ask for permission with ` +
  `${ToolName.RequestDocumentUpload} and post the file over HTTP, which returns its versionId; ` +
  `then attach each version sent, new or already stored, with ${ToolName.AttachDocument}. ` +
  "Uploading attaches nothing by itself.";

function toJsonResult(value: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value) }] };
}

function toRefusedResult(value: unknown): CallToolResult {
  return { ...toJsonResult(value), isError: true };
}

/**
 * The tracker's tools, acting on `userId`'s data only. They add; none changes or
 * deletes what is stored.
 */
export function createTrackerServer({
  userId,
  timeZone,
  applications,
  documents,
  uploadUrl,
  issueUploadPermission,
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
        "Applications, archived ones included, most recently created first, at most " +
        `${APPLICATIONS_PER_PAGE} in one answer. Returns "total", how many there are in all ` +
        '(with a company filter, how many match it), "applications", and "nextCursor" when ' +
        'more follow: call again with it as "cursor", and the same company filter, for the ' +
        "next ones. Unknown fields are left out; an archivedAt day marks an archived one. " +
        `The job description is never included; ${ToolName.GetApplication} returns it.`,
      inputSchema: {
        company: z
          .string()
          .optional()
          .describe(
            "Only applications whose company name contains this, ignoring case, accents and punctuation.",
          ),
        cursor: z
          .string()
          .optional()
          .describe(
            'The "nextCursor" of the previous answer; left out, the list starts at the newest.',
          ),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ company, cursor }) => {
      const all = await listAllApplications();
      const matching =
        company === undefined ? all : all.filter((one) => matchesCompany(one, company));
      const page = takePageAfter(matching, cursor, APPLICATIONS_PER_PAGE);
      if (!page) {
        return toRefusedResult({
          error:
            "The cursor names no application listed with this company filter: start again without a cursor.",
        });
      }
      const lastShown = page.items.at(-1);
      return toJsonResult({
        total: matching.length,
        applications: page.items.map(toRecord),
        ...(page.hasMore && lastShown ? { nextCursor: lastShown.id } : {}),
      });
    },
  );

  server.registerTool(
    ToolName.GetApplication,
    {
      title: "One application",
      description:
        "One application whole: every field, its job description included, its status " +
        "history (oldest first) and the document versions sent with it.",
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
        `Records a new application with these fields; attach documents with ${ToolName.AttachDocument}. Stores ` +
        `nothing and says why when the fields are not valid ("${CreateRefusal.Invalid}"), or ` +
        `when an application to the same company exists ("${CreateRefusal.Duplicate}", ` +
        "with those applications): company names count as the same when they differ only in " +
        "case, accents, punctuation and spacing. Returns the stored application as " +
        `${ToolName.ListApplications} shows it, without the job description.`,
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

  server.registerTool(
    ToolName.RequestDocumentUpload,
    {
      title: "Ask for permission to upload a document",
      description:
        "Permission to upload one file as a new document, such as a cover letter. Returns a " +
        '"url", a "token" and "expiresAt". Then send the file yourself, over HTTP and not as a ' +
        `tool call: POST it to the url as multipart/form-data, in the one field "${documentFormField.file}", ` +
        'with the header "Authorization: Bearer <token>", for example ' +
        `curl -H "Authorization: Bearer <token>" -F "${documentFormField.file}=@letter.pdf" <url>. ` +
        `The file keeps its name; it may have up to ${formatFileSize(MAX_DOCUMENT_FILE_BYTES)} and be one of: ` +
        `${documentFormats.join(", ")}. The answer is 201 with "documentId" and "versionId"; pass the ` +
        `versionId to ${ToolName.AttachDocument}, as the upload attaches nothing. The token works for one ` +
        "request, even a refused one, and only until expiresAt: after any failure ask for a new " +
        "one. Not for new versions of an existing document; the owner adds those.",
      inputSchema: {
        type: z.enum(documentTypes).describe("What kind of document the file is."),
        title: documentTitleSchema.describe(
          `The document's title in the tracker, up to ${MAX_DOCUMENT_TITLE_LENGTH} characters, e.g. "Cover letter, Initech".`,
        ),
        language: z
          .enum(documentLanguages)
          .optional()
          .describe("The language it is written in; leave out when it is none of these."),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ type, title, language }) => {
      const { token, expiresAt } = await issueUploadPermission({
        type,
        title,
        language: language ?? null,
      });
      return toJsonResult({ url: uploadUrl, token, expiresAt: expiresAt.toISOString() });
    },
  );

  server.registerTool(
    ToolName.AttachDocument,
    {
      title: "Attach a document to an application",
      description:
        "Records that a document version was sent with an application. Takes a version's id, " +
        `from ${ToolName.ListDocuments} or from an upload, not a document's. Attaching the same version ` +
        "again changes nothing. Attaches nothing and says why when the owner has no such " +
        `application ("${AttachRefusal.UnknownApplication}") or version ("${AttachRefusal.UnknownVersion}"), or when ` +
        `another version of the same document is attached ("${AttachRefusal.OtherVersionAttached}"): ` +
        "only the owner can change that, in the app. Returns every document sent with the application.",
      inputSchema: {
        applicationId: applicationIdSchema.describe("The application's id."),
        versionId: documentIdSchema.describe("The document version's id."),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ applicationId, versionId }) => {
      await applications.attachVersion(userId, applicationId, versionId);
      // What is attached now tells both whether it worked and why it did not.
      const [application, version, attached, allDocuments] = await Promise.all([
        applications.find(userId, applicationId),
        documents.findVersion(userId, versionId),
        applications.listAttachedVersions(userId, applicationId),
        documents.list(userId),
      ]);
      const documentsSent = toSentDocumentRecords(attached, allDocuments, day);
      if (!application) {
        return toRefusedResult({ refusal: AttachRefusal.UnknownApplication });
      }
      if (!version) {
        return toRefusedResult({ refusal: AttachRefusal.UnknownVersion });
      }
      if (!attached.some((attachment) => attachment.versionId === versionId)) {
        return toRefusedResult({ refusal: AttachRefusal.OtherVersionAttached, documentsSent });
      }
      return toJsonResult({ applicationId, documentsSent });
    },
  );

  return server;
}
