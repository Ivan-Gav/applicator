import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_JOB_DESCRIPTION_LENGTH } from "@/domain/application/model";
import { createApplicationSchema } from "@/domain/application/schema";
import { InMemoryApplicationRepository } from "@/test/in-memory-application.repository";
import {
  type DescriptionPlan,
  DescriptionProblemKind,
  planDescriptions,
  writeDescriptions,
} from "./descriptions";

const ALICE = "00000000-0000-4000-8000-00000000000a";
const BOB = "00000000-0000-4000-8000-00000000000b";
const UNKNOWN_ID = "00000000-0000-4000-8000-0000000000ff";

let applications: InMemoryApplicationRepository;

beforeEach(() => {
  applications = new InMemoryApplicationRepository();
});

async function storeApplication(jobDescription: string | null = null, userId = ALICE) {
  const application = await applications.create(
    userId,
    createApplicationSchema.parse({
      companyName: "Acme",
      positionTitle: "Engineer",
      notes: "Kept",
      jobDescription,
    }),
  );
  return application.id;
}

function buildEntry(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    company: "Acme",
    appliedAt: "2026-12-01",
    result: "collected",
    markdown: "## The role",
    ...overrides,
  };
}

async function planAccepted(entries: readonly unknown[]): Promise<DescriptionPlan> {
  const check = await planDescriptions(applications, ALICE, entries);
  if (!check.isOk) {
    throw new Error(`Refused: ${JSON.stringify(check.problems)}`);
  }
  return check.plan;
}

describe("planDescriptions", () => {
  it("plans the collected entries only and counts the others by result", async () => {
    const newId = await storeApplication();
    const replacedId = await storeApplication("Old text");
    const skippedIds = [
      await storeApplication("Stays"),
      await storeApplication(),
      await storeApplication(),
      await storeApplication(),
    ];

    const plan = await planAccepted([
      buildEntry(newId),
      buildEntry(replacedId),
      buildEntry(skippedIds[0]!, { result: "gone", markdown: null }),
      buildEntry(skippedIds[1]!, { result: "gone", markdown: null }),
      buildEntry(skippedIds[2]!, { result: "blocked", markdown: null }),
      buildEntry(skippedIds[3]!, { result: "empty", markdown: null }),
    ]);

    expect(plan).toEqual({
      writes: [
        { applicationId: newId, patch: { jobDescription: "## The role" }, isReplacement: false },
        {
          applicationId: replacedId,
          patch: { jobDescription: "## The role" },
          isReplacement: true,
        },
      ],
      skippedCountByResult: { gone: 2, blocked: 1, empty: 1 },
    });
  });

  it("writes nothing", async () => {
    const id = await storeApplication("Old text");
    const before = applications.listAllStored();

    await planAccepted([buildEntry(id)]);

    expect(applications.listAllStored()).toEqual(before);
  });

  it("accepts a text of exactly the longest length", async () => {
    const id = await storeApplication();
    const markdown = "🚀".padEnd(MAX_JOB_DESCRIPTION_LENGTH, "x");

    const { writes } = await planAccepted([buildEntry(id, { markdown })]);

    expect(writes[0]?.patch.jobDescription).toBe(markdown);
  });

  it.each([
    ["a text over the limit", { markdown: "x".repeat(MAX_JOB_DESCRIPTION_LENGTH + 1) }, "TooLong"],
    ["a collected entry without text", { markdown: null }, "MissingText"],
    ["a collected entry with blank text", { markdown: " \n" }, "MissingText"],
    ["a text with a NUL character", { markdown: "a\u0000b" }, "UnstorableText"],
    ["a text with half of a surrogate pair", { markdown: "a\ud800b" }, "UnstorableText"],
    ["another entry with text", { result: "gone" }, "UnexpectedText"],
    ["an unknown result", { result: "lost" }, "Malformed"],
    ["an entry without markdown", { markdown: undefined }, "Malformed"],
    ["an id of the wrong form", { id: "1" }, "Malformed"],
  ] as const)("refuses %s", async (_case, overrides, kind) => {
    const id = await storeApplication();

    await expect(
      planDescriptions(applications, ALICE, [buildEntry(id, overrides)]),
    ).resolves.toEqual({
      isOk: false,
      problems: [{ index: 0, kind: DescriptionProblemKind[kind] }],
    });
  });

  it("reports the problems of every entry at once, skipped entries included", async () => {
    const id = await storeApplication();
    const idOfBob = await storeApplication(null, BOB);

    const check = await planDescriptions(applications, ALICE, [
      buildEntry(id),
      buildEntry(UNKNOWN_ID, { result: "gone", markdown: null }),
      buildEntry(idOfBob),
      buildEntry(id),
      "text",
    ]);

    expect(check).toEqual({
      isOk: false,
      problems: [
        { index: 1, kind: DescriptionProblemKind.UnknownApplication },
        { index: 2, kind: DescriptionProblemKind.UnknownApplication },
        { index: 3, kind: DescriptionProblemKind.RepeatedId },
        { index: 4, kind: DescriptionProblemKind.Malformed },
      ],
    });
  });
});

describe("writeDescriptions", () => {
  it("changes the description only, and leaves skipped applications as they were", async () => {
    const id = await storeApplication();
    const skippedId = await storeApplication("Stays");
    const before = await applications.find(ALICE, id);
    const { writes } = await planAccepted([
      buildEntry(id),
      buildEntry(skippedId, { result: "gone", markdown: null }),
    ]);

    await expect(writeDescriptions(applications, ALICE, writes)).resolves.toEqual({
      written: writes,
      error: null,
    });

    await expect(applications.find(ALICE, id)).resolves.toEqual({
      ...before,
      jobDescription: "## The role",
    });
    await expect(applications.find(ALICE, skippedId)).resolves.toMatchObject({
      jobDescription: "Stays",
    });
  });

  it("leaves the same result when the file is loaded again", async () => {
    const entries = [buildEntry(await storeApplication())];
    const first = await planAccepted(entries);
    await writeDescriptions(applications, ALICE, first.writes);
    const afterFirst = applications.listAllStored();

    const second = await planAccepted(entries);
    await writeDescriptions(applications, ALICE, second.writes);

    expect(second.writes).toMatchObject([{ isReplacement: true }]);
    expect(applications.listAllStored()).toEqual(afterFirst);
  });

  it("stops at an application deleted since the check and returns what was written", async () => {
    const ids = [await storeApplication(), await storeApplication(), await storeApplication()];
    const { writes } = await planAccepted(ids.map((id) => buildEntry(id)));
    await applications.delete(ALICE, ids[1]!);

    const { written, error } = await writeDescriptions(applications, ALICE, writes);

    expect(written).toEqual([writes[0]]);
    expect(error?.message).toContain(ids[1]);
    await expect(applications.find(ALICE, ids[2]!)).resolves.toMatchObject({
      jobDescription: null,
    });
  });

  it("returns the storage failure that stopped it", async () => {
    const { writes } = await planAccepted([buildEntry(await storeApplication())]);
    const storageError = new Error("Unreachable");
    vi.spyOn(applications, "update").mockRejectedValueOnce(storageError);

    const { written, error } = await writeDescriptions(applications, ALICE, writes);

    expect(written).toEqual([]);
    expect(error?.cause).toBe(storageError);
  });
});
