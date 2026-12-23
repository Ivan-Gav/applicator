import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApplicationRepositoryForRequest } from "@/adapters/supabase/application.repository";
import { ReadOnlyAccountError } from "@/app/auth/_utils/read-only-account-error";
import { requireUser } from "@/app/auth/_utils/require-user";
import { routes, buildSignInPath } from "@/app/routes";
import { type Application, StatusChangeFailure } from "@/domain/application/model";
import { buildStatusTransition } from "@/domain/application/rules";
import { createApplicationSchema, MAX_BULK_APPLICATIONS } from "@/domain/application/schema";
import { InMemoryApplicationRepository } from "@/test/in-memory-application.repository";
import {
  archiveApplication,
  archiveApplications,
  changeApplicationStatus,
  changeApplicationsStatus,
  createApplication,
  deleteApplication,
  deleteApplications,
  unarchiveApplication,
  unarchiveApplications,
  updateApplication,
} from "./actions";

vi.mock("@/adapters/supabase/application.repository", () => ({
  createApplicationRepositoryForRequest: vi.fn(),
}));
vi.mock("@/app/auth/_utils/require-user", () => ({ requireUser: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));

// redirect() and notFound() end the action by throwing; the mocks do the same
// so that nothing after them can run unnoticed.
class Redirected extends Error {
  constructor(readonly to: string) {
    super(`redirected to ${to}`);
  }
}
class NotFound extends Error {}

const sessionUser = {
  id: "00000000-0000-4000-8000-00000000000a",
  email: "ivan@example.test",
  isReadOnly: false,
  timeZone: null,
};
const INTRUDER = "00000000-0000-4000-8000-00000000000b";
const MISSING_ID = "00000000-0000-4000-8000-0000000000ff";
const createdAt = new Date("2026-09-01T10:00:00.000Z");
const friday = new Date("2026-09-04T22:00:00.000Z");

const valid = {
  companyName: "Acme",
  positionTitle: "Engineer",
  status: "applied",
  appliedAt: createdAt,
};

// Document versions by id: the user's CV in two versions and letter, and the intruder's CV.
const CV_ORIGINAL = "00000000-0000-4000-8000-0000000000e1";
const CV_REVISED = "00000000-0000-4000-8000-0000000000e2";
const LETTER = "00000000-0000-4000-8000-0000000000e3";
const THEIR_CV = "00000000-0000-4000-8000-0000000000e4";
const versions = new Map([
  [CV_ORIGINAL, { userId: sessionUser.id, documentId: "00000000-0000-4000-8000-0000000000d1" }],
  [CV_REVISED, { userId: sessionUser.id, documentId: "00000000-0000-4000-8000-0000000000d1" }],
  [LETTER, { userId: sessionUser.id, documentId: "00000000-0000-4000-8000-0000000000d2" }],
  [THEIR_CV, { userId: INTRUDER, documentId: "00000000-0000-4000-8000-0000000000d3" }],
]);

let repository: InMemoryApplicationRepository;

beforeEach(() => {
  repository = new InMemoryApplicationRepository(
    () => createdAt,
    (userId, versionId) => {
      const version = versions.get(versionId);
      return Promise.resolve(version?.userId === userId ? version : null);
    },
  );
  vi.mocked(createApplicationRepositoryForRequest).mockResolvedValue(repository);
  vi.mocked(requireUser).mockResolvedValue(sessionUser);
  vi.mocked(redirect).mockImplementation((to: string) => {
    throw new Redirected(to);
  });
  vi.mocked(notFound).mockImplementation(() => {
    throw new NotFound();
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

function seedApplication(overrides: Record<string, unknown> = {}, owner = sessionUser.id) {
  return repository.create(owner, createApplicationSchema.parse({ ...valid, ...overrides }));
}

function findStored(id: string) {
  return repository.find(sessionUser.id, id);
}

function mockSignedOut() {
  vi.mocked(requireUser).mockImplementation(() => {
    throw new Redirected(buildSignInPath());
  });
}

describe("createApplication", () => {
  it("stores a valid application for the signed-in user and returns to the list", async () => {
    await expect(createApplication(valid)).rejects.toEqual(new Redirected(routes.applications));

    const entries = repository.listAllStored();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.userId).toBe(sessionUser.id);
    expect(entries[0]?.application).toMatchObject(valid);
    expect(revalidatePath).toHaveBeenCalledWith(routes.applications);
  });

  it("returns the invalid fields and stores nothing", async () => {
    await expect(
      createApplication({ companyName: " ", positionTitle: "Engineer", applicationUrl: "nope" }),
    ).resolves.toEqual({ invalidFields: ["companyName", "applicationUrl"] });

    expect(repository.listAllStored()).toEqual([]);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("refuses a status other than draft without the applied date", async () => {
    await expect(createApplication({ ...valid, appliedAt: null })).resolves.toEqual({
      invalidFields: ["appliedAt"],
    });

    expect(repository.listAllStored()).toEqual([]);
  });

  it("takes the owner from the session, never from the submitted data", async () => {
    await expect(
      createApplication({ ...valid, userId: INTRUDER, user_id: INTRUDER }),
    ).rejects.toBeInstanceOf(Redirected);

    const [entry] = repository.listAllStored();
    expect(entry?.userId).toBe(sessionUser.id);
    expect(entry?.application).not.toHaveProperty("userId");
    expect(entry?.application).not.toHaveProperty("user_id");
    await expect(repository.listActive(INTRUDER)).resolves.toEqual([]);
  });

  it("stores city and country exactly as given, whatever the reference list knows", async () => {
    await expect(
      createApplication({ ...valid, city: "münchen", country: "Deutschland" }),
    ).rejects.toBeInstanceOf(Redirected);

    expect(repository.listAllStored()[0]?.application).toMatchObject({
      city: "münchen",
      country: "Deutschland",
    });
  });

  it("attaches the given versions to the new application, in their order", async () => {
    await expect(createApplication(valid, [LETTER, CV_REVISED])).rejects.toBeInstanceOf(Redirected);

    const [entry] = repository.listAllStored();
    expect(
      (await repository.listAttachedVersions(sessionUser.id, entry?.application.id ?? "")).map(
        ({ versionId }) => versionId,
      ),
    ).toEqual([LETTER, CV_REVISED]);
    expect(revalidatePath).toHaveBeenCalledWith(routes.documents);
  });

  it.each([
    ["another user's version", [THEIR_CV]],
    ["two versions of one document", [CV_ORIGINAL, CV_REVISED]],
    ["an unknown version", [MISSING_ID]],
  ])("stores no application when the attachments are refused: %s", async (_, attached) => {
    await expect(createApplication(valid, attached)).resolves.toEqual({
      invalidFields: ["attachments"],
    });

    expect(repository.listAllStored()).toEqual([]);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("removes the new application again when attaching fails", async () => {
    vi.spyOn(repository, "replaceAttachedVersions").mockRejectedValue(new Error("db down"));

    await expect(createApplication(valid, [LETTER])).rejects.toThrow("db down");

    expect(repository.listAllStored()).toEqual([]);
  });

  it("rejects attachments that are not distinct version ids, beside the invalid fields", async () => {
    await expect(
      createApplication({ ...valid, companyName: "" }, [LETTER, LETTER]),
    ).resolves.toEqual({ invalidFields: ["companyName", "attachments"] });
    await expect(createApplication(valid, ["not-a-uuid"])).resolves.toEqual({
      invalidFields: ["attachments"],
    });

    expect(repository.listAllStored()).toEqual([]);
  });

  it("stores nothing without a session", async () => {
    mockSignedOut();

    await expect(createApplication(valid)).rejects.toEqual(new Redirected(buildSignInPath()));

    expect(createApplicationRepositoryForRequest).not.toHaveBeenCalled();
    expect(repository.listAllStored()).toEqual([]);
  });
});

describe("updateApplication", () => {
  it("stores the changed fields and refreshes the list and the page", async () => {
    const created = await seedApplication({ city: "Berlin" });

    await expect(
      updateApplication(created.id, { ...valid, positionTitle: "Lead Engineer", city: "" }),
    ).resolves.toEqual({ invalidFields: [] });

    expect(await findStored(created.id)).toEqual({
      ...created,
      positionTitle: "Lead Engineer",
      city: null,
    });
    expect(revalidatePath).toHaveBeenCalledWith(routes.applications, "layout");
  });

  it("returns the invalid fields and changes nothing", async () => {
    const created = await seedApplication();

    await expect(
      updateApplication(created.id, { companyName: "", sourceUrl: "nope" }),
    ).resolves.toEqual({ invalidFields: ["companyName", "sourceUrl"] });

    expect(await findStored(created.id)).toEqual(created);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("ignores status and dates in the input: they change only through transitions", async () => {
    const created = await seedApplication({ status: "applied" });

    await updateApplication(created.id, {
      ...valid,
      status: "offer",
      appliedAt: friday,
      lastContactAt: friday,
      archivedAt: friday,
    });

    expect(await findStored(created.id)).toEqual(created);
  });

  it.each([
    ["an unknown id", MISSING_ID],
    ["an id that is not one", "not-a-uuid"],
  ])("responds with not-found for %s", async (_, id) => {
    await expect(updateApplication(id, valid)).rejects.toBeInstanceOf(NotFound);
  });

  it("does not touch another user's application", async () => {
    const theirs = await seedApplication({ notes: "Theirs" }, INTRUDER);

    await expect(updateApplication(theirs.id, { notes: "Mine" })).rejects.toBeInstanceOf(NotFound);

    expect((await repository.find(INTRUDER, theirs.id))?.notes).toBe("Theirs");
  });

  it("replaces the attached versions with the given ones, in their order", async () => {
    const created = await seedApplication();
    await repository.replaceAttachedVersions(sessionUser.id, created.id, [CV_ORIGINAL]);

    await expect(updateApplication(created.id, valid, [LETTER, CV_REVISED])).resolves.toEqual({
      invalidFields: [],
    });

    expect(await repository.listAttachedVersions(sessionUser.id, created.id)).toEqual([
      { documentId: versions.get(LETTER)?.documentId, versionId: LETTER },
      { documentId: versions.get(CV_REVISED)?.documentId, versionId: CV_REVISED },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith(routes.documents);
  });

  it("leaves the attachments as stored when none are given", async () => {
    const created = await seedApplication();
    await repository.replaceAttachedVersions(sessionUser.id, created.id, [CV_ORIGINAL]);

    await updateApplication(created.id, { ...valid, notes: "Changed" });

    expect(await repository.listAttachedVersions(sessionUser.id, created.id)).toHaveLength(1);
  });

  it("returns refused attachments, keeping the stored ones and the saved fields", async () => {
    const created = await seedApplication();
    await repository.replaceAttachedVersions(sessionUser.id, created.id, [CV_ORIGINAL]);

    await expect(
      updateApplication(created.id, { ...valid, notes: "Changed" }, [THEIR_CV]),
    ).resolves.toEqual({ invalidFields: ["attachments"] });

    expect((await findStored(created.id))?.notes).toBe("Changed");
    expect(await repository.listAttachedVersions(sessionUser.id, created.id)).toEqual([
      { documentId: versions.get(CV_ORIGINAL)?.documentId, versionId: CV_ORIGINAL },
    ]);
  });

  it("rejects attachments that are not version ids and changes nothing", async () => {
    const created = await seedApplication();

    await expect(
      updateApplication(created.id, { ...valid, notes: "Changed" }, "everything"),
    ).resolves.toEqual({ invalidFields: ["attachments"] });

    expect(await findStored(created.id)).toEqual(created);
  });

  it("changes nothing without a session", async () => {
    const created = await seedApplication();
    mockSignedOut();

    await expect(updateApplication(created.id, { notes: "x" })).rejects.toBeInstanceOf(Redirected);

    expect(createApplicationRepositoryForRequest).not.toHaveBeenCalled();
  });
});

describe("changeApplicationStatus", () => {
  // The server's clock dates every change.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: friday });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("moves to the chosen status, dated now, and records it as contact", async () => {
    const created = await seedApplication({ status: "applied" });

    await expect(changeApplicationStatus(created.id, { status: "screening" })).resolves.toBeNull();

    expect(await findStored(created.id)).toEqual(
      buildStatusTransition(created, "screening", friday),
    );
    expect((await findStored(created.id))?.lastContactAt).toEqual(friday);
    expect(await repository.listStatusHistory(sessionUser.id, created.id)).toEqual([
      { status: "applied", occurredAt: created.statusChangedAt },
      { status: "screening", occurredAt: friday },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith(routes.applications, "layout");
  });

  it("dates the change itself, whatever date the caller sends", async () => {
    const created = await seedApplication({ status: "applied" });

    await changeApplicationStatus(created.id, {
      status: "screening",
      at: new Date("2020-01-01T00:00:00.000Z"),
    });

    expect((await findStored(created.id))?.statusChangedAt).toEqual(friday);
    expect((await findStored(created.id))?.lastContactAt).toEqual(friday);
  });

  it("stores any move, an unlikely one included", async () => {
    const created = await seedApplication({ status: "rejected", isAnotherRound: false });

    await expect(changeApplicationStatus(created.id, { status: "offer" })).resolves.toBeNull();

    expect((await findStored(created.id))?.status).toBe("offer");
  });

  it.each([
    ["an unknown status", { status: "ghosted" }],
    ["a missing status", {}],
    ["no input", undefined],
  ])("refuses %s as invalid", async (_, input) => {
    const created = await seedApplication({ status: "applied" });

    await expect(changeApplicationStatus(created.id, input)).resolves.toBe(
      StatusChangeFailure.Invalid,
    );

    expect(await findStored(created.id)).toEqual(created);
  });

  it("refuses an id that is not one as invalid", async () => {
    await expect(changeApplicationStatus("not-a-uuid", { status: "screening" })).resolves.toBe(
      StatusChangeFailure.Invalid,
    );
  });

  it("calls an unknown application outdated", async () => {
    await expect(changeApplicationStatus(MISSING_ID, { status: "screening" })).resolves.toBe(
      StatusChangeFailure.Outdated,
    );
  });

  it("does not move another user's application", async () => {
    const theirs = await seedApplication({ status: "applied" }, INTRUDER);

    await expect(changeApplicationStatus(theirs.id, { status: "screening" })).resolves.toBe(
      StatusChangeFailure.Outdated,
    );

    expect((await repository.find(INTRUDER, theirs.id))?.status).toBe("applied");
  });

  it("calls the move outdated when the status changed after it was read", async () => {
    const created = await seedApplication({ status: "applied" });
    const find = repository.find.bind(repository);
    // Another tab rejects the application between the read and the write.
    vi.spyOn(repository, "find").mockImplementationOnce(async (userId, id) => {
      const current = (await find(userId, id)) as Application;
      await repository.recordStatusTransition(
        userId,
        "applied",
        buildStatusTransition(current, "rejected", friday),
      );
      return current;
    });

    await expect(changeApplicationStatus(created.id, { status: "screening" })).resolves.toBe(
      StatusChangeFailure.Outdated,
    );

    expect((await findStored(created.id))?.status).toBe("rejected");
  });

  it("changes nothing without a session", async () => {
    const created = await seedApplication({ status: "applied" });
    mockSignedOut();

    await expect(
      changeApplicationStatus(created.id, { status: "screening", isAnotherRound: false }),
    ).rejects.toBeInstanceOf(Redirected);

    expect(createApplicationRepositoryForRequest).not.toHaveBeenCalled();
  });
});

describe("archiveApplication and unarchiveApplication", () => {
  it("hides an application from the active list and brings it back, status untouched", async () => {
    const created = await seedApplication({ status: "interview" });

    await archiveApplication(created.id);

    await expect(repository.listActive(sessionUser.id)).resolves.toEqual([]);
    const [archived] = await repository.listArchived(sessionUser.id);
    expect(archived?.archivedAt).toBeInstanceOf(Date);
    expect(archived?.status).toBe("interview");
    expect(revalidatePath).toHaveBeenCalledWith(routes.applications, "layout");

    await unarchiveApplication(created.id);

    await expect(repository.listActive(sessionUser.id)).resolves.toEqual([created]);
  });

  it("does not archive another user's application", async () => {
    const theirs = await seedApplication({}, INTRUDER);

    await archiveApplication(theirs.id);

    await expect(repository.listActive(INTRUDER)).resolves.toEqual([theirs]);
  });

  it("ignores an id that is not one", async () => {
    await expect(archiveApplication("not-a-uuid")).resolves.toBeUndefined();
    await expect(unarchiveApplication("not-a-uuid")).resolves.toBeUndefined();
    expect(createApplicationRepositoryForRequest).not.toHaveBeenCalled();
  });

  it.each([
    ["archive", archiveApplication],
    ["unarchive", unarchiveApplication],
  ])("does not %s without a session", async (_, action) => {
    const created = await seedApplication();
    mockSignedOut();

    await expect(action(created.id)).rejects.toBeInstanceOf(Redirected);

    expect(createApplicationRepositoryForRequest).not.toHaveBeenCalled();
  });
});

describe("deleteApplication", () => {
  it("removes the application", async () => {
    const created = await seedApplication();

    await deleteApplication(created.id);

    await expect(findStored(created.id)).resolves.toBeNull();
    expect(revalidatePath).toHaveBeenCalledWith(routes.applications, "layout");
  });

  it("does not delete another user's application", async () => {
    const theirs = await seedApplication({}, INTRUDER);

    await deleteApplication(theirs.id);

    await expect(repository.find(INTRUDER, theirs.id)).resolves.toEqual(theirs);
  });

  it("deletes nothing without a session", async () => {
    const created = await seedApplication();
    mockSignedOut();

    await expect(deleteApplication(created.id)).rejects.toBeInstanceOf(Redirected);

    await expect(findStored(created.id)).resolves.toEqual(created);
  });
});

describe("changeApplicationsStatus", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: friday });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("moves each application, each change journalled as a single one is", async () => {
    const applied = await seedApplication({ status: "applied" });
    const interview = await seedApplication({ status: "interview" });

    await expect(
      changeApplicationsStatus([applied.id, interview.id], {
        status: "rejected",
        isAnotherRound: false,
      }),
    ).resolves.toEqual({ succeededIds: [applied.id, interview.id] });

    for (const created of [applied, interview]) {
      expect(await findStored(created.id)).toEqual(
        buildStatusTransition(created, "rejected", friday),
      );
      expect(await repository.listStatusHistory(sessionUser.id, created.id)).toEqual([
        { status: created.status, occurredAt: created.statusChangedAt },
        { status: "rejected", occurredAt: friday },
      ]);
    }
    expect(revalidatePath).toHaveBeenCalledWith(routes.applications, "layout");
  });

  it("leaves one already in a status that does not repeat as it is, and counts it done", async () => {
    const rejected = await seedApplication({ status: "rejected", isAnotherRound: false });

    await expect(
      changeApplicationsStatus([rejected.id], { status: "rejected", isAnotherRound: false }),
    ).resolves.toEqual({
      succeededIds: [rejected.id],
    });

    expect(await findStored(rejected.id)).toEqual(rejected);
    expect(await repository.listStatusHistory(sessionUser.id, rejected.id)).toHaveLength(1);
  });

  it("records another round of a status that repeats when one is asked for", async () => {
    const interview = await seedApplication({ status: "interview" });

    await changeApplicationsStatus([interview.id], { status: "interview", isAnotherRound: true });

    expect(await repository.listStatusHistory(sessionUser.id, interview.id)).toHaveLength(2);
  });

  it("leaves one already in a status that repeats as it is on a plain move, moving the others", async () => {
    const applied = await seedApplication({ status: "applied" });
    const interview = await seedApplication({ status: "interview" });

    await expect(
      changeApplicationsStatus([applied.id, interview.id], {
        status: "interview",
        isAnotherRound: false,
      }),
    ).resolves.toEqual({ succeededIds: [applied.id, interview.id] });

    expect((await findStored(applied.id))?.status).toBe("interview");
    expect(await findStored(interview.id)).toEqual(interview);
    expect(await repository.listStatusHistory(sessionUser.id, interview.id)).toHaveLength(1);
  });

  it("names only the applications it moved when some are missing or another user's", async () => {
    const mine = await seedApplication({ status: "applied" });
    const theirs = await seedApplication({ status: "applied" }, INTRUDER);

    await expect(
      changeApplicationsStatus([MISSING_ID, mine.id, theirs.id], {
        status: "screening",
        isAnotherRound: false,
      }),
    ).resolves.toEqual({ succeededIds: [mine.id] });

    expect((await findStored(mine.id))?.status).toBe("screening");
    expect((await repository.find(INTRUDER, theirs.id))?.status).toBe("applied");
  });

  it("goes on with the others when storing one fails", async () => {
    const first = await seedApplication({ status: "applied" });
    const second = await seedApplication({ status: "applied" });
    const record = repository.recordStatusTransition.bind(repository);
    vi.spyOn(repository, "recordStatusTransition").mockImplementation((userId, from, moved) =>
      moved.id === first.id
        ? Promise.reject(new Error("unreachable"))
        : record(userId, from, moved),
    );

    await expect(
      changeApplicationsStatus([first.id, second.id], {
        status: "screening",
        isAnotherRound: false,
      }),
    ).resolves.toEqual({ succeededIds: [second.id] });

    expect((await findStored(first.id))?.status).toBe("applied");
    expect((await findStored(second.id))?.status).toBe("screening");
  });

  it.each([
    ["an unknown status", [MISSING_ID], { status: "ghosted", isAnotherRound: false }],
    ["no word on another round", [MISSING_ID], { status: "screening" }],
    ["ids that are not ids", ["not-a-uuid"], { status: "screening", isAnotherRound: false }],
    ["no ids", [], { status: "screening", isAnotherRound: false }],
    ["no list", "not-a-list", { status: "screening", isAnotherRound: false }],
    [
      `more than ${MAX_BULK_APPLICATIONS} ids`,
      Array.from(
        { length: MAX_BULK_APPLICATIONS + 1 },
        (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      ),
      { status: "screening", isAnotherRound: false },
    ],
  ])("does nothing for %s", async (_, ids, input) => {
    await expect(changeApplicationsStatus(ids, input)).resolves.toEqual({ succeededIds: [] });

    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("changes nothing without a session", async () => {
    const created = await seedApplication({ status: "applied" });
    mockSignedOut();

    await expect(
      changeApplicationsStatus([created.id], { status: "screening", isAnotherRound: false }),
    ).rejects.toBeInstanceOf(Redirected);

    expect(createApplicationRepositoryForRequest).not.toHaveBeenCalled();
  });
});

describe("archiveApplications and unarchiveApplications", () => {
  it("archives each application and restores each, statuses untouched", async () => {
    const first = await seedApplication({ status: "interview" });
    const second = await seedApplication({ status: "applied" });

    await expect(archiveApplications([first.id, second.id, first.id])).resolves.toEqual({
      succeededIds: [first.id, second.id],
    });

    await expect(repository.listActive(sessionUser.id)).resolves.toEqual([]);
    const archived = await repository.listArchived(sessionUser.id);
    expect(archived.map(({ status }) => status).sort()).toEqual(["applied", "interview"]);

    await expect(unarchiveApplications([first.id, second.id])).resolves.toEqual({
      succeededIds: [first.id, second.id],
    });

    await expect(repository.listArchived(sessionUser.id)).resolves.toEqual([]);
  });

  it("names only those archived when archiving one fails", async () => {
    const first = await seedApplication();
    const second = await seedApplication();
    const archive = repository.archive.bind(repository);
    vi.spyOn(repository, "archive").mockImplementation((userId, id, at) =>
      id === second.id ? Promise.reject(new Error("unreachable")) : archive(userId, id, at),
    );

    await expect(archiveApplications([first.id, second.id])).resolves.toEqual({
      succeededIds: [first.id],
    });

    expect(await repository.listActive(sessionUser.id)).toEqual([second]);
  });

  it("does not archive another user's application", async () => {
    const theirs = await seedApplication({}, INTRUDER);

    await archiveApplications([theirs.id]);

    await expect(repository.listActive(INTRUDER)).resolves.toEqual([theirs]);
  });
});

describe("deleteApplications", () => {
  it("removes each application", async () => {
    const first = await seedApplication();
    const second = await seedApplication();

    await expect(deleteApplications([first.id, second.id])).resolves.toEqual({
      succeededIds: [first.id, second.id],
    });

    await expect(repository.listActive(sessionUser.id)).resolves.toEqual([]);
    expect(revalidatePath).toHaveBeenCalledWith(routes.applications, "layout");
  });

  it("names only those deleted when deleting one fails", async () => {
    const first = await seedApplication();
    const second = await seedApplication();
    const remove = repository.delete.bind(repository);
    vi.spyOn(repository, "delete").mockImplementation((userId, id) =>
      id === first.id ? Promise.reject(new Error("unreachable")) : remove(userId, id),
    );

    await expect(deleteApplications([first.id, second.id])).resolves.toEqual({
      succeededIds: [second.id],
    });

    await expect(findStored(first.id)).resolves.toEqual(first);
  });

  it("does not delete another user's application", async () => {
    const theirs = await seedApplication({}, INTRUDER);

    await deleteApplications([theirs.id]);

    await expect(repository.find(INTRUDER, theirs.id)).resolves.toEqual(theirs);
  });

  it("deletes nothing without a session", async () => {
    const created = await seedApplication();
    mockSignedOut();

    await expect(deleteApplications([created.id])).rejects.toBeInstanceOf(Redirected);

    await expect(findStored(created.id)).resolves.toEqual(created);
  });
});

describe("a read-only user", () => {
  // Each action with arguments that would change the seeded application.
  const writes: [string, (id: string) => Promise<unknown>][] = [
    ["createApplication", () => createApplication(valid)],
    ["updateApplication", (id) => updateApplication(id, { positionTitle: "Changed" })],
    ["changeApplicationStatus", (id) => changeApplicationStatus(id, { status: "offer" })],
    ["archiveApplication", (id) => archiveApplication(id)],
    ["unarchiveApplication", (id) => unarchiveApplication(id)],
    ["deleteApplication", (id) => deleteApplication(id)],
    [
      "changeApplicationsStatus",
      (id) => changeApplicationsStatus([id], { status: "offer", isAnotherRound: false }),
    ],
    ["archiveApplications", (id) => archiveApplications([id])],
    ["unarchiveApplications", (id) => unarchiveApplications([id])],
    ["deleteApplications", (id) => deleteApplications([id])],
  ];

  it.each(writes)("is refused by %s before anything is read or stored", async (_, write) => {
    const created = await seedApplication();
    vi.mocked(requireUser).mockResolvedValue({ ...sessionUser, isReadOnly: true });

    const refusal = write(created.id);

    await expect(refusal).rejects.toBeInstanceOf(ReadOnlyAccountError);
    expect(createApplicationRepositoryForRequest).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
    await expect(repository.listActive(sessionUser.id)).resolves.toEqual([created]);
  });
});
