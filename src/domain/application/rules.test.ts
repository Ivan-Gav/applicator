import { describe, expect, it } from "vitest";
import { buildApplication } from "@/test/application.fixture";
import { applicationStatuses, SalaryRangeKind } from "./model";
import {
  findApplicationsToCompany,
  countDaysSinceContact,
  countDaysWithoutResponse,
  isAppliedDateRequired,
  isClosedStatus,
  isWaitingStatus,
  isLikelyTransition,
  getLikelyNextStatuses,
  getOtherNextStatuses,
  getSalaryRangeShape,
  buildStatusTransition,
  groupNextStatuses,
  isStatusChange,
  isAnotherRound,
} from "./rules";

describe("getLikelyNextStatuses", () => {
  it.each(applicationStatuses)("lists from %s exactly what isLikelyTransition expects", (from) => {
    expect(getLikelyNextStatuses(from)).toEqual(
      applicationStatuses.filter((to) => isLikelyTransition(from, to)),
    );
  });

  it("lists the likely moves in process order", () => {
    expect(getLikelyNextStatuses("applied")).toEqual([
      "screening",
      "assignment",
      "interview",
      "rejected",
      "withdrawn",
    ]);
    expect(getLikelyNextStatuses("interview")).toEqual([
      "assignment",
      "interview",
      "offer",
      "rejected",
      "withdrawn",
    ]);
  });

  it("expects another round of interviews, but no other status twice", () => {
    for (const status of applicationStatuses) {
      expect(isLikelyTransition(status, status)).toBe(status === "interview");
    }
  });
});

describe("getOtherNextStatuses", () => {
  it.each(applicationStatuses)(
    "offers from %s, with the likely ones, every other status exactly once",
    (from) => {
      const offered = [...getLikelyNextStatuses(from), ...getOtherNextStatuses(from)];

      expect(new Set(offered).size).toBe(offered.length);
      expect(offered.filter((to) => to !== from).toSorted()).toEqual(
        applicationStatuses.filter((to) => to !== from).toSorted(),
      );
    },
  );

  it("still offers every other status from a closed one, as an offer can follow a rejection", () => {
    expect(getOtherNextStatuses("rejected")).toEqual(
      applicationStatuses.filter((status) => status !== "rejected"),
    );
  });
});

describe("groupNextStatuses", () => {
  it.each(applicationStatuses)(
    "offers applications all in %s that status's own moves",
    (status) => {
      expect(groupNextStatuses([status, status])).toEqual({
        likely: getLikelyNextStatuses(status),
        other: getOtherNextStatuses(status),
      });
    },
  );

  it("offers applications in different statuses every status in process order, none likely", () => {
    expect(groupNextStatuses(["applied", "interview", "applied"])).toEqual({
      likely: [],
      other: applicationStatuses,
    });
  });

  it("offers every status when there is no application", () => {
    expect(groupNextStatuses([])).toEqual({ likely: [], other: applicationStatuses });
  });
});

describe("isStatusChange", () => {
  it("counts a move to another status", () => {
    expect(isStatusChange("applied", "screening", { isAnotherRound: false })).toBe(true);
  });

  it("counts another round of a status that repeats, when one is asked for", () => {
    expect(isStatusChange("interview", "interview", { isAnotherRound: true })).toBe(true);
  });

  it("does not count staying in a status that repeats when no other round is asked for", () => {
    expect(isStatusChange("interview", "interview", { isAnotherRound: false })).toBe(false);
  });

  it("does not count staying in a status that does not repeat, whatever is asked for", () => {
    expect(isStatusChange("rejected", "rejected", { isAnotherRound: true })).toBe(false);
  });
});

describe("isAnotherRound", () => {
  it("is another round when every application is already in a status that repeats", () => {
    expect(isAnotherRound(["interview", "interview"], "interview")).toBe(true);
  });

  it("is a plain move when only some are already in it", () => {
    expect(isAnotherRound(["applied", "interview"], "interview")).toBe(false);
  });

  it("is a plain move for a status that does not repeat", () => {
    expect(isAnotherRound(["rejected"], "rejected")).toBe(false);
  });

  it("is a plain move for no application", () => {
    expect(isAnotherRound([], "interview")).toBe(false);
  });
});

describe("isClosedStatus", () => {
  it.each(applicationStatuses)("calls %s closed only if it is rejected or withdrawn", (status) => {
    expect(isClosedStatus(status)).toBe(status === "rejected" || status === "withdrawn");
  });
});

describe("isWaitingStatus", () => {
  it.each([
    ["draft", false],
    ["applied", true],
    ["screening", true],
    ["assignment", true],
    ["interview", true],
    ["offer", false],
    ["rejected", false],
    ["withdrawn", false],
  ] as const)("answers for %s: %s", (status, isExpected) => {
    expect(isWaitingStatus(status)).toBe(isExpected);
  });
});

describe("isAppliedDateRequired", () => {
  it.each(applicationStatuses)("requires the date for %s unless draft or withdrawn", (status) => {
    expect(isAppliedDateRequired(status)).toBe(status !== "draft" && status !== "withdrawn");
  });
});

describe("buildStatusTransition", () => {
  const at = new Date("2026-03-10T12:00:00Z");

  it("moves to any status, entered and contacted at the given time", () => {
    const result = buildStatusTransition(buildApplication({ status: "rejected" }), "offer", at);

    expect(result.status).toBe("offer");
    expect(result.statusChangedAt).toEqual(at);
    expect(result.lastContactAt).toEqual(at);
  });

  it("accepts a time in the past, as when a reply is recorded days later", () => {
    const friday = new Date("2026-03-06T00:00:00Z");

    const result = buildStatusTransition(
      buildApplication({ status: "applied" }),
      "screening",
      friday,
    );

    expect(result.statusChangedAt).toEqual(friday);
    expect(result.lastContactAt).toEqual(friday);
  });

  it("leaves every other field as it was", () => {
    const original = buildApplication({ status: "screening", notes: "Kept", archivedAt: at });

    expect(buildStatusTransition(original, "interview", at)).toEqual({
      ...original,
      status: "interview",
      statusChangedAt: at,
      lastContactAt: at,
    });
  });

  it("stamps appliedAt when the application is sent", () => {
    const draft = buildApplication({ status: "draft", appliedAt: null });

    expect(buildStatusTransition(draft, "applied", at).appliedAt).toEqual(at);
  });

  it.each(applicationStatuses.filter(isAppliedDateRequired))(
    "stamps a missing appliedAt on a move to %s",
    (status) => {
      const draft = buildApplication({ status: "draft", appliedAt: null });

      expect(buildStatusTransition(draft, status, at).appliedAt).toEqual(at);
    },
  );

  it("leaves a draft withdrawn before it was sent without appliedAt", () => {
    const draft = buildApplication({ status: "draft", appliedAt: null });

    expect(buildStatusTransition(draft, "withdrawn", at).appliedAt).toBeNull();
  });

  it("keeps appliedAt when a sent application is withdrawn", () => {
    const appliedAt = new Date("2026-03-01T09:00:00Z");

    expect(
      buildStatusTransition(buildApplication({ appliedAt }), "withdrawn", at).appliedAt,
    ).toEqual(appliedAt);
  });

  it("leaves appliedAt missing on a move to draft", () => {
    const undated = buildApplication({ status: "applied", appliedAt: null });

    expect(buildStatusTransition(undated, "draft", at).appliedAt).toBeNull();
  });

  it("keeps the date it was sent when it moves back to applied, as after a mis-click", () => {
    const appliedAt = new Date("2026-03-01T09:00:00Z");
    const rejected = buildApplication({ status: "rejected", appliedAt });

    expect(buildStatusTransition(rejected, "applied", at).appliedAt).toEqual(appliedAt);
  });

  it("keeps the original appliedAt on later moves", () => {
    const appliedAt = new Date("2026-03-01T09:00:00Z");
    const applied = buildApplication({ status: "applied", appliedAt });

    expect(buildStatusTransition(applied, "screening", at).appliedAt).toEqual(appliedAt);
  });

  it("does not mutate its argument", () => {
    const original = buildApplication({ status: "applied" });
    const snapshot = structuredClone(original);

    buildStatusTransition(original, "screening", at);

    expect(original).toEqual(snapshot);
  });

  it("returns a new object", () => {
    const original = buildApplication({ status: "interview" });

    expect(buildStatusTransition(original, "interview", at)).not.toBe(original);
  });
});

describe("countDaysWithoutResponse", () => {
  const now = new Date("2026-03-15T12:00:00Z");

  it("counts from lastContactAt when it is set", () => {
    const application = buildApplication({
      appliedAt: new Date("2026-03-01T12:00:00Z"),
      lastContactAt: new Date("2026-03-10T12:00:00Z"),
    });

    expect(countDaysWithoutResponse(application, now)).toBe(5);
  });

  it("falls back to appliedAt when there was no contact yet", () => {
    const application = buildApplication({
      appliedAt: new Date("2026-03-01T12:00:00Z"),
      lastContactAt: null,
    });

    expect(countDaysWithoutResponse(application, now)).toBe(14);
  });

  it("rounds partial days down", () => {
    const application = buildApplication({
      lastContactAt: new Date("2026-03-13T13:00:00Z"),
    });

    expect(countDaysWithoutResponse(application, now)).toBe(1);
  });

  it("never goes negative when the reference date is in the future", () => {
    const application = buildApplication({
      lastContactAt: new Date("2026-03-20T12:00:00Z"),
    });

    expect(countDaysWithoutResponse(application, now)).toBe(0);
  });

  it("returns null for an application that was never sent", () => {
    const draft = buildApplication({ status: "draft", appliedAt: null, lastContactAt: null });

    expect(countDaysWithoutResponse(draft, now)).toBeNull();
  });

  it.each(["applied", "screening", "assignment", "interview"] as const)(
    "counts while the status is %s",
    (status) => {
      const application = buildApplication({
        status,
        appliedAt: new Date("2026-03-01T12:00:00Z"),
      });

      expect(countDaysWithoutResponse(application, now)).toBe(14);
    },
  );

  it.each(["draft", "offer", "rejected", "withdrawn"] as const)("returns null at %s", (status) => {
    const application = buildApplication({
      status,
      appliedAt: new Date("2026-03-01T12:00:00Z"),
      lastContactAt: new Date("2026-03-10T12:00:00Z"),
    });

    expect(countDaysWithoutResponse(application, now)).toBeNull();
  });
});

describe("an archived application", () => {
  const now = new Date("2026-03-15T12:00:00Z");

  it.each(applicationStatuses)("does not wait at %s, but counts days since contact", (status) => {
    const archived = buildApplication({
      status,
      lastContactAt: new Date("2026-03-10T12:00:00Z"),
      archivedAt: now,
    });

    expect(countDaysWithoutResponse(archived, now)).toBeNull();
    expect(countDaysSinceContact(archived, now)).toBe(5);
  });

  it("counts from applying without a contact, and nothing with neither", () => {
    const appliedAt = new Date("2026-03-01T12:00:00Z");

    expect(countDaysSinceContact({ appliedAt, lastContactAt: null }, now)).toBe(14);
    expect(countDaysSinceContact({ appliedAt: null, lastContactAt: null }, now)).toBeNull();
  });
});

describe("getSalaryRangeShape", () => {
  it.each([
    [{ min: null, max: null }, { kind: SalaryRangeKind.Unknown }],
    [
      { min: 70_000, max: 70_000 },
      { kind: SalaryRangeKind.Exact, amount: 70_000 },
    ],
    [
      { min: 60_000, max: 70_000 },
      { kind: SalaryRangeKind.Between, min: 60_000, max: 70_000 },
    ],
    [
      { min: 60_000, max: null },
      { kind: SalaryRangeKind.From, min: 60_000 },
    ],
    [
      { min: null, max: 80_000 },
      { kind: SalaryRangeKind.UpTo, max: 80_000 },
    ],
    [
      { min: 0, max: 0 },
      { kind: SalaryRangeKind.Exact, amount: 0 },
    ],
  ])("reads %j as %j", (range, shape) => {
    expect(getSalaryRangeShape(range)).toEqual(shape);
  });
});

describe("findApplicationsToCompany", () => {
  const initech = buildApplication({ id: "1", companyName: "Initech GmbH" });
  const globex = buildApplication({ id: "2", companyName: "Globex" });
  const initechAgain = buildApplication({ id: "3", companyName: "  initech  gmbh." });

  it("finds the applications whose company name differs only in case, accents, punctuation and spacing", () => {
    expect(findApplicationsToCompany([initech, globex, initechAgain], "INITECH GmbH")).toEqual([
      initech,
      initechAgain,
    ]);
    expect(findApplicationsToCompany([globex], "Glöbex")).toEqual([globex]);
  });

  it("does not take a shorter name for the same company", () => {
    expect(findApplicationsToCompany([initech], "Initech")).toEqual([]);
  });
});
