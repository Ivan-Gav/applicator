import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it, vi } from "vitest";
import { applicationStatuses, MAX_JOB_DESCRIPTION_LENGTH } from "@/domain/application/model";
import { buildStatusTransition } from "@/domain/application/rules";
import { type CreateApplicationInput, createApplicationSchema } from "@/domain/application/schema";
import type {
  DocumentDetails,
  NewDocumentVersion,
  UploadPermission,
} from "@/domain/document/model";
import { InMemoryApplicationRepository } from "@/test/in-memory-application.repository";
import { InMemoryDocumentRepository } from "@/test/in-memory-document.repository";
import {
  APPLICATIONS_PER_PAGE,
  AttachRefusal,
  CreateRefusal,
  createTrackerServer,
  ToolName,
} from "./tracker-server";

const OWNER = "00000000-0000-4000-8000-00000000000a";
const SOMEONE_ELSE = "00000000-0000-4000-8000-00000000000b";

// UTC+14: noon UTC is already the next day there.
const OWNER_ZONE = "Pacific/Kiritimati";
const firstDay = new Date("2026-09-01T12:00:00Z");
const FIRST_DAY_THERE = "2026-09-02";
const laterDay = new Date("2026-09-15T12:00:00Z");
const LATER_DAY_THERE = "2026-09-16";
const UPLOAD_URL = "https://applicator.example.test/upload";

function aVersion(fileName: string): NewDocumentVersion {
  return { fileName, format: "pdf", sizeBytes: 1024, label: null, storageKey: `key/${fileName}` };
}

async function connectTracker() {
  let now = firstDay;
  const getNow = () => now;
  const documents = new InMemoryDocumentRepository(getNow);
  const applications = new InMemoryApplicationRepository(getNow, (userId, versionId) =>
    documents.findVersion(userId, versionId),
  );
  const mockIssueUploadPermission =
    vi.fn<(details: DocumentDetails) => Promise<UploadPermission>>();
  const server = createTrackerServer({
    userId: OWNER,
    timeZone: OWNER_ZONE,
    applications,
    documents,
    uploadUrl: UPLOAD_URL,
    issueUploadPermission: mockIssueUploadPermission,
  });
  const client = new Client({ name: "test", version: "1.0.0" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

  async function callTool(name: string, args: Record<string, unknown> = {}) {
    const result = await client.callTool({ name, arguments: args });
    const [content] = result.content as { type: string; text: string }[];
    return {
      isError: result.isError === true,
      value: JSON.parse(content?.text ?? "null") as unknown,
    };
  }

  async function storeApplication(userId: string, input: CreateApplicationInput) {
    return applications.create(userId, createApplicationSchema.parse(input));
  }

  return {
    client,
    call: callTool,
    stored: storeApplication,
    applications,
    documents,
    mockIssueUploadPermission,
    setNow: (instant: Date) => {
      now = instant;
    },
  };
}

type ListedPage = {
  total: number;
  applications: { id: string; application: Record<string, unknown> }[];
  nextCursor?: string;
};

type Tracker = Awaited<ReturnType<typeof connectTracker>>;

// Every page of list_applications, following nextCursor until there is none.
async function walkApplications(tracker: Tracker, filter: { company?: string } = {}) {
  const pages: ListedPage[] = [];
  let cursor: string | undefined;
  do {
    const { value } = await tracker.call(ToolName.ListApplications, { ...filter, cursor });
    const page = value as ListedPage;
    pages.push(page);
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return pages;
}

describe("the tool list", () => {
  it("offers the tools that read and the ones that add", async () => {
    const tracker = await connectTracker();

    const { tools } = await tracker.client.listTools();

    expect(tools.map(({ name, annotations }) => [name, annotations?.readOnlyHint])).toEqual([
      [ToolName.ListApplications, true],
      [ToolName.GetApplication, true],
      [ToolName.ListDocuments, true],
      [ToolName.CreateApplication, false],
      [ToolName.RequestDocumentUpload, false],
      [ToolName.AttachDocument, false],
    ]);
  });
});

describe("the applications tool", () => {
  it("returns every application of the owner, archived ones too, unknown fields left out", async () => {
    const tracker = await connectTracker();
    const initech = await tracker.stored(OWNER, {
      companyName: "Initech",
      positionTitle: "Platform Engineer",
      status: "applied",
      appliedAt: firstDay,
      workMode: "remote",
    });
    const globex = await tracker.stored(OWNER, { companyName: "Globex", positionTitle: "SRE" });
    await tracker.applications.archive(OWNER, globex.id, laterDay);
    await tracker.stored(SOMEONE_ELSE, { companyName: "Hooli", positionTitle: "Engineer" });

    const { isError, value } = await tracker.call(ToolName.ListApplications);

    expect(isError).toBe(false);
    expect(value).toEqual({
      total: 2,
      applications: [
        {
          id: globex.id,
          application: {
            companyName: "Globex",
            positionTitle: "SRE",
            status: "draft",
            channel: "direct",
          },
          statusChangedAt: FIRST_DAY_THERE,
          archivedAt: LATER_DAY_THERE,
        },
        {
          id: initech.id,
          application: {
            companyName: "Initech",
            positionTitle: "Platform Engineer",
            status: "applied",
            appliedAt: FIRST_DAY_THERE,
            workMode: "remote",
            channel: "direct",
          },
          statusChangedAt: FIRST_DAY_THERE,
        },
      ],
    });
  });

  it("filters by company name, ignoring case, accents and punctuation", async () => {
    const tracker = await connectTracker();
    const zurich = await tracker.stored(OWNER, {
      companyName: "Zürich Versicherung",
      positionTitle: "Backend Developer",
    });
    await tracker.stored(OWNER, { companyName: "Initech", positionTitle: "Zurich office lead" });

    const { value } = await tracker.call(ToolName.ListApplications, { company: "ZURICH" });

    expect(value).toEqual({
      total: 1,
      applications: [expect.objectContaining({ id: zurich.id })],
    });
  });

  it("returns a page at a time, walking every application once with the cursor", async () => {
    const tracker = await connectTracker();
    const total = APPLICATIONS_PER_PAGE * 2 + 3;
    const stored = [];
    for (let index = 0; index < total; index++) {
      stored.push(
        await tracker.stored(OWNER, { companyName: `Company ${index}`, positionTitle: "Engineer" }),
      );
    }

    const pages = await walkApplications(tracker);

    expect(pages.map(({ applications }) => applications.length)).toEqual([
      APPLICATIONS_PER_PAGE,
      APPLICATIONS_PER_PAGE,
      3,
    ]);
    expect(pages.every((page) => page.total === total)).toBe(true);
    expect(pages.at(-1)?.nextCursor).toBeUndefined();
    expect(pages.flatMap(({ applications }) => applications.map(({ id }) => id))).toEqual(
      stored.map(({ id }) => id).reverse(),
    );
  });

  it("pages through the applications to one company, counting only those", async () => {
    const tracker = await connectTracker();
    const initechIds: string[] = [];
    for (let index = 0; index < APPLICATIONS_PER_PAGE + 1; index++) {
      await tracker.stored(OWNER, { companyName: `Globex ${index}`, positionTitle: "Engineer" });
      const initech = await tracker.stored(OWNER, {
        companyName: `Initech ${index}`,
        positionTitle: "Engineer",
      });
      initechIds.push(initech.id);
    }

    const pages = await walkApplications(tracker, { company: "initech" });

    expect(pages.map(({ total }) => total)).toEqual([
      APPLICATIONS_PER_PAGE + 1,
      APPLICATIONS_PER_PAGE + 1,
    ]);
    expect(pages.flatMap(({ applications }) => applications.map(({ id }) => id))).toEqual(
      initechIds.reverse(),
    );
  });

  it("refuses a cursor that names no listed application", async () => {
    const tracker = await connectTracker();
    await tracker.stored(OWNER, { companyName: "Initech", positionTitle: "Engineer" });
    const globex = await tracker.stored(OWNER, { companyName: "Globex", positionTitle: "SRE" });

    const { isError } = await tracker.call(ToolName.ListApplications, {
      company: "initech",
      cursor: globex.id,
    });

    expect(isError).toBe(true);
  });

  it("never returns the job description, on any page or with any filter", async () => {
    const tracker = await connectTracker();
    for (let index = 0; index < APPLICATIONS_PER_PAGE + 1; index++) {
      await tracker.stored(OWNER, {
        companyName: `Initech ${index}`,
        positionTitle: "Engineer",
        jobDescription: "## The role",
      });
    }

    const pages = [
      ...(await walkApplications(tracker)),
      ...(await walkApplications(tracker, { company: "initech" })),
    ];

    expect(JSON.stringify(pages)).not.toContain("The role");
  });
});

describe("the one-application tool", () => {
  it("returns every field, the status history and the document versions sent", async () => {
    const tracker = await connectTracker();
    const cv = await tracker.documents.create(
      OWNER,
      { type: "cv", title: "CV", language: "en" },
      aVersion("cv-v1.pdf"),
    );
    tracker.setNow(laterDay);
    const sentVersion = await tracker.documents.addVersion(OWNER, cv.id, {
      ...aVersion("cv-v2.pdf"),
      label: "backend-heavy",
    });
    tracker.setNow(firstDay);
    const created = await tracker.stored(OWNER, {
      companyName: "Initech",
      positionTitle: "Platform Engineer",
      status: "applied",
      appliedAt: firstDay,
      seniority: "senior",
      notes: "Go and Kubernetes.",
      salary: { advertised: { min: 75_000, max: 90_000 }, currency: "EUR", period: "year" },
      contact: { name: "Jane Doe", email: "jane@example.com" },
    });
    await tracker.applications.replaceAttachedVersions(OWNER, created.id, [sentVersion?.id ?? ""]);
    const moved = buildStatusTransition(created, "interview", laterDay);
    await tracker.applications.recordStatusTransition(OWNER, "applied", moved);

    const { isError, value } = await tracker.call(ToolName.GetApplication, { id: created.id });

    expect(isError).toBe(false);
    expect(value).toEqual({
      id: created.id,
      application: {
        companyName: "Initech",
        positionTitle: "Platform Engineer",
        seniority: "senior",
        status: "interview",
        appliedAt: FIRST_DAY_THERE,
        channel: "direct",
        notes: "Go and Kubernetes.",
        salary: { advertised: { min: 75_000, max: 90_000 }, currency: "EUR", period: "year" },
        contact: { name: "Jane Doe", email: "jane@example.com" },
      },
      statusChangedAt: LATER_DAY_THERE,
      lastContactAt: LATER_DAY_THERE,
      statusHistory: [
        { status: "applied", occurredAt: FIRST_DAY_THERE },
        { status: "interview", occurredAt: LATER_DAY_THERE },
      ],
      documentsSent: [
        {
          documentId: cv.id,
          versionId: sentVersion?.id,
          type: "cv",
          title: "CV",
          language: "en",
          fileName: "cv-v2.pdf",
          label: "backend-heavy",
          uploadedAt: LATER_DAY_THERE,
        },
      ],
    });
  });

  it("says so when the owner has no application with the id", async () => {
    const tracker = await connectTracker();
    const others = await tracker.stored(SOMEONE_ELSE, {
      companyName: "Hooli",
      positionTitle: "Dev",
    });

    const { isError } = await tracker.call(ToolName.GetApplication, { id: others.id });

    expect(isError).toBe(true);
  });
});

describe("the documents tool", () => {
  it("returns the owner's documents by type, each with its versions newest first", async () => {
    const tracker = await connectTracker();
    const letter = await tracker.documents.create(
      OWNER,
      { type: "cover_letter", title: "Letter, Initech", language: null },
      aVersion("letter.pdf"),
    );
    const cv = await tracker.documents.create(
      OWNER,
      { type: "cv", title: "CV", language: "de" },
      aVersion("lebenslauf-v1.pdf"),
    );
    tracker.setNow(laterDay);
    const newest = await tracker.documents.addVersion(OWNER, cv.id, {
      ...aVersion("lebenslauf-v2.docx"),
      format: "docx",
      label: "short",
    });
    await tracker.documents.create(
      SOMEONE_ELSE,
      { type: "cv", title: "Not mine", language: "en" },
      aVersion("other.pdf"),
    );

    const { value } = await tracker.call(ToolName.ListDocuments);

    expect(value).toEqual([
      {
        id: cv.id,
        type: "cv",
        title: "CV",
        language: "de",
        versions: [
          {
            id: newest?.id,
            fileName: "lebenslauf-v2.docx",
            format: "docx",
            label: "short",
            uploadedAt: LATER_DAY_THERE,
          },
          {
            id: cv.versions[0]?.id,
            fileName: "lebenslauf-v1.pdf",
            format: "pdf",
            uploadedAt: FIRST_DAY_THERE,
          },
        ],
      },
      {
        id: letter.id,
        type: "cover_letter",
        title: "Letter, Initech",
        versions: [
          {
            id: letter.versions[0]?.id,
            fileName: "letter.pdf",
            format: "pdf",
            uploadedAt: FIRST_DAY_THERE,
          },
        ],
      },
    ]);
  });
});

describe("the create tool", () => {
  const sent = {
    companyName: "Initech",
    positionTitle: "Platform Engineer",
    status: "applied",
    appliedAt: "2026-09-01",
    city: "Munich",
    country: "Germany",
    workMode: "hybrid",
    sourceUrl: "https://example.com/jobs/1",
    salary: { asked: { min: 85_000, max: 85_000 }, currency: "EUR", period: "year" },
    contact: { name: "Jane Doe" },
  };

  it("stores the application and returns it in the shape it was sent in", async () => {
    const tracker = await connectTracker();

    const { isError, value } = await tracker.call(ToolName.CreateApplication, {
      application: sent,
    });

    expect(isError).toBe(false);
    const [stored] = await tracker.applications.listActive(OWNER);
    expect(stored).toMatchObject({
      companyName: "Initech",
      status: "applied",
      // The start of 1 September in the owner's zone.
      appliedAt: new Date("2026-08-31T10:00:00Z"),
      salary: { asked: { min: 85_000, max: 85_000 } },
      contact: { name: "Jane Doe", email: null },
    });
    expect(value).toEqual({
      id: stored?.id,
      application: { ...sent, channel: "direct" },
      statusChangedAt: FIRST_DAY_THERE,
    });
  });

  it("accepts the application object another tool returned", async () => {
    const tracker = await connectTracker();
    await tracker.call(ToolName.CreateApplication, { application: sent });
    const [listed] = ((await tracker.call(ToolName.ListApplications)).value as ListedPage)
      .applications;

    const { isError, value } = await tracker.call(ToolName.CreateApplication, {
      application: { ...listed?.application, companyName: "Globex" },
    });

    expect(isError).toBe(false);
    expect(value).toMatchObject({ application: { ...listed?.application, companyName: "Globex" } });
  });

  it("stores the job description, which the application read back returns unchanged", async () => {
    const tracker = await connectTracker();
    const jobDescription =
      "  ## Platform Engineer\n\n- Go, *Kubernetes*\n- <b>raw</b> stays text\n\nZürich — 100%\n";

    const created = await tracker.call(ToolName.CreateApplication, {
      application: { ...sent, jobDescription },
    });
    const { id } = created.value as { id: string };
    const { value } = await tracker.call(ToolName.GetApplication, { id });

    expect(created.isError).toBe(false);
    expect(created.value).not.toHaveProperty("application.jobDescription");
    expect(value).toMatchObject({ application: { ...sent, jobDescription } });
  });

  it("accepts the application object the one-application tool returned, its description too", async () => {
    const tracker = await connectTracker();
    const created = await tracker.call(ToolName.CreateApplication, {
      application: { ...sent, jobDescription: "## The role" },
    });
    const { id } = created.value as { id: string };
    const { application } = (await tracker.call(ToolName.GetApplication, { id })).value as {
      application: Record<string, unknown>;
    };

    const copied = await tracker.call(ToolName.CreateApplication, {
      application: { ...application, companyName: "Globex" },
    });
    const { id: copiedId } = copied.value as { id: string };
    const { value } = await tracker.call(ToolName.GetApplication, { id: copiedId });

    expect(copied.isError).toBe(false);
    expect(value).toMatchObject({ application: { jobDescription: "## The role" } });
  });

  it("refuses a job description longer than the form allows", async () => {
    const tracker = await connectTracker();

    const { isError, value } = await tracker.call(ToolName.CreateApplication, {
      application: { ...sent, jobDescription: "x".repeat(MAX_JOB_DESCRIPTION_LENGTH + 1) },
    });

    expect(isError).toBe(true);
    expect(value).toMatchObject({
      refusal: CreateRefusal.Invalid,
      invalidFields: ["jobDescription"],
    });
    expect(await tracker.applications.listActive(OWNER)).toHaveLength(0);
  });

  it("refuses, returning what exists, when the company has been applied to, archived or not", async () => {
    const tracker = await connectTracker();
    const earlier = await tracker.stored(OWNER, {
      companyName: "Initech GmbH",
      positionTitle: "Backend Developer",
    });
    await tracker.applications.archive(OWNER, earlier.id, laterDay);

    const { isError, value } = await tracker.call(ToolName.CreateApplication, {
      application: { ...sent, companyName: "initech  GmbH." },
    });

    expect(isError).toBe(true);
    expect(value).toEqual({
      refusal: CreateRefusal.Duplicate,
      existing: [expect.objectContaining({ id: earlier.id, archivedAt: LATER_DAY_THERE })],
    });
    expect(await tracker.applications.listWithStatusHistory(OWNER)).toHaveLength(1);
  });

  it("does not count another user's application to the company", async () => {
    const tracker = await connectTracker();
    await tracker.stored(SOMEONE_ELSE, { companyName: "Initech", positionTitle: "Engineer" });

    const { isError } = await tracker.call(ToolName.CreateApplication, { application: sent });

    expect(isError).toBe(false);
  });

  it.each(applicationStatuses)(
    "requires the applied date with %s unless it is draft or withdrawn",
    async (status) => {
      const tracker = await connectTracker();

      const { isError, value } = await tracker.call(ToolName.CreateApplication, {
        application: { companyName: "Initech", positionTitle: "Engineer", status },
      });

      const isRefused = status !== "draft" && status !== "withdrawn";
      expect(isError).toBe(isRefused);
      expect(value).toMatchObject(
        isRefused
          ? { refusal: CreateRefusal.Invalid, invalidFields: ["appliedAt"] }
          : { application: { status } },
      );
      expect(await tracker.applications.listActive(OWNER)).toHaveLength(isRefused ? 0 : 1);
    },
  );

  it("refuses what the form would refuse, naming every problem", async () => {
    const tracker = await connectTracker();

    const { isError, value } = await tracker.call(ToolName.CreateApplication, {
      application: {
        companyName: "Initech",
        workMode: "Full-time",
        sourceUrl: "example.com",
        salary: { advertised: { min: 90_000, max: 70_000 } },
        id: "00000000-0000-4000-8000-0000000000a1",
      },
    });

    expect(isError).toBe(true);
    expect(value).toEqual({
      refusal: CreateRefusal.Invalid,
      invalidFields: ["positionTitle"],
      rejectedValues: [
        { field: "sourceUrl", value: "example.com" },
        { field: "workMode", value: "Full-time" },
        { field: "salary.advertised", value: { min: 90_000, max: 70_000 } },
      ],
      unknownKeys: ["id"],
    });
    expect(await tracker.applications.listWithStatusHistory(OWNER)).toEqual([]);
  });
});

describe("the upload permission tool", () => {
  it("returns where to post the file, with the token and when it expires", async () => {
    const tracker = await connectTracker();
    tracker.mockIssueUploadPermission.mockResolvedValue({
      token: "upload-token",
      expiresAt: laterDay,
    });

    const { isError, value } = await tracker.call(ToolName.RequestDocumentUpload, {
      type: "cover_letter",
      title: " Letter, Initech ",
      language: "de",
    });

    expect(isError).toBe(false);
    expect(value).toEqual({
      url: UPLOAD_URL,
      token: "upload-token",
      expiresAt: laterDay.toISOString(),
    });
    expect(tracker.mockIssueUploadPermission).toHaveBeenCalledWith({
      type: "cover_letter",
      title: "Letter, Initech",
      language: "de",
    });
  });
});

describe("the attach tool", () => {
  async function connectWithDocuments() {
    const tracker = await connectTracker();
    const application = await tracker.stored(OWNER, {
      companyName: "Initech",
      positionTitle: "SRE",
    });
    const cv = await tracker.documents.create(
      OWNER,
      { type: "cv", title: "CV", language: "en" },
      aVersion("cv.pdf"),
    );
    const letter = await tracker.documents.create(
      OWNER,
      { type: "cover_letter", title: "Letter", language: null },
      aVersion("letter.pdf"),
    );
    return {
      ...tracker,
      applicationId: application.id,
      cv,
      cvVersionId: cv.versions[0]!.id,
      letterVersionId: letter.versions[0]!.id,
      listSent: () => tracker.applications.listAttachedVersions(OWNER, application.id),
    };
  }

  it("adds the version to those already attached and returns them all", async () => {
    const tracker = await connectWithDocuments();
    const { applicationId, cvVersionId, letterVersionId } = tracker;
    await tracker.call(ToolName.AttachDocument, { applicationId, versionId: cvVersionId });

    const { isError, value } = await tracker.call(ToolName.AttachDocument, {
      applicationId,
      versionId: letterVersionId,
    });

    expect(isError).toBe(false);
    expect(value).toMatchObject({
      applicationId,
      documentsSent: [
        { versionId: cvVersionId, title: "CV", fileName: "cv.pdf" },
        { versionId: letterVersionId, title: "Letter", fileName: "letter.pdf" },
      ],
    });
    expect(await tracker.listSent()).toHaveLength(2);
  });

  it("changes nothing when the version is attached already", async () => {
    const tracker = await connectWithDocuments();
    const link = { applicationId: tracker.applicationId, versionId: tracker.cvVersionId };
    await tracker.call(ToolName.AttachDocument, link);

    const { isError } = await tracker.call(ToolName.AttachDocument, link);

    expect(isError).toBe(false);
    expect(await tracker.listSent()).toHaveLength(1);
  });

  it("refuses another version of an attached document, keeping the one attached", async () => {
    const tracker = await connectWithDocuments();
    const { applicationId, cv, cvVersionId } = tracker;
    await tracker.call(ToolName.AttachDocument, { applicationId, versionId: cvVersionId });
    const newer = await tracker.documents.addVersion(OWNER, cv.id, aVersion("cv-v2.pdf"));

    const { isError, value } = await tracker.call(ToolName.AttachDocument, {
      applicationId,
      versionId: newer?.id,
    });

    expect(isError).toBe(true);
    expect(value).toMatchObject({
      refusal: AttachRefusal.OtherVersionAttached,
      documentsSent: [{ versionId: cvVersionId }],
    });
    expect(await tracker.listSent()).toEqual([{ documentId: cv.id, versionId: cvVersionId }]);
  });

  it("refuses a version that does not exist, or is someone else's", async () => {
    const tracker = await connectWithDocuments();
    const others = await tracker.documents.create(
      SOMEONE_ELSE,
      { type: "cv", title: "Not mine", language: null },
      aVersion("other.pdf"),
    );

    for (const versionId of ["00000000-0000-4000-8000-0000000000ff", others.versions[0]?.id]) {
      const { isError, value } = await tracker.call(ToolName.AttachDocument, {
        applicationId: tracker.applicationId,
        versionId,
      });

      expect(isError).toBe(true);
      expect(value).toEqual({ refusal: AttachRefusal.UnknownVersion });
    }
    expect(await tracker.listSent()).toEqual([]);
  });

  it("refuses an application that is not the caller's", async () => {
    const tracker = await connectWithDocuments();
    const others = await tracker.stored(SOMEONE_ELSE, {
      companyName: "Hooli",
      positionTitle: "Dev",
    });

    const { isError, value } = await tracker.call(ToolName.AttachDocument, {
      applicationId: others.id,
      versionId: tracker.cvVersionId,
    });

    expect(isError).toBe(true);
    expect(value).toEqual({ refusal: AttachRefusal.UnknownApplication });
    expect(await tracker.applications.listAttachedVersions(SOMEONE_ELSE, others.id)).toEqual([]);
  });
});
