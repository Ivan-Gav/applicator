import { describe, expect, it } from "vitest";
import { buildDocument, buildVersion } from "@/test/document.fixture";
import { messages } from "@/ui/messages";
import { toAttachableDocuments } from "./attachable-documents";

const t = messages.documents.versions;
const now = new Date("2026-11-08T12:00:00Z");
const buildOpenHref = (id: string) => `/files/${id}?open`;

const cv = buildDocument({
  id: "cv",
  title: "CV",
  versions: [
    buildVersion({ id: "cv-2", label: "ats", uploadedAt: new Date("2026-10-02T09:00:00Z") }),
    buildVersion({ id: "cv-1", uploadedAt: new Date("2025-08-12T09:00:00Z") }),
  ],
});
const letter = buildDocument({
  id: "letter",
  type: "cover_letter",
  title: "Letter",
  versions: [buildVersion({ id: "letter-1", uploadedAt: new Date("2026-10-20T09:00:00Z") })],
});

describe("toAttachableDocuments", () => {
  it("lists the newest upload first, each with its versions newest first", () => {
    const [first, second] = toAttachableDocuments(
      [cv, letter],
      buildOpenHref,
      "Europe/Berlin",
      now,
    );

    expect(first).toEqual({
      id: "letter",
      title: "Letter",
      type: "cover_letter",
      uploadedOn: "20 Oct",
      versions: [
        {
          id: "letter-1",
          name: t.original,
          uploadedOn: "20 Oct 2026",
          open: "/files/letter-1?open",
        },
      ],
      hasVersions: false,
    });
    expect(second?.versions.map(({ id, name }) => [id, name])).toEqual([
      ["cv-2", "ats"],
      ["cv-1", t.original],
    ]);
    expect(second?.hasVersions).toBe(true);
  });

  it("sends the browser no storage key and no file details", () => {
    const sent = JSON.stringify(toAttachableDocuments([cv], buildOpenHref, "Europe/Berlin", now));

    expect(sent).not.toContain("storageKey");
    expect(sent).not.toContain(cv.versions[0]?.storageKey);
    expect(sent).not.toContain("cv.pdf");
  });
});
