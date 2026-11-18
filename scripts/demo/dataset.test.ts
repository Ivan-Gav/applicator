import { describe, expect, it } from "vitest";
import { applicationStatuses } from "@/domain/application/model";
import { assertValidDataset } from "@/domain/dataset/rules";
import { demoDataset } from "./dataset";

const now = new Date("2026-11-11T12:00:00.000Z");
const dataset = demoDataset(now);
const dayMs = 24 * 60 * 60 * 1000;

const currentStatus = (history: (typeof dataset.applications)[number]["history"]) =>
  history.at(-1)?.status;

describe("demoDataset", () => {
  it("can be written as it stands", () => {
    expect(() => assertValidDataset(dataset)).not.toThrow();
  });

  it("dates everything in the past, over several months", () => {
    const instants = dataset.applications.flatMap((application) =>
      application.history.map((step) => step.at.getTime()),
    );

    expect(Math.max(...instants)).toBeLessThan(now.getTime());
    expect(now.getTime() - Math.min(...instants)).toBeGreaterThan(150 * dayMs);
  });

  it("ends most applications in rejection and reaches every status", () => {
    const current = dataset.applications.map((application) => currentStatus(application.history));
    const reached = new Set(
      dataset.applications.flatMap((application) => application.history.map((step) => step.status)),
    );

    expect(current.filter((status) => status === "rejected").length).toBeGreaterThan(
      dataset.applications.length / 2,
    );
    expect([...reached].sort()).toEqual([...applicationStatuses].sort());
  });

  it("carries no contact details and no links", () => {
    for (const { fields } of dataset.applications) {
      expect(fields.contact?.email ?? null).toBeNull();
      expect(fields.contact?.phone ?? null).toBeNull();
      expect(fields.contact?.url ?? null).toBeNull();
      expect(fields.sourceUrl ?? null).toBeNull();
      expect(fields.applicationUrl ?? null).toBeNull();
    }
  });

  it("attaches to each application a version uploaded before it was sent", () => {
    const uploaded = new Map(
      dataset.documents.map((document) => [
        document.key,
        document.versions.map((version) => version.uploadedAt),
      ]),
    );

    for (const { history, attachments } of dataset.applications) {
      const sent = history[0]?.at ?? now;
      for (const { document, version } of attachments) {
        expect(uploaded.get(document)?.[version]?.getTime()).toBeLessThanOrEqual(sent.getTime());
      }
    }
  });
});
