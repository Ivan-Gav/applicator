import { describe, expect, it } from "vitest";
import { buildApplication } from "@/test/application.fixture";
import { buildDocument, buildVersion } from "@/test/document.fixture";
import { messages } from "@/ui/messages";
import { toDocumentRowData } from "./document-row-data";

const t = messages.documents.versions;

const original = buildVersion({
  id: "v1",
  storageKey: "user-a/key-1",
  fileName: "cv.pdf",
  uploadedAt: new Date("2026-09-01T09:00:00Z"),
});
const revised = buildVersion({
  id: "v2",
  storageKey: "user-a/key-2",
  fileName: "cv-ats.pdf",
  label: "ats",
  uploadedAt: new Date("2026-10-01T09:00:00Z"),
});

function buildRow(versions = [revised, original]) {
  return toDocumentRowData(
    buildDocument({ id: "d1", title: "CV", type: "cv", language: "de", versions }),
    (id) => `/files/${id}`,
    (id) => `/files/${id}?open`,
    [],
    (id) => `/applications/${id}`,
  );
}

describe("toDocumentRowData", () => {
  it("keeps what the row shows, with each version's addresses, newest first", () => {
    expect(buildRow()).toEqual({
      id: "d1",
      title: "CV",
      type: "cv",
      language: "de",
      hasVersions: true,
      uses: [],
      versions: [
        {
          id: "v2",
          name: "ats",
          fileName: "cv-ats.pdf",
          format: "pdf",
          sizeBytes: revised.sizeBytes,
          uploadedAt: revised.uploadedAt,
          open: "/files/v2?open",
          download: "/files/v2",
        },
        {
          id: "v1",
          name: t.original,
          fileName: "cv.pdf",
          format: "pdf",
          sizeBytes: original.sizeBytes,
          uploadedAt: original.uploadedAt,
          open: "/files/v1?open",
          download: "/files/v1",
        },
      ],
    });
  });

  it("sends the browser no storage key", () => {
    const sent = JSON.stringify(buildRow());

    expect(sent).not.toContain("user-a/key");
    expect(sent).not.toContain("storageKey");
  });

  it("numbers later unlabelled versions, and has none to tell apart for a lone unlabelled file", () => {
    expect(
      buildRow([buildVersion({ id: "v2" }), buildVersion({ id: "v1" })]).versions.map(
        (v) => v.name,
      ),
    ).toEqual([t.numbered(2), t.original]);
    expect(buildRow([original]).hasVersions).toBe(false);
  });

  it("lists the applications holding this document, in the order given, each with the version sent", () => {
    const acme = buildApplication({ id: "a1", companyName: "Acme", status: "interview" });
    const globex = buildApplication({
      id: "a2",
      companyName: "Globex",
      positionTitle: "Lead",
      status: "rejected",
      archivedAt: new Date("2026-10-05T09:00:00Z"),
    });
    const elsewhere = buildApplication({ id: "a3", companyName: "Initech" });
    const row = toDocumentRowData(
      buildDocument({ id: "d1", versions: [revised, original] }),
      (id) => `/files/${id}`,
      (id) => `/files/${id}?open`,
      [
        { documentId: "d1", versionId: "v1", application: globex },
        { documentId: "d9", versionId: "v9", application: elsewhere },
        { documentId: "d1", versionId: "v2", application: acme },
      ],
      (id) => `/applications/${id}`,
    );

    expect(row.uses).toEqual([
      {
        applicationId: "a2",
        href: "/applications/a2",
        companyName: "Globex",
        positionTitle: "Lead",
        status: "rejected",
        isArchived: true,
        version: t.original,
      },
      {
        applicationId: "a1",
        href: "/applications/a1",
        companyName: "Acme",
        positionTitle: "Engineer",
        status: "interview",
        isArchived: false,
        version: "ats",
      },
    ]);
  });

  it("names no version sent for a document without versions to tell apart", () => {
    const row = toDocumentRowData(
      buildDocument({ id: "d1", versions: [original] }),
      (id) => `/files/${id}`,
      (id) => `/files/${id}?open`,
      [{ documentId: "d1", versionId: "v1", application: buildApplication() }],
      (id) => `/applications/${id}`,
    );

    expect(row.uses.map((use) => use.version)).toEqual([null]);
  });
});
