import { describe, expect, it } from "vitest";
import type { Dataset, DatasetApplication, DatasetDocument } from "./model";
import { assertValidDataset } from "./rules";

const march = new Date("2026-03-02T09:00:00.000Z");
const april = new Date("2026-04-06T09:00:00.000Z");

function buildCv(versions = 2): DatasetDocument {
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

function buildDatasetApplication(overrides: Partial<DatasetApplication> = {}): DatasetApplication {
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

function buildDataset(overrides: Partial<Dataset> = {}): Dataset {
  return { documents: [buildCv()], applications: [buildDatasetApplication()], ...overrides };
}

describe("assertValidDataset", () => {
  it("accepts a dataset whose histories and attachments hold together", () => {
    expect(() => assertValidDataset(buildDataset())).not.toThrow();
  });

  it("refuses two documents under one key", () => {
    expect(() => assertValidDataset(buildDataset({ documents: [buildCv(), buildCv()] }))).toThrow(
      /key "cv"/,
    );
  });

  it("refuses a document without a version", () => {
    expect(() =>
      assertValidDataset(buildDataset({ documents: [buildCv(0)], applications: [] })),
    ).toThrow(/no version/);
  });

  it("refuses versions that are not oldest first", () => {
    const document = buildCv();
    const reversed = { ...document, versions: [...document.versions].reverse() };

    expect(() => assertValidDataset(buildDataset({ documents: [reversed] }))).toThrow(
      /oldest first/,
    );
  });

  it("refuses an application without a status history", () => {
    const empty = buildDatasetApplication({ history: [] });

    expect(() => assertValidDataset(buildDataset({ applications: [empty] }))).toThrow(
      /no status history/,
    );
  });

  it("refuses a status history that is not oldest first", () => {
    const reversed = buildDatasetApplication({
      history: [
        { status: "rejected", at: april },
        { status: "applied", at: march },
      ],
    });

    expect(() => assertValidDataset(buildDataset({ applications: [reversed] }))).toThrow(
      /oldest first/,
    );
  });

  it("refuses an application archived before it was recorded", () => {
    const early = buildDatasetApplication({ archivedAt: new Date("2026-01-01T00:00:00.000Z") });

    expect(() => assertValidDataset(buildDataset({ applications: [early] }))).toThrow(
      /archived before/,
    );
  });

  it.each([
    ["an unknown document", { document: "letter", version: 0 }],
    ["a version past the last", { document: "cv", version: 2 }],
    ["a negative version", { document: "cv", version: -1 }],
  ])("refuses an attachment of %s", (_, attachment) => {
    const attaching = buildDatasetApplication({ attachments: [attachment] });

    expect(() => assertValidDataset(buildDataset({ applications: [attaching] }))).toThrow(
      /does not exist/,
    );
  });

  it("refuses a document attached twice to one application", () => {
    const twice = buildDatasetApplication({
      attachments: [
        { document: "cv", version: 0 },
        { document: "cv", version: 1 },
      ],
    });

    expect(() => assertValidDataset(buildDataset({ applications: [twice] }))).toThrow(/twice/);
  });
});
