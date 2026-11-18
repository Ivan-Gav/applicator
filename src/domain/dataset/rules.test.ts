import { describe, expect, it } from "vitest";
import type { Dataset, DatasetApplication, DatasetDocument } from "./model";
import { assertValidDataset } from "./rules";

const march = new Date("2026-03-02T09:00:00.000Z");
const april = new Date("2026-04-06T09:00:00.000Z");

function cv(versions = 2): DatasetDocument {
  return {
    key: "cv",
    details: { type: "cv", title: "CV", language: "en" },
    versions: Array.from({ length: versions }, (_, index) => ({
      fileName: `cv-${index}.pdf`,
      format: "pdf",
      label: null,
      uploadedAt: new Date(march.getTime() + index * 86_400_000),
      content: new Blob(["%PDF-"]),
    })),
  };
}

function application(overrides: Partial<DatasetApplication> = {}): DatasetApplication {
  return {
    fields: { companyName: "Acme", positionTitle: "Engineer" },
    history: [
      { status: "applied", at: march },
      { status: "rejected", at: april },
    ],
    archivedAt: null,
    attachments: [{ document: "cv", version: 1 }],
    ...overrides,
  };
}

function dataset(overrides: Partial<Dataset> = {}): Dataset {
  return { documents: [cv()], applications: [application()], ...overrides };
}

describe("assertValidDataset", () => {
  it("accepts a dataset whose histories and attachments hold together", () => {
    expect(() => assertValidDataset(dataset())).not.toThrow();
  });

  it("refuses two documents under one key", () => {
    expect(() => assertValidDataset(dataset({ documents: [cv(), cv()] }))).toThrow(/key "cv"/);
  });

  it("refuses a document without a version", () => {
    expect(() => assertValidDataset(dataset({ documents: [cv(0)], applications: [] }))).toThrow(
      /no version/,
    );
  });

  it("refuses versions that are not oldest first", () => {
    const document = cv();
    const reversed = { ...document, versions: [...document.versions].reverse() };

    expect(() => assertValidDataset(dataset({ documents: [reversed] }))).toThrow(/oldest first/);
  });

  it("refuses an application without a status history", () => {
    const empty = application({ history: [] });

    expect(() => assertValidDataset(dataset({ applications: [empty] }))).toThrow(
      /no status history/,
    );
  });

  it("refuses a status history that is not oldest first", () => {
    const reversed = application({
      history: [
        { status: "rejected", at: april },
        { status: "applied", at: march },
      ],
    });

    expect(() => assertValidDataset(dataset({ applications: [reversed] }))).toThrow(/oldest first/);
  });

  it("refuses an application archived before it was recorded", () => {
    const early = application({ archivedAt: new Date("2026-01-01T00:00:00.000Z") });

    expect(() => assertValidDataset(dataset({ applications: [early] }))).toThrow(/archived before/);
  });

  it.each([
    ["an unknown document", { document: "letter", version: 0 }],
    ["a version past the last", { document: "cv", version: 2 }],
    ["a negative version", { document: "cv", version: -1 }],
  ])("refuses an attachment of %s", (_, attachment) => {
    const attaching = application({ attachments: [attachment] });

    expect(() => assertValidDataset(dataset({ applications: [attaching] }))).toThrow(
      /does not exist/,
    );
  });

  it("refuses a document attached twice to one application", () => {
    const twice = application({
      attachments: [
        { document: "cv", version: 0 },
        { document: "cv", version: 1 },
      ],
    });

    expect(() => assertValidDataset(dataset({ applications: [twice] }))).toThrow(/twice/);
  });
});
