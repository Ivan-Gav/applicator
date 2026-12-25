import { describe, expect, it } from "vitest";
import type { Application } from "@/domain/application/model";
import type { CreateApplication } from "@/domain/application/schema";
import {
  type ApplicationInsertRow,
  type ApplicationRow,
  type StatusEventRow,
  applicationWithHistoryToDomain,
  attachedVersionToDomain,
  documentUsesToDomain,
  statusEventToDomain,
  toDomain,
  toRow,
  toStatusTransitionRow,
  toUpdateRow,
} from "./application.mapper";

const USER_ID = "00000000-0000-4000-8000-00000000000a";

// Every value distinct, so a swapped column cannot pass unnoticed.
const fullRow: ApplicationRow = {
  id: "00000000-0000-4000-8000-0000000000a1",
  user_id: USER_ID,
  company_name: "Acme",
  position_title: "Backend Engineer",
  seniority: "senior",
  city: "Berlin",
  country: "Germany",
  work_mode: "hybrid",
  channel: "referral",
  source: "LinkedIn",
  source_url: "https://example.com/jobs/1",
  application_url: "https://example.com/apply/1",
  status: "interview",
  status_changed_at: "2026-09-10T14:30:00.123+00:00",
  applied_at: "2026-09-01T00:00:00+00:00",
  last_contact_at: "2026-09-10T14:30:00.123+00:00",
  salary_advertised_min: 60_000,
  salary_advertised_max: 70_000,
  salary_estimated_min: 75_000,
  salary_estimated_max: 80_000,
  salary_asked_min: 72_000,
  salary_asked_max: 74_000,
  salary_currency: "CHF",
  salary_period: "year",
  contact_name: "Jane Doe",
  contact_role: "Recruiter",
  contact_email: "jane@example.com",
  contact_phone: "+49 30 1234567",
  contact_url: "https://linkedin.com/in/jane",
  notes: "Referred by Max",
  job_description: "## About us\n\n  We ship *daily*.  ",
  archived_at: "2026-09-20T08:00:00+00:00",
  created_at: "2026-08-31T10:00:00+00:00",
  updated_at: "2026-09-20T08:00:00+00:00",
};

const fullApplication: Application = {
  id: "00000000-0000-4000-8000-0000000000a1",
  companyName: "Acme",
  positionTitle: "Backend Engineer",
  seniority: "senior",
  city: "Berlin",
  country: "Germany",
  workMode: "hybrid",
  channel: "referral",
  source: "LinkedIn",
  sourceUrl: "https://example.com/jobs/1",
  applicationUrl: "https://example.com/apply/1",
  status: "interview",
  statusChangedAt: new Date("2026-09-10T14:30:00.123Z"),
  appliedAt: new Date("2026-09-01T00:00:00.000Z"),
  lastContactAt: new Date("2026-09-10T14:30:00.123Z"),
  salary: {
    advertised: { min: 60_000, max: 70_000 },
    estimated: { min: 75_000, max: 80_000 },
    asked: { min: 72_000, max: 74_000 },
    currency: "CHF",
    period: "year",
  },
  contact: {
    name: "Jane Doe",
    role: "Recruiter",
    email: "jane@example.com",
    phone: "+49 30 1234567",
    url: "https://linkedin.com/in/jane",
  },
  notes: "Referred by Max",
  jobDescription: "## About us\n\n  We ship *daily*.  ",
  archivedAt: new Date("2026-09-20T08:00:00.000Z"),
};

const emptyRow: ApplicationRow = {
  ...fullRow,
  seniority: null,
  city: null,
  country: null,
  work_mode: null,
  channel: "direct",
  source: null,
  source_url: null,
  application_url: null,
  status: "draft",
  applied_at: null,
  last_contact_at: null,
  salary_advertised_min: null,
  salary_advertised_max: null,
  salary_estimated_min: null,
  salary_estimated_max: null,
  salary_asked_min: null,
  salary_asked_max: null,
  salary_currency: null,
  salary_period: "year",
  contact_name: null,
  contact_role: null,
  contact_email: null,
  contact_phone: null,
  contact_url: null,
  notes: null,
  job_description: null,
  archived_at: null,
};

const fullInput: CreateApplication = {
  companyName: "Acme",
  positionTitle: "Backend Engineer",
  status: "interview",
  appliedAt: new Date("2026-09-01T00:00:00.000Z"),
  seniority: "senior",
  city: "Berlin",
  country: "Germany",
  workMode: "hybrid",
  channel: "referral",
  source: "LinkedIn",
  sourceUrl: "https://example.com/jobs/1",
  applicationUrl: "https://example.com/apply/1",
  salary: fullApplication.salary,
  contact: fullApplication.contact,
  notes: "Referred by Max",
  jobDescription: "## About us\n\n  We ship *daily*.  ",
};

const emptyInput: CreateApplication = {
  companyName: "Acme",
  positionTitle: "Backend Engineer",
  status: "draft",
  appliedAt: null,
  seniority: null,
  city: null,
  country: null,
  workMode: null,
  channel: "direct",
  source: null,
  sourceUrl: null,
  applicationUrl: null,
  salary: {
    advertised: { min: null, max: null },
    estimated: { min: null, max: null },
    asked: { min: null, max: null },
    currency: null,
    period: "year",
  },
  contact: { name: null, role: null, email: null, phone: null, url: null },
  notes: null,
  jobDescription: null,
};

// What the database adds to an insert: the columns toRow leaves to defaults.
function toStoredRow(insert: ApplicationInsertRow): ApplicationRow {
  return {
    ...emptyRow,
    ...insert,
    id: fullRow.id,
    last_contact_at: null,
    archived_at: null,
    created_at: fullRow.created_at,
    updated_at: fullRow.updated_at,
  };
}

describe("toDomain", () => {
  it("maps every column to its domain field", () => {
    expect(toDomain(fullRow)).toEqual(fullApplication);
  });

  it("keeps every nullable column null", () => {
    expect(toDomain(emptyRow)).toEqual({
      id: fullRow.id,
      companyName: "Acme",
      positionTitle: "Backend Engineer",
      seniority: null,
      city: null,
      country: null,
      workMode: null,
      channel: "direct",
      source: null,
      sourceUrl: null,
      applicationUrl: null,
      status: "draft",
      statusChangedAt: new Date("2026-09-10T14:30:00.123Z"),
      appliedAt: null,
      lastContactAt: null,
      salary: emptyInput.salary,
      contact: emptyInput.contact,
      notes: null,
      jobDescription: null,
      archivedAt: null,
    } satisfies Application);
  });

  it("carries no storage artifacts into the domain", () => {
    const application = toDomain(fullRow);

    expect(application).not.toHaveProperty("userId");
    expect(application).not.toHaveProperty("createdAt");
    expect(application).not.toHaveProperty("updatedAt");
    expect(Object.keys(application).filter((key) => key.includes("_"))).toEqual([]);
  });

  it("reads timestamps with an offset as the same instant", () => {
    const application = toDomain({ ...fullRow, applied_at: "2026-09-01T02:00:00+02:00" });

    expect(application.appliedAt).toEqual(new Date("2026-09-01T00:00:00.000Z"));
  });

  it.each([
    ["status", { status: "ghosted" }],
    ["channel", { channel: "headhunter" }],
    ["seniority", { seniority: "principal" }],
    ["work_mode", { work_mode: "onsite" }],
    ["salary_period", { salary_period: "week" }],
  ] as const)("refuses an unknown %s instead of passing it through", (column, override) => {
    expect(() => toDomain({ ...fullRow, ...override })).toThrow(`application.${column}`);
  });
});

describe("toRow", () => {
  it("maps every field to its column, owned by the given user", () => {
    expect(toRow(USER_ID, fullInput)).toEqual({
      user_id: USER_ID,
      company_name: "Acme",
      position_title: "Backend Engineer",
      status: "interview",
      applied_at: "2026-09-01T00:00:00.000Z",
      seniority: "senior",
      city: "Berlin",
      country: "Germany",
      work_mode: "hybrid",
      channel: "referral",
      source: "LinkedIn",
      source_url: "https://example.com/jobs/1",
      application_url: "https://example.com/apply/1",
      salary_advertised_min: 60_000,
      salary_advertised_max: 70_000,
      salary_estimated_min: 75_000,
      salary_estimated_max: 80_000,
      salary_asked_min: 72_000,
      salary_asked_max: 74_000,
      salary_currency: "CHF",
      salary_period: "year",
      contact_name: "Jane Doe",
      contact_role: "Recruiter",
      contact_email: "jane@example.com",
      contact_phone: "+49 30 1234567",
      contact_url: "https://linkedin.com/in/jane",
      notes: "Referred by Max",
      job_description: "## About us\n\n  We ship *daily*.  ",
    } satisfies ApplicationInsertRow);
  });

  it("writes unknown values as null rather than leaving them to column defaults", () => {
    const row = toRow(USER_ID, emptyInput);

    expect(row.applied_at).toBeNull();
    // salary_currency defaults to EUR in the table; an explicit null must survive.
    expect(row.salary_currency).toBeNull();
    expect(row).toMatchObject({
      seniority: null,
      city: null,
      country: null,
      work_mode: null,
      source: null,
      source_url: null,
      application_url: null,
      salary_advertised_min: null,
      salary_advertised_max: null,
      salary_estimated_min: null,
      salary_estimated_max: null,
      salary_asked_min: null,
      salary_asked_max: null,
      salary_period: "year",
      contact_name: null,
      contact_role: null,
      contact_email: null,
      contact_phone: null,
      contact_url: null,
      notes: null,
      job_description: null,
    });
  });

  it("leaves identity, timestamps and archiving to the database", () => {
    const row = toRow(USER_ID, fullInput);

    for (const column of [
      "id",
      "created_at",
      "updated_at",
      "status_changed_at",
      "last_contact_at",
      "archived_at",
    ]) {
      expect(row).not.toHaveProperty(column);
    }
  });
});

describe("round trip", () => {
  it.each([
    ["every field set", fullInput],
    ["every optional field null", emptyInput],
  ])("returns what went in with %s", (_, input) => {
    const { id, statusChangedAt, lastContactAt, archivedAt, ...roundTripped } = toDomain(
      toStoredRow(toRow(USER_ID, input)),
    );

    expect(roundTripped).toEqual(input);
    expect(id).toBe(fullRow.id);
    expect(statusChangedAt).toEqual(new Date(fullRow.status_changed_at));
    expect(lastContactAt).toBeNull();
    expect(archivedAt).toBeNull();
  });
});

describe("toUpdateRow", () => {
  it("writes only the columns of the fields the patch carries", () => {
    expect(toUpdateRow({ notes: "Called back", city: null })).toEqual({
      notes: "Called back",
      city: null,
    });
  });

  it("maps every editable field to its column, and never status or the applied date", () => {
    expect(toUpdateRow(fullInput)).toEqual({
      company_name: "Acme",
      position_title: "Backend Engineer",
      seniority: "senior",
      city: "Berlin",
      country: "Germany",
      work_mode: "hybrid",
      channel: "referral",
      source: "LinkedIn",
      source_url: "https://example.com/jobs/1",
      application_url: "https://example.com/apply/1",
      salary_advertised_min: 60_000,
      salary_advertised_max: 70_000,
      salary_estimated_min: 75_000,
      salary_estimated_max: 80_000,
      salary_asked_min: 72_000,
      salary_asked_max: 74_000,
      salary_currency: "CHF",
      salary_period: "year",
      contact_name: "Jane Doe",
      contact_role: "Recruiter",
      contact_email: "jane@example.com",
      contact_phone: "+49 30 1234567",
      contact_url: "https://linkedin.com/in/jane",
      notes: "Referred by Max",
      job_description: "## About us\n\n  We ship *daily*.  ",
    });
  });

  it("writes unknown salary and contact parts as null", () => {
    expect(toUpdateRow({ salary: emptyInput.salary, contact: emptyInput.contact })).toEqual({
      salary_advertised_min: null,
      salary_advertised_max: null,
      salary_estimated_min: null,
      salary_estimated_max: null,
      salary_asked_min: null,
      salary_asked_max: null,
      salary_currency: null,
      salary_period: "year",
      contact_name: null,
      contact_role: null,
      contact_email: null,
      contact_phone: null,
      contact_url: null,
    });
  });
});

describe("toStatusTransitionRow", () => {
  it("writes the status, the instant it was entered, and the dates a transition sets", () => {
    expect(toStatusTransitionRow(fullApplication)).toEqual({
      status: "interview",
      status_changed_at: "2026-09-10T14:30:00.123Z",
      applied_at: "2026-09-01T00:00:00.000Z",
      last_contact_at: "2026-09-10T14:30:00.123Z",
    });
  });

  it("writes an unknown applied date as null", () => {
    expect(toStatusTransitionRow({ ...fullApplication, appliedAt: null }).applied_at).toBeNull();
  });
});

describe("statusEventToDomain", () => {
  const row: StatusEventRow = {
    id: "00000000-0000-4000-8000-0000000000e1",
    user_id: USER_ID,
    application_id: fullRow.id,
    status: "screening",
    occurred_at: "2026-09-05T00:00:00+02:00",
    created_at: "2026-09-08T10:00:00+00:00",
  };

  it("keeps the status and the instant it occurred, and nothing of storage", () => {
    expect(statusEventToDomain(row)).toEqual({
      status: "screening",
      occurredAt: new Date("2026-09-04T22:00:00.000Z"),
    });
  });

  it("refuses an unknown status instead of passing it through", () => {
    expect(() => statusEventToDomain({ ...row, status: "ghosted" })).toThrow("status_event.status");
  });
});

describe("attachedVersionToDomain", () => {
  it("keeps the document and the version sent, and nothing of storage", () => {
    expect(
      attachedVersionToDomain({
        document_id: "00000000-0000-4000-8000-0000000000d1",
        document_version_id: "00000000-0000-4000-8000-0000000000e1",
      }),
    ).toEqual({
      documentId: "00000000-0000-4000-8000-0000000000d1",
      versionId: "00000000-0000-4000-8000-0000000000e1",
    });
  });
});

describe("documentUsesToDomain", () => {
  it("gives one use per attachment, each with the application", () => {
    const uses = documentUsesToDomain({
      ...fullRow,
      attachments: [
        { document_id: "d1", document_version_id: "e1" },
        { document_id: "d2", document_version_id: "e2" },
      ],
    });

    expect(uses).toEqual([
      { documentId: "d1", versionId: "e1", application: toDomain(fullRow) },
      { documentId: "d2", versionId: "e2", application: toDomain(fullRow) },
    ]);
  });
});

describe("applicationWithHistoryToDomain", () => {
  it("maps the application and its events in the order given, leaving the embedded rows out", () => {
    const mapped = applicationWithHistoryToDomain({
      ...fullRow,
      status_event: [
        { status: "applied", occurred_at: "2026-09-01T10:00:00+00:00" },
        { status: "interview", occurred_at: "2026-09-10T08:00:00+00:00" },
      ],
    });

    expect(mapped).toEqual({
      application: toDomain(fullRow),
      history: [
        { status: "applied", occurredAt: new Date("2026-09-01T10:00:00.000Z") },
        { status: "interview", occurredAt: new Date("2026-09-10T08:00:00.000Z") },
      ],
    });
    expect(mapped.application).not.toHaveProperty("status_event");
  });
});
