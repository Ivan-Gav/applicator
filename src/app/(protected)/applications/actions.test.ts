import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applicationRepositoryForRequest } from "@/adapters/supabase/application.repository";
import { isReadOnlyAccount, ReadOnlyAccountError } from "@/app/auth/_utils/read-only-account-error";
import { requireUser } from "@/app/auth/_utils/require-user";
import { routes, signInPath } from "@/app/routes";
import { type Application, StatusChangeFailure } from "@/domain/application/model";
import { statusTransition } from "@/domain/application/rules";
import { createApplicationSchema } from "@/domain/application/schema";
import { InMemoryApplicationRepository } from "@/test/in-memory-application.repository";
import {
  archiveApplication,
  changeApplicationStatus,
  createApplication,
  deleteApplication,
  unarchiveApplication,
  updateApplication,
} from "./actions";

vi.mock("@/adapters/supabase/application.repository", () => ({
  applicationRepositoryForRequest: vi.fn(),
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
  createdAt: new Date("2026-09-01T00:00:00.000Z"),
  readOnly: false,
  timeZone: null,
};
const intruder = "00000000-0000-4000-8000-00000000000b";
const missingId = "00000000-0000-4000-8000-0000000000ff";
const createdAt = new Date("2026-09-01T10:00:00.000Z");
const friday = new Date("2026-09-04T22:00:00.000Z");

const valid = { companyName: "Acme", positionTitle: "Engineer", status: "applied" };

// Document versions by id: the user's CV in two versions and letter, and the intruder's CV.
const cvOriginal = "00000000-0000-4000-8000-0000000000e1";
const cvRevised = "00000000-0000-4000-8000-0000000000e2";
const letter = "00000000-0000-4000-8000-0000000000e3";
const theirCv = "00000000-0000-4000-8000-0000000000e4";
const versions = new Map([
  [cvOriginal, { userId: sessionUser.id, documentId: "00000000-0000-4000-8000-0000000000d1" }],
  [cvRevised, { userId: sessionUser.id, documentId: "00000000-0000-4000-8000-0000000000d1" }],
  [letter, { userId: sessionUser.id, documentId: "00000000-0000-4000-8000-0000000000d2" }],
  [theirCv, { userId: intruder, documentId: "00000000-0000-4000-8000-0000000000d3" }],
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
  vi.mocked(applicationRepositoryForRequest).mockResolvedValue(repository);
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

function seed(overrides: Record<string, unknown> = {}, owner = sessionUser.id) {
  return repository.create(owner, createApplicationSchema.parse({ ...valid, ...overrides }));
}

function stored(id: string) {
  return repository.find(sessionUser.id, id);
}

function signedOut() {
  vi.mocked(requireUser).mockImplementation(() => {
    throw new Redirected(signInPath());
  });
}

describe("createApplication", () => {
  it("stores a valid application for the signed-in user and returns to the list", async () => {
    await expect(createApplication(valid)).rejects.toEqual(new Redirected(routes.applications));

    const entries = repository.all();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.userId).toBe(sessionUser.id);
    expect(entries[0]?.application).toMatchObject(valid);
    expect(revalidatePath).toHaveBeenCalledWith(routes.applications);
  });

  it("returns the invalid fields and stores nothing", async () => {
    await expect(
      createApplication({ companyName: " ", positionTitle: "Engineer", applicationUrl: "nope" }),
    ).resolves.toEqual({ invalidFields: ["companyName", "applicationUrl"] });

    expect(repository.all()).toEqual([]);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("takes the owner from the session, never from the submitted data", async () => {
    await expect(
      createApplication({ ...valid, userId: intruder, user_id: intruder }),
    ).rejects.toBeInstanceOf(Redirected);

    const [entry] = repository.all();
    expect(entry?.userId).toBe(sessionUser.id);
    expect(entry?.application).not.toHaveProperty("userId");
    expect(entry?.application).not.toHaveProperty("user_id");
    await expect(repository.listActive(intruder)).resolves.toEqual([]);
  });

  it("stores city and country exactly as given, whatever the reference list knows", async () => {
    await expect(
      createApplication({ ...valid, city: "münchen", country: "Deutschland" }),
    ).rejects.toBeInstanceOf(Redirected);

    expect(repository.all()[0]?.application).toMatchObject({
      city: "münchen",
      country: "Deutschland",
    });
  });

  it("attaches the given versions to the new application, in their order", async () => {
    await expect(createApplication(valid, [letter, cvRevised])).rejects.toBeInstanceOf(Redirected);

    const [entry] = repository.all();
    expect(
      (await repository.attachedVersions(sessionUser.id, entry?.application.id ?? "")).map(
        ({ versionId }) => versionId,
      ),
    ).toEqual([letter, cvRevised]);
    expect(revalidatePath).toHaveBeenCalledWith(routes.documents);
  });

  it.each([
    ["another user's version", [theirCv]],
    ["two versions of one document", [cvOriginal, cvRevised]],
    ["an unknown version", [missingId]],
  ])("stores no application when the attachments are refused: %s", async (_, attached) => {
    await expect(createApplication(valid, attached)).resolves.toEqual({
      invalidFields: ["attachments"],
    });

    expect(repository.all()).toEqual([]);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("removes the new application again when attaching fails", async () => {
    vi.spyOn(repository, "replaceAttachedVersions").mockRejectedValue(new Error("db down"));

    await expect(createApplication(valid, [letter])).rejects.toThrow("db down");

    expect(repository.all()).toEqual([]);
  });

  it("rejects attachments that are not distinct version ids, beside the invalid fields", async () => {
    await expect(
      createApplication({ ...valid, companyName: "" }, [letter, letter]),
    ).resolves.toEqual({ invalidFields: ["companyName", "attachments"] });
    await expect(createApplication(valid, ["not-a-uuid"])).resolves.toEqual({
      invalidFields: ["attachments"],
    });

    expect(repository.all()).toEqual([]);
  });

  it("stores nothing without a session", async () => {
    signedOut();

    await expect(createApplication(valid)).rejects.toEqual(new Redirected(signInPath()));

    expect(applicationRepositoryForRequest).not.toHaveBeenCalled();
    expect(repository.all()).toEqual([]);
  });
});

describe("updateApplication", () => {
  it("stores the changed fields and refreshes the list and the page", async () => {
    const created = await seed({ city: "Berlin" });

    await expect(
      updateApplication(created.id, { ...valid, positionTitle: "Lead Engineer", city: "" }),
    ).resolves.toEqual({ invalidFields: [] });

    expect(await stored(created.id)).toEqual({
      ...created,
      positionTitle: "Lead Engineer",
      city: null,
    });
    expect(revalidatePath).toHaveBeenCalledWith(routes.applications, "layout");
  });

  it("returns the invalid fields and changes nothing", async () => {
    const created = await seed();

    await expect(
      updateApplication(created.id, { companyName: "", sourceUrl: "nope" }),
    ).resolves.toEqual({ invalidFields: ["companyName", "sourceUrl"] });

    expect(await stored(created.id)).toEqual(created);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("ignores status and dates in the input: they change only through transitions", async () => {
    const created = await seed({ status: "applied" });

    await updateApplication(created.id, {
      ...valid,
      status: "offer",
      appliedAt: friday,
      lastContactAt: friday,
      archivedAt: friday,
    });

    expect(await stored(created.id)).toEqual(created);
  });

  it.each([
    ["an unknown id", missingId],
    ["an id that is not one", "not-a-uuid"],
  ])("responds with not-found for %s", async (_, id) => {
    await expect(updateApplication(id, valid)).rejects.toBeInstanceOf(NotFound);
  });

  it("does not touch another user's application", async () => {
    const theirs = await seed({ notes: "Theirs" }, intruder);

    await expect(updateApplication(theirs.id, { notes: "Mine" })).rejects.toBeInstanceOf(NotFound);

    expect((await repository.find(intruder, theirs.id))?.notes).toBe("Theirs");
  });

  it("replaces the attached versions with the given ones, in their order", async () => {
    const created = await seed();
    await repository.replaceAttachedVersions(sessionUser.id, created.id, [cvOriginal]);

    await expect(updateApplication(created.id, valid, [letter, cvRevised])).resolves.toEqual({
      invalidFields: [],
    });

    expect(await repository.attachedVersions(sessionUser.id, created.id)).toEqual([
      { documentId: versions.get(letter)?.documentId, versionId: letter },
      { documentId: versions.get(cvRevised)?.documentId, versionId: cvRevised },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith(routes.documents);
  });

  it("leaves the attachments as stored when none are given", async () => {
    const created = await seed();
    await repository.replaceAttachedVersions(sessionUser.id, created.id, [cvOriginal]);

    await updateApplication(created.id, { ...valid, notes: "Changed" });

    expect(await repository.attachedVersions(sessionUser.id, created.id)).toHaveLength(1);
  });

  it("returns refused attachments, keeping the stored ones and the saved fields", async () => {
    const created = await seed();
    await repository.replaceAttachedVersions(sessionUser.id, created.id, [cvOriginal]);

    await expect(
      updateApplication(created.id, { ...valid, notes: "Changed" }, [theirCv]),
    ).resolves.toEqual({ invalidFields: ["attachments"] });

    expect((await stored(created.id))?.notes).toBe("Changed");
    expect(await repository.attachedVersions(sessionUser.id, created.id)).toEqual([
      { documentId: versions.get(cvOriginal)?.documentId, versionId: cvOriginal },
    ]);
  });

  it("rejects attachments that are not version ids and changes nothing", async () => {
    const created = await seed();

    await expect(
      updateApplication(created.id, { ...valid, notes: "Changed" }, "everything"),
    ).resolves.toEqual({ invalidFields: ["attachments"] });

    expect(await stored(created.id)).toEqual(created);
  });

  it("changes nothing without a session", async () => {
    const created = await seed();
    signedOut();

    await expect(updateApplication(created.id, { notes: "x" })).rejects.toBeInstanceOf(Redirected);

    expect(applicationRepositoryForRequest).not.toHaveBeenCalled();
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
    const created = await seed({ status: "applied" });

    await expect(changeApplicationStatus(created.id, { status: "screening" })).resolves.toBeNull();

    expect(await stored(created.id)).toEqual(statusTransition(created, "screening", friday));
    expect((await stored(created.id))?.lastContactAt).toEqual(friday);
    expect(await repository.statusHistory(sessionUser.id, created.id)).toEqual([
      { status: "applied", occurredAt: created.statusChangedAt },
      { status: "screening", occurredAt: friday },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith(routes.applications, "layout");
  });

  it("dates the change itself, whatever date the caller sends", async () => {
    const created = await seed({ status: "applied" });

    await changeApplicationStatus(created.id, {
      status: "screening",
      at: new Date("2020-01-01T00:00:00.000Z"),
    });

    expect((await stored(created.id))?.statusChangedAt).toEqual(friday);
    expect((await stored(created.id))?.lastContactAt).toEqual(friday);
  });

  it("stores any move, an unlikely one included", async () => {
    const created = await seed({ status: "rejected" });

    await expect(changeApplicationStatus(created.id, { status: "offer" })).resolves.toBeNull();

    expect((await stored(created.id))?.status).toBe("offer");
  });

  it.each([
    ["an unknown status", { status: "ghosted" }],
    ["a missing status", {}],
    ["no input", undefined],
  ])("refuses %s as invalid", async (_, input) => {
    const created = await seed({ status: "applied" });

    await expect(changeApplicationStatus(created.id, input)).resolves.toBe(
      StatusChangeFailure.Invalid,
    );

    expect(await stored(created.id)).toEqual(created);
  });

  it("refuses an id that is not one as invalid", async () => {
    await expect(changeApplicationStatus("not-a-uuid", { status: "screening" })).resolves.toBe(
      StatusChangeFailure.Invalid,
    );
  });

  it("calls an unknown application outdated", async () => {
    await expect(changeApplicationStatus(missingId, { status: "screening" })).resolves.toBe(
      StatusChangeFailure.Outdated,
    );
  });

  it("does not move another user's application", async () => {
    const theirs = await seed({ status: "applied" }, intruder);

    await expect(changeApplicationStatus(theirs.id, { status: "screening" })).resolves.toBe(
      StatusChangeFailure.Outdated,
    );

    expect((await repository.find(intruder, theirs.id))?.status).toBe("applied");
  });

  it("calls the move outdated when the status changed after it was read", async () => {
    const created = await seed({ status: "applied" });
    const find = repository.find.bind(repository);
    // Another tab rejects the application between the read and the write.
    vi.spyOn(repository, "find").mockImplementationOnce(async (userId, id) => {
      const current = (await find(userId, id)) as Application;
      await repository.recordStatusTransition(
        userId,
        "applied",
        statusTransition(current, "rejected", friday),
      );
      return current;
    });

    await expect(changeApplicationStatus(created.id, { status: "screening" })).resolves.toBe(
      StatusChangeFailure.Outdated,
    );

    expect((await stored(created.id))?.status).toBe("rejected");
  });

  it("changes nothing without a session", async () => {
    const created = await seed({ status: "applied" });
    signedOut();

    await expect(
      changeApplicationStatus(created.id, { status: "screening" }),
    ).rejects.toBeInstanceOf(Redirected);

    expect(applicationRepositoryForRequest).not.toHaveBeenCalled();
  });
});

describe("archiveApplication and unarchiveApplication", () => {
  it("hides an application from the active list and brings it back, status untouched", async () => {
    const created = await seed({ status: "interview" });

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
    const theirs = await seed({}, intruder);

    await archiveApplication(theirs.id);

    await expect(repository.listActive(intruder)).resolves.toEqual([theirs]);
  });

  it("ignores an id that is not one", async () => {
    await expect(archiveApplication("not-a-uuid")).resolves.toBeUndefined();
    await expect(unarchiveApplication("not-a-uuid")).resolves.toBeUndefined();
    expect(applicationRepositoryForRequest).not.toHaveBeenCalled();
  });

  it.each([
    ["archive", archiveApplication],
    ["unarchive", unarchiveApplication],
  ])("does not %s without a session", async (_, action) => {
    const created = await seed();
    signedOut();

    await expect(action(created.id)).rejects.toBeInstanceOf(Redirected);

    expect(applicationRepositoryForRequest).not.toHaveBeenCalled();
  });
});

describe("deleteApplication", () => {
  it("removes the application", async () => {
    const created = await seed();

    await deleteApplication(created.id);

    await expect(stored(created.id)).resolves.toBeNull();
    expect(revalidatePath).toHaveBeenCalledWith(routes.applications, "layout");
  });

  it("does not delete another user's application", async () => {
    const theirs = await seed({}, intruder);

    await deleteApplication(theirs.id);

    await expect(repository.find(intruder, theirs.id)).resolves.toEqual(theirs);
  });

  it("deletes nothing without a session", async () => {
    const created = await seed();
    signedOut();

    await expect(deleteApplication(created.id)).rejects.toBeInstanceOf(Redirected);

    await expect(stored(created.id)).resolves.toEqual(created);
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
  ];

  it.each(writes)("is refused by %s before anything is read or stored", async (_, write) => {
    const created = await seed();
    vi.mocked(requireUser).mockResolvedValue({ ...sessionUser, readOnly: true });

    const refusal = write(created.id);

    await expect(refusal).rejects.toBeInstanceOf(ReadOnlyAccountError);
    await expect(refusal).rejects.toSatisfy(isReadOnlyAccount);
    expect(applicationRepositoryForRequest).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
    await expect(repository.listActive(sessionUser.id)).resolves.toEqual([created]);
  });
});
