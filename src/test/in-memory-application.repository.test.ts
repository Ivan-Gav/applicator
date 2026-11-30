import { beforeEach, describe, expect, it } from "vitest";
import type { ApplicationRepository } from "@/domain/application/repository";
import { buildStatusTransition } from "@/domain/application/rules";
import {
  type CreateApplication,
  type CreateApplicationInput,
  createApplicationSchema,
} from "@/domain/application/schema";
import { InMemoryApplicationRepository } from "./in-memory-application.repository";

const ALICE = "00000000-0000-4000-8000-00000000000a";
const BOB = "00000000-0000-4000-8000-00000000000b";
const createdAt = new Date("2026-09-01T10:00:00.000Z");
const friday = new Date("2026-09-04T22:00:00.000Z");
const monday = new Date("2026-09-07T22:00:00.000Z");

function buildInput(overrides: Partial<CreateApplicationInput> = {}): CreateApplication {
  return createApplicationSchema.parse({
    companyName: "Acme",
    positionTitle: "Engineer",
    ...overrides,
  });
}

let repository: InMemoryApplicationRepository;

beforeEach(() => {
  repository = new InMemoryApplicationRepository(() => createdAt);
});

describe("InMemoryApplicationRepository", () => {
  it("returns the created application with an id and every field as given", async () => {
    const given = buildInput({
      status: "interview",
      appliedAt: new Date("2026-08-31T22:00:00.000Z"),
      city: "Berlin",
    });

    const { id, statusChangedAt, lastContactAt, archivedAt, ...created } = await repository.create(
      ALICE,
      given,
    );

    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created).toEqual(given);
    expect(statusChangedAt).toEqual(createdAt);
    expect(lastContactAt).toBeNull();
    expect(archivedAt).toBeNull();
  });

  it("lists a created application exactly as create returned it", async () => {
    const created = await repository.create(ALICE, buildInput());

    await expect(repository.listActive(ALICE)).resolves.toEqual([created]);
  });

  it("lists the most recently created application first", async () => {
    const older = await repository.create(ALICE, buildInput({ companyName: "Older" }));
    const newer = await repository.create(ALICE, buildInput({ companyName: "Newer" }));

    const ids = (await repository.listActive(ALICE)).map(({ id }) => id);

    expect(ids).toEqual([newer.id, older.id]);
  });

  it("lists only the user's own applications", async () => {
    const alices = await repository.create(ALICE, buildInput());
    const bobs = await repository.create(BOB, buildInput());

    await expect(repository.listActive(ALICE)).resolves.toEqual([alices]);
    await expect(repository.listActive(BOB)).resolves.toEqual([bobs]);
  });

  it("lists nothing for a user who has created nothing", async () => {
    await expect(repository.listActive(ALICE)).resolves.toEqual([]);
    await expect(repository.listArchived(ALICE)).resolves.toEqual([]);
  });

  it("finds an application by id, and nothing of another user's", async () => {
    const created = await repository.create(ALICE, buildInput());

    await expect(repository.find(ALICE, created.id)).resolves.toEqual(created);
    await expect(repository.find(BOB, created.id)).resolves.toBeNull();
    await expect(
      repository.find(ALICE, "00000000-0000-4000-8000-0000000000ff"),
    ).resolves.toBeNull();
  });

  it("lists each value of the user's own applications once, archived ones included, the most used first", async () => {
    const contract: ApplicationRepository = repository;
    await repository.create(ALICE, buildInput({ source: "Xing" }));
    await repository.create(ALICE, buildInput({ source: "LinkedIn" }));
    const archived = await repository.create(ALICE, buildInput({ source: "LinkedIn" }));
    await repository.archive(ALICE, archived.id, createdAt);
    await repository.create(ALICE, buildInput({ source: null }));
    await repository.create(BOB, buildInput({ source: "Indeed" }));

    await expect(contract.listDistinctValues(ALICE, "source")).resolves.toEqual([
      "LinkedIn",
      "Xing",
    ]);
    await expect(contract.listDistinctValues(ALICE, "companyName")).resolves.toEqual(["Acme"]);
  });
});

describe("update", () => {
  it("changes only the fields the patch carries", async () => {
    const created = await repository.create(ALICE, buildInput({ city: "Berlin", notes: "First" }));

    const updated = await repository.update(ALICE, created.id, { notes: "Second" });

    expect(updated).toEqual({ ...created, notes: "Second" });
    await expect(repository.find(ALICE, created.id)).resolves.toEqual(updated);
  });

  it("does not touch another user's application", async () => {
    const created = await repository.create(ALICE, buildInput({ notes: "Mine" }));

    await expect(repository.update(BOB, created.id, { notes: "Yours" })).resolves.toBeNull();
    expect((await repository.find(ALICE, created.id))?.notes).toBe("Mine");
  });
});

describe("recordStatusTransition", () => {
  it("stores the moved status and dates, and journals the move at its instant", async () => {
    const created = await repository.create(ALICE, buildInput({ status: "applied" }));
    const moved = buildStatusTransition(created, "screening", friday);

    await expect(repository.recordStatusTransition(ALICE, "applied", moved)).resolves.toBe(true);

    await expect(repository.find(ALICE, created.id)).resolves.toEqual(moved);
    await expect(repository.listStatusHistory(ALICE, created.id)).resolves.toEqual([
      { status: "applied", occurredAt: createdAt },
      { status: "screening", occurredAt: friday },
    ]);
  });

  it("stores only the transition's fields, whatever else the moved copy holds", async () => {
    const created = await repository.create(
      ALICE,
      buildInput({ status: "applied", notes: "Kept" }),
    );
    const moved = { ...buildStatusTransition(created, "screening", friday), notes: "Smuggled" };

    await repository.recordStatusTransition(ALICE, "applied", moved);

    expect((await repository.find(ALICE, created.id))?.notes).toBe("Kept");
  });

  it("stores nothing once the stored status is no longer the one moved from", async () => {
    const created = await repository.create(ALICE, buildInput({ status: "applied" }));
    await repository.recordStatusTransition(
      ALICE,
      "applied",
      buildStatusTransition(created, "rejected", friday),
    );

    const late = buildStatusTransition(created, "screening", monday);

    await expect(repository.recordStatusTransition(ALICE, "applied", late)).resolves.toBe(false);
    expect((await repository.find(ALICE, created.id))?.status).toBe("rejected");
  });

  it("journals a repeated interview at a new instant as its own round", async () => {
    const created = await repository.create(ALICE, buildInput({ status: "interview" }));
    const first = buildStatusTransition(created, "interview", friday);
    await repository.recordStatusTransition(ALICE, "interview", first);
    await repository.recordStatusTransition(
      ALICE,
      "interview",
      buildStatusTransition(first, "interview", monday),
    );

    const rounds = (await repository.listStatusHistory(ALICE, created.id)).map(
      ({ occurredAt }) => occurredAt,
    );
    expect(rounds).toEqual([createdAt, friday, monday]);
  });

  it("does not move another user's application", async () => {
    const created = await repository.create(ALICE, buildInput({ status: "applied" }));

    await expect(
      repository.recordStatusTransition(
        BOB,
        "applied",
        buildStatusTransition(created, "screening", friday),
      ),
    ).resolves.toBe(false);
    expect((await repository.find(ALICE, created.id))?.status).toBe("applied");
  });
});

describe("archive and unarchive", () => {
  it("moves an application between the active and the archived list", async () => {
    const created = await repository.create(ALICE, buildInput());

    await repository.archive(ALICE, created.id, friday);

    await expect(repository.listActive(ALICE)).resolves.toEqual([]);
    await expect(repository.listArchived(ALICE)).resolves.toEqual([
      { ...created, archivedAt: friday },
    ]);

    await repository.unarchive(ALICE, created.id);

    await expect(repository.listActive(ALICE)).resolves.toEqual([created]);
    await expect(repository.listArchived(ALICE)).resolves.toEqual([]);
  });

  it("keeps the first archiving time when archived again", async () => {
    const created = await repository.create(ALICE, buildInput());

    await repository.archive(ALICE, created.id, friday);
    await repository.archive(ALICE, created.id, monday);

    expect((await repository.find(ALICE, created.id))?.archivedAt).toEqual(friday);
  });

  it("leaves the status alone", async () => {
    const created = await repository.create(ALICE, buildInput({ status: "rejected" }));

    await repository.archive(ALICE, created.id, friday);

    expect((await repository.find(ALICE, created.id))?.status).toBe("rejected");
    await expect(repository.listStatusHistory(ALICE, created.id)).resolves.toHaveLength(1);
  });

  it("does not archive another user's application", async () => {
    const created = await repository.create(ALICE, buildInput());

    await repository.archive(BOB, created.id, friday);

    await expect(repository.listActive(ALICE)).resolves.toEqual([created]);
  });
});

describe("delete", () => {
  it("removes the application and its history", async () => {
    const created = await repository.create(ALICE, buildInput());

    await repository.delete(ALICE, created.id);

    await expect(repository.find(ALICE, created.id)).resolves.toBeNull();
    await expect(repository.listStatusHistory(ALICE, created.id)).resolves.toEqual([]);
  });

  it("does not delete another user's application", async () => {
    const created = await repository.create(ALICE, buildInput());

    await repository.delete(BOB, created.id);

    await expect(repository.find(ALICE, created.id)).resolves.toEqual(created);
  });
});

describe("listStatusHistory", () => {
  it("lists the moves oldest first, by when they happened rather than when recorded", async () => {
    const created = await repository.create(ALICE, buildInput({ status: "applied" }));
    const screening = buildStatusTransition(created, "screening", monday);
    await repository.recordStatusTransition(ALICE, "applied", screening);
    // A day picked earlier than the previous move still sorts by its own instant.
    await repository.recordStatusTransition(
      ALICE,
      "screening",
      buildStatusTransition(screening, "rejected", friday),
    );

    const statuses = (await repository.listStatusHistory(ALICE, created.id)).map(
      ({ status }) => status,
    );
    expect(statuses).toEqual(["applied", "rejected", "screening"]);
  });

  it("shows another user nothing", async () => {
    const created = await repository.create(ALICE, buildInput());

    await expect(repository.listStatusHistory(BOB, created.id)).resolves.toEqual([]);
  });
});

describe("listWithStatusHistory", () => {
  it("lists every application of the user, archived ones too, newest first, each with its history", async () => {
    const older = await repository.create(ALICE, buildInput({ companyName: "Older" }));
    await repository.recordStatusTransition(
      ALICE,
      "draft",
      buildStatusTransition(older, "applied", friday),
    );
    const newer = await repository.create(ALICE, buildInput({ companyName: "Newer" }));
    await repository.archive(ALICE, newer.id, monday);
    await repository.create(BOB, buildInput({ companyName: "Bob's" }));

    const listed = await repository.listWithStatusHistory(ALICE);

    expect(listed.map(({ application }) => application.companyName)).toEqual(["Newer", "Older"]);
    expect(listed[0]?.application.archivedAt).toEqual(monday);
    expect(listed[1]?.history).toEqual([
      { status: "draft", occurredAt: createdAt },
      { status: "applied", occurredAt: friday },
    ]);
  });
});
