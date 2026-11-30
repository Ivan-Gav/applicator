import { describe, expect, it } from "vitest";
import { buildDocument, buildVersion } from "@/test/document.fixture";
import { getCurrentVersion, hasVersions, getLastUploadedAt, findUnreferencedFiles } from "./rules";

const first = buildVersion({ id: "v1", uploadedAt: new Date("2026-09-01T10:00:00Z") });
const second = buildVersion({ id: "v2", uploadedAt: new Date("2026-10-01T10:00:00Z") });

describe("currentVersion and lastUploadedAt", () => {
  it("are the newest version and its upload", () => {
    const document = buildDocument({ versions: [second, first] });

    expect(getCurrentVersion(document)).toBe(second);
    expect(getLastUploadedAt(document)).toEqual(new Date("2026-10-01T10:00:00Z"));
  });

  it("refuse a document without versions, which cannot exist", () => {
    expect(() => getCurrentVersion(buildDocument({ versions: [] }))).toThrow(/no versions/);
  });
});

describe("hasVersions", () => {
  it("is false for a single file without a label, true from a second file or a label on", () => {
    expect(hasVersions(buildDocument({ versions: [first] }))).toBe(false);
    expect(hasVersions(buildDocument({ versions: [second, first] }))).toBe(true);
    expect(hasVersions(buildDocument({ versions: [buildVersion({ label: "short" })] }))).toBe(true);
  });
});

describe("findUnreferencedFiles", () => {
  const now = new Date("2026-10-21T12:00:00Z");
  const getHoursAgo = (hours: number) => new Date(now.getTime() - hours * 60 * 60 * 1000);

  it("keeps the files no row names that are older than an hour, oldest first", () => {
    const files = [
      { key: "u/referenced", createdAt: getHoursAgo(48) },
      { key: "u/orphan-recent", createdAt: getHoursAgo(2) },
      { key: "u/orphan-old", createdAt: getHoursAgo(30) },
    ];

    expect(findUnreferencedFiles(files, new Set(["u/referenced"]), now)).toEqual([
      { key: "u/orphan-old", createdAt: getHoursAgo(30) },
      { key: "u/orphan-recent", createdAt: getHoursAgo(2) },
    ]);
  });

  it("leaves a file younger than an hour, whose row may not be stored yet", () => {
    const files = [
      { key: "u/uploading", createdAt: getHoursAgo(0.5) },
      { key: "u/exactly-an-hour", createdAt: getHoursAgo(1) },
    ];

    expect(findUnreferencedFiles(files, new Set(), now).map((file) => file.key)).toEqual([
      "u/exactly-an-hour",
    ]);
  });
});
