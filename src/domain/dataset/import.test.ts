import { describe, expect, it } from "vitest";
import type { ApplicationWithHistory } from "@/domain/application/model";
import { MS_PER_DAY } from "@/lib/calendar-day";
import { buildApplication } from "@/test/application.fixture";
import {
  ImportProblemKind,
  readImportedApplication,
  summarizeImport,
  toStatusSteps,
  UNDATED_STATUS_DAYS_AFTER_FIRST_STEP,
} from "./import";
import type { DatasetStatusStep } from "./model";

const now = new Date("2026-12-13T10:00:00Z");
const appliedAt = new Date("2026-07-03T00:00:00Z");
const interviewAt = new Date("2026-07-07T12:52:47Z");
const rejectedAt = new Date("2026-07-21T12:47:17Z");
const undatedAt = new Date(appliedAt.getTime() + UNDATED_STATUS_DAYS_AFTER_FIRST_STEP * MS_PER_DAY);

function buildRecord(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    companyName: "Acme",
    positionTitle: "Engineer",
    status: "rejected",
    appliedAt: "2026-07-03",
    statusHistory: [
      { status: "applied", at: "2026-07-03T00:00:00Z" },
      { status: "interview", at: "2026-07-07T12:52:47Z" },
      { status: "rejected", at: "2026-07-21T12:47:17Z" },
    ],
    ...overrides,
  };
}

describe("toStatusSteps", () => {
  it("keeps a history that ends with the current status, in its order", () => {
    const history: DatasetStatusStep[] = [
      { status: "applied", at: appliedAt },
      { status: "interview", at: interviewAt },
      { status: "rejected", at: rejectedAt },
    ];

    expect(toStatusSteps(history, "rejected", now)).toEqual(history);
  });

  it("records the current status at the import instant when the history is empty", () => {
    expect(toStatusSteps([], "draft", now)).toEqual([{ status: "draft", at: now }]);
  });

  it("adds a current status the history does not reach, dated after the first step", () => {
    const history: DatasetStatusStep[] = [{ status: "applied", at: appliedAt }];

    expect(toStatusSteps(history, "rejected", now)).toEqual([
      { status: "applied", at: appliedAt },
      { status: "rejected", at: undatedAt },
    ]);
  });
});

describe("readImportedApplication", () => {
  it("reads the fields and the history, dated as the file states", () => {
    const reading = readImportedApplication(buildRecord(), now);

    expect(reading).toMatchObject({
      isOk: true,
      isCurrentStatusUndated: false,
      application: {
        fields: { companyName: "Acme", positionTitle: "Engineer" },
        history: [
          { status: "applied", at: appliedAt },
          { status: "interview", at: interviewAt },
          { status: "rejected", at: rejectedAt },
        ],
        archivedAt: null,
        attachments: [],
      },
    });
  });

  it("reads a draft without history", () => {
    const reading = readImportedApplication(
      buildRecord({ status: "draft", appliedAt: null, statusHistory: [] }),
      now,
    );

    expect(reading).toMatchObject({
      isOk: true,
      application: { history: [{ status: "draft", at: now }] },
    });
  });

  it("marks a current status the history does not reach", () => {
    const reading = readImportedApplication(
      buildRecord({ statusHistory: [{ status: "applied", at: "2026-07-03T00:00:00Z" }] }),
      now,
    );

    expect(reading).toMatchObject({ isOk: true, isCurrentStatusUndated: true });
  });

  it("reports every problem of a record at once", () => {
    const reading = readImportedApplication(
      buildRecord({
        positionTitle: "",
        workMode: "full time",
        bonus: 1,
        statusHistory: [
          { status: "applied", at: "yesterday" },
          { status: "hired", at: "2026-07-21T12:47:17Z" },
        ],
      }),
      now,
    );

    expect(reading.isOk).toBe(false);
    expect(reading.isOk ? [] : reading.problems).toEqual(
      expect.arrayContaining([
        { kind: ImportProblemKind.RejectedValue, field: "workMode", value: "full time" },
        { kind: ImportProblemKind.UnknownKey, key: "bonus" },
        { kind: ImportProblemKind.RejectedValue, field: "statusHistory[0].at", value: "yesterday" },
        { kind: ImportProblemKind.RejectedValue, field: "statusHistory[1].status", value: "hired" },
        { kind: ImportProblemKind.InvalidField, field: "positionTitle" },
      ]),
    );
  });

  it("refuses a history that is not oldest first", () => {
    const reading = readImportedApplication(
      buildRecord({
        statusHistory: [
          { status: "applied", at: "2026-07-03T00:00:00Z" },
          { status: "rejected", at: "2026-07-01T00:00:00Z" },
        ],
      }),
      now,
    );

    expect(reading).toEqual({
      isOk: false,
      problems: [{ kind: ImportProblemKind.HistoryNotOldestFirst }],
    });
  });

  it("refuses an undated current status that would come before the last step", () => {
    const reading = readImportedApplication(
      buildRecord({
        statusHistory: [
          { status: "applied", at: "2026-07-03T00:00:00Z" },
          { status: "interview", at: "2026-08-03T00:00:00Z" },
        ],
      }),
      now,
    );

    expect(reading).toEqual({
      isOk: false,
      problems: [{ kind: ImportProblemKind.HistoryNotOldestFirst }],
    });
  });

  it("refuses a record that is not an object", () => {
    expect(readImportedApplication([], now)).toEqual({
      isOk: false,
      problems: [{ kind: ImportProblemKind.NotAnObject }],
    });
  });
});

describe("summarizeImport", () => {
  function buildWithHistory(
    overrides: Parameters<typeof buildApplication>[0],
    statuses: ApplicationWithHistory["history"][number]["status"][],
  ): ApplicationWithHistory {
    return {
      application: buildApplication(overrides),
      history: statuses.map((status) => ({ status, occurredAt: appliedAt })),
    };
  }

  it("counts statuses, the applied range and the applications past applied", () => {
    const summary = summarizeImport([
      buildWithHistory({ status: "rejected", appliedAt: rejectedAt }, ["applied", "rejected"]),
      buildWithHistory({ status: "applied", appliedAt }, ["applied"]),
      buildWithHistory({ status: "draft", appliedAt: null }, ["draft"]),
    ]);

    expect(summary).toEqual({
      countByStatus: {
        draft: 1,
        applied: 1,
        screening: 0,
        assignment: 0,
        interview: 0,
        offer: 0,
        rejected: 1,
        withdrawn: 0,
      },
      appliedRange: { first: appliedAt, last: rejectedAt },
      movedPastAppliedCount: 1,
    });
  });

  it("has no applied range without an applied date", () => {
    expect(summarizeImport([]).appliedRange).toBeNull();
  });
});
