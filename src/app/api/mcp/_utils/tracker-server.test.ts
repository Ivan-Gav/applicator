import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { statusTransition } from "@/domain/application/rules";
import { type CreateApplicationInput, createApplicationSchema } from "@/domain/application/schema";
import type { NewDocumentVersion } from "@/domain/document/model";
import { InMemoryApplicationRepository } from "@/test/in-memory-application.repository";
import { InMemoryDocumentRepository } from "@/test/in-memory-document.repository";
import { CreateRefusal, createTrackerServer, ToolName } from "./tracker-server";

const owner = "00000000-0000-4000-8000-00000000000a";
const someoneElse = "00000000-0000-4000-8000-00000000000b";

// UTC+14: noon UTC is already the next day there.
const ownerZone = "Pacific/Kiritimati";
const firstDay = new Date("2026-09-01T12:00:00Z");
const firstDayThere = "2026-09-02";
const laterDay = new Date("2026-09-15T12:00:00Z");
const laterDayThere = "2026-09-16";

function aVersion(fileName: string): NewDocumentVersion {
  return { fileName, format: "pdf", sizeBytes: 1024, label: null, storageKey: `key/${fileName}` };
}

async function connectedTracker() {
  let now = firstDay;
  const clock = () => now;
  const documents = new InMemoryDocumentRepository(clock);
  const applications = new InMemoryApplicationRepository(clock, (userId, versionId) =>
    documents.findVersion(userId, versionId),
  );
  const server = createTrackerServer({
    userId: owner,
    timeZone: ownerZone,
    applications,
    documents,
  });
  const client = new Client({ name: "test", version: "1.0.0" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

  async function call(name: string, args: Record<string, unknown> = {}) {
    const result = await client.callTool({ name, arguments: args });
    const [content] = result.content as { type: string; text: string }[];
    return {
      isError: result.isError === true,
      value: JSON.parse(content?.text ?? "null") as unknown,
    };
  }

  async function stored(userId: string, input: CreateApplicationInput) {
    return applications.create(userId, createApplicationSchema.parse(input));
  }

  return {
    client,
    call,
    stored,
    applications,
    documents,
    setNow: (instant: Date) => {
      now = instant;
    },
  };
}

describe("the tool list", () => {
  it("offers the four tools, only one of which writes", async () => {
    const tracker = await connectedTracker();

    const { tools } = await tracker.client.listTools();

    expect(tools.map(({ name, annotations }) => [name, annotations?.readOnlyHint])).toEqual([
      [ToolName.ListApplications, true],
      [ToolName.GetApplication, true],
      [ToolName.ListDocuments, true],
      [ToolName.CreateApplication, false],
    ]);
  });
});

describe("the applications tool", () => {
  it("returns every application of the owner, archived ones too, unknown fields left out", async () => {
    const tracker = await connectedTracker();
    const initech = await tracker.stored(owner, {
      companyName: "Initech",
      positionTitle: "Platform Engineer",
      status: "applied",
      appliedAt: firstDay,
      workMode: "remote",
    });
    const globex = await tracker.stored(owner, { companyName: "Globex", positionTitle: "SRE" });
    await tracker.applications.archive(owner, globex.id, laterDay);
    await tracker.stored(someoneElse, { companyName: "Hooli", positionTitle: "Engineer" });

    const { isError, value } = await tracker.call(ToolName.ListApplications);

    expect(isError).toBe(false);
    expect(value).toEqual([
      {
        id: globex.id,
        application: {
          companyName: "Globex",
          positionTitle: "SRE",
          status: "draft",
          channel: "direct",
        },
        statusChangedAt: firstDayThere,
        archivedAt: laterDayThere,
      },
      {
        id: initech.id,
        application: {
          companyName: "Initech",
          positionTitle: "Platform Engineer",
          status: "applied",
          appliedAt: firstDayThere,
          workMode: "remote",
          channel: "direct",
        },
        statusChangedAt: firstDayThere,
      },
    ]);
  });

  it("filters by company name, ignoring case, accents and punctuation", async () => {
    const tracker = await connectedTracker();
    const zurich = await tracker.stored(owner, {
      companyName: "Zürich Versicherung",
      positionTitle: "Backend Developer",
    });
    await tracker.stored(owner, { companyName: "Initech", positionTitle: "Zurich office lead" });

    const { value } = await tracker.call(ToolName.ListApplications, { company: "ZURICH" });

    expect(value).toEqual([expect.objectContaining({ id: zurich.id })]);
  });
});

describe("the one-application tool", () => {
  it("returns every field, the status history and the document versions sent", async () => {
    const tracker = await connectedTracker();
    const cv = await tracker.documents.create(
      owner,
      { type: "cv", title: "CV", language: "en" },
      aVersion("cv-v1.pdf"),
    );
    tracker.setNow(laterDay);
    const sentVersion = await tracker.documents.addVersion(owner, cv.id, {
      ...aVersion("cv-v2.pdf"),
      label: "backend-heavy",
    });
    tracker.setNow(firstDay);
    const created = await tracker.stored(owner, {
      companyName: "Initech",
      positionTitle: "Platform Engineer",
      status: "applied",
      appliedAt: firstDay,
      seniority: "senior",
      notes: "Go and Kubernetes.",
      salary: { advertised: { min: 75_000, max: 90_000 }, currency: "EUR", period: "year" },
      contact: { name: "Jane Doe", email: "jane@example.com" },
    });
    await tracker.applications.replaceAttachedVersions(owner, created.id, [sentVersion?.id ?? ""]);
    const moved = statusTransition(created, "interview", laterDay);
    await tracker.applications.recordStatusTransition(owner, "applied", moved);

    const { isError, value } = await tracker.call(ToolName.GetApplication, { id: created.id });

    expect(isError).toBe(false);
    expect(value).toEqual({
      id: created.id,
      application: {
        companyName: "Initech",
        positionTitle: "Platform Engineer",
        seniority: "senior",
        status: "interview",
        appliedAt: firstDayThere,
        channel: "direct",
        notes: "Go and Kubernetes.",
        salary: { advertised: { min: 75_000, max: 90_000 }, currency: "EUR", period: "year" },
        contact: { name: "Jane Doe", email: "jane@example.com" },
      },
      statusChangedAt: laterDayThere,
      lastContactAt: laterDayThere,
      statusHistory: [
        { status: "applied", occurredAt: firstDayThere },
        { status: "interview", occurredAt: laterDayThere },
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
          uploadedAt: laterDayThere,
        },
      ],
    });
  });

  it("says so when the owner has no application with the id", async () => {
    const tracker = await connectedTracker();
    const others = await tracker.stored(someoneElse, {
      companyName: "Hooli",
      positionTitle: "Dev",
    });

    const { isError } = await tracker.call(ToolName.GetApplication, { id: others.id });

    expect(isError).toBe(true);
  });
});

describe("the documents tool", () => {
  it("returns the owner's documents by type, each with its versions newest first", async () => {
    const tracker = await connectedTracker();
    const letter = await tracker.documents.create(
      owner,
      { type: "cover_letter", title: "Letter, Initech", language: null },
      aVersion("letter.pdf"),
    );
    const cv = await tracker.documents.create(
      owner,
      { type: "cv", title: "CV", language: "de" },
      aVersion("lebenslauf-v1.pdf"),
    );
    tracker.setNow(laterDay);
    const newest = await tracker.documents.addVersion(owner, cv.id, {
      ...aVersion("lebenslauf-v2.docx"),
      format: "docx",
      label: "short",
    });
    await tracker.documents.create(
      someoneElse,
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
            uploadedAt: laterDayThere,
          },
          {
            id: cv.versions[0]?.id,
            fileName: "lebenslauf-v1.pdf",
            format: "pdf",
            uploadedAt: firstDayThere,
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
            uploadedAt: firstDayThere,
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
    const tracker = await connectedTracker();

    const { isError, value } = await tracker.call(ToolName.CreateApplication, {
      application: sent,
    });

    expect(isError).toBe(false);
    const [stored] = await tracker.applications.listActive(owner);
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
      statusChangedAt: firstDayThere,
    });
  });

  it("accepts the application object another tool returned", async () => {
    const tracker = await connectedTracker();
    await tracker.call(ToolName.CreateApplication, { application: sent });
    const [listed] = (await tracker.call(ToolName.ListApplications)).value as {
      application: Record<string, unknown>;
    }[];

    const { isError, value } = await tracker.call(ToolName.CreateApplication, {
      application: { ...listed?.application, companyName: "Globex" },
    });

    expect(isError).toBe(false);
    expect(value).toMatchObject({ application: { ...listed?.application, companyName: "Globex" } });
  });

  it("refuses, returning what exists, when the company has been applied to, archived or not", async () => {
    const tracker = await connectedTracker();
    const earlier = await tracker.stored(owner, {
      companyName: "Initech GmbH",
      positionTitle: "Backend Developer",
    });
    await tracker.applications.archive(owner, earlier.id, laterDay);

    const { isError, value } = await tracker.call(ToolName.CreateApplication, {
      application: { ...sent, companyName: "initech  GmbH." },
    });

    expect(isError).toBe(true);
    expect(value).toEqual({
      refusal: CreateRefusal.Duplicate,
      existing: [expect.objectContaining({ id: earlier.id, archivedAt: laterDayThere })],
    });
    expect(await tracker.applications.listWithStatusHistory(owner)).toHaveLength(1);
  });

  it("does not count another user's application to the company", async () => {
    const tracker = await connectedTracker();
    await tracker.stored(someoneElse, { companyName: "Initech", positionTitle: "Engineer" });

    const { isError } = await tracker.call(ToolName.CreateApplication, { application: sent });

    expect(isError).toBe(false);
  });

  it("refuses what the form would refuse, naming every problem", async () => {
    const tracker = await connectedTracker();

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
    expect(await tracker.applications.listWithStatusHistory(owner)).toEqual([]);
  });
});
