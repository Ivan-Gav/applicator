import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDocumentRepositoryForRequest } from "@/adapters/supabase/document.repository";
import { createDocumentStorageForRequest } from "@/adapters/supabase/document.storage";
import { isReadOnlyAccount, ReadOnlyAccountError } from "@/app/auth/_utils/read-only-account-error";
import { requireUser } from "@/app/auth/_utils/require-user";
import { routes, buildSignInPath } from "@/app/routes";
import { MAX_DOCUMENT_FILE_BYTES } from "@/domain/document/format";
import { DocumentDeleteFailure, DocumentUploadFailure } from "@/domain/document/model";
import { documentFormField } from "@/domain/document/schema";
import { InMemoryDocumentRepository } from "@/test/in-memory-document.repository";
import { InMemoryDocumentStorage } from "@/test/in-memory-document.storage";
import { addDocumentVersion, deleteDocument, renameDocument, uploadDocument } from "./actions";

vi.mock("@/adapters/supabase/document.repository", () => ({
  createDocumentRepositoryForRequest: vi.fn(),
}));
vi.mock("@/adapters/supabase/document.storage", () => ({
  createDocumentStorageForRequest: vi.fn(),
}));
vi.mock("@/app/auth/_utils/require-user", () => ({ requireUser: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// after() needs a Next.js request; here it only records the work, which afterResponse() runs.
vi.mock("next/server", () => ({ after: vi.fn() }));

class Redirected extends Error {}

const sessionUser = {
  id: "00000000-0000-4000-8000-00000000000a",
  email: "ivan@example.test",
  createdAt: new Date("2026-09-01T00:00:00.000Z"),
  isReadOnly: false,
  timeZone: null,
};
const OTHER_USER = "00000000-0000-4000-8000-00000000000b";
const MISSING_ID = "00000000-0000-4000-8000-0000000000ff";

const PDF_CONTENT = "%PDF-1.7\n1 0 obj\n";

// The browser's declared type is not trusted; the stored one comes from the allowlist.
function buildPdf(name = "cv.pdf") {
  return new File([PDF_CONTENT], name, { type: "application/octet-stream" });
}

function buildForm(fields: Record<string, string | File>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    data.set(name, value);
  }
  return data;
}

const formField = documentFormField;
const details = {
  [formField.type]: "cv",
  [formField.title]: "CV, English",
  [formField.language]: "en",
  [formField.label]: "",
};

let repository: InMemoryDocumentRepository;
let storage: InMemoryDocumentStorage;
// Versions some application has attached.
let attachedVersionIds: Set<string>;

beforeEach(() => {
  attachedVersionIds = new Set();
  repository = new InMemoryDocumentRepository(undefined, () => attachedVersionIds);
  storage = new InMemoryDocumentStorage();
  vi.mocked(createDocumentRepositoryForRequest).mockResolvedValue(repository);
  vi.mocked(createDocumentStorageForRequest).mockResolvedValue(storage);
  vi.mocked(requireUser).mockResolvedValue(sessionUser);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

function mockSignedOut() {
  vi.mocked(requireUser).mockRejectedValue(new Redirected(buildSignInPath()));
}

async function storeUploadedFile(owner = sessionUser.id) {
  const key = await storage.save(owner, buildPdf(), "application/pdf");
  return repository.create(
    owner,
    { type: "cv", title: "CV", language: null },
    { storageKey: key, fileName: "cv.pdf", format: "pdf", sizeBytes: 100, label: null },
  );
}

describe("uploadDocument", () => {
  it("stores the file under a generated key, then a document naming it, and answers with its id", async () => {
    const outcome = await uploadDocument(
      buildForm({
        ...details,
        [formField.file]: buildPdf("Lebenslauf (final).pdf"),
        [formField.label]: "short",
      }),
    );

    const [key] = storage.listKeys();
    expect(key).toMatch(new RegExp(`^${sessionUser.id}/[0-9a-f-]{36}$`));
    expect(storage.get(key ?? "")?.mediaType).toBe("application/pdf");
    const [entry] = repository.listAllStored();
    expect(outcome).toEqual({ failure: null, documentId: entry?.document.id });
    expect(entry?.userId).toBe(sessionUser.id);
    expect(entry?.document).toMatchObject({
      type: "cv",
      title: "CV, English",
      language: "en",
      versions: [
        {
          storageKey: key,
          fileName: "Lebenslauf (final).pdf",
          format: "pdf",
          sizeBytes: PDF_CONTENT.length,
          label: "short",
        },
      ],
    });
    expect(revalidatePath).toHaveBeenCalledWith(routes.documents);
  });

  it.each([
    ["no file", { ...details }, DocumentUploadFailure.Invalid],
    [
      "no title",
      { ...details, [formField.title]: " ", [formField.file]: buildPdf() },
      DocumentUploadFailure.Invalid,
    ],
    [
      "an unknown type",
      { ...details, [formField.type]: "passport", [formField.file]: buildPdf() },
      DocumentUploadFailure.Invalid,
    ],
    [
      "an empty file",
      { ...details, [formField.file]: new File([], "cv.pdf") },
      DocumentUploadFailure.Empty,
    ],
    [
      "a file over the limit",
      {
        ...details,
        [formField.file]: new File(
          [PDF_CONTENT, new Uint8Array(MAX_DOCUMENT_FILE_BYTES)],
          "cv.pdf",
        ),
      },
      DocumentUploadFailure.TooLarge,
    ],
    [
      "a type not on the list",
      { ...details, [formField.file]: new File(["<script>"], "cv.html") },
      DocumentUploadFailure.UnsupportedType,
    ],
    [
      "content that is not what the extension says",
      { ...details, [formField.file]: new File(["MZ executable"], "cv.pdf") },
      DocumentUploadFailure.ContentMismatch,
    ],
  ])("refuses %s and stores nothing", async (_, fields, failure) => {
    await expect(uploadDocument(buildForm(fields))).resolves.toEqual({ failure });

    expect(storage.listKeys()).toEqual([]);
    expect(repository.listAllStored()).toEqual([]);
  });

  it("removes the file again when the document cannot be stored", async () => {
    vi.spyOn(repository, "create").mockRejectedValue(new Error("database down"));

    await expect(
      uploadDocument(buildForm({ ...details, [formField.file]: buildPdf() })),
    ).rejects.toThrow("database down");

    expect(storage.listKeys()).toEqual([]);
  });

  it("stores nothing without a session", async () => {
    mockSignedOut();

    await expect(
      uploadDocument(buildForm({ ...details, [formField.file]: buildPdf() })),
    ).rejects.toBeInstanceOf(Redirected);

    expect(createDocumentStorageForRequest).not.toHaveBeenCalled();
  });
});

describe("addDocumentVersion", () => {
  it("adds the file as the newest version", async () => {
    const document = await storeUploadedFile();

    await expect(
      addDocumentVersion(
        document.id,
        buildForm({ [formField.file]: buildPdf("cv-v2.pdf"), [formField.label]: "v2" }),
      ),
    ).resolves.toEqual({ failure: null });

    const stored = await repository.find(sessionUser.id, document.id);
    expect(stored?.versions.map((version) => version.fileName)).toEqual(["cv-v2.pdf", "cv.pdf"]);
    expect(storage.listKeys()).toHaveLength(2);
  });

  it("refuses another user's document and removes the file it stored", async () => {
    const theirs = await storeUploadedFile(OTHER_USER);

    await expect(
      addDocumentVersion(theirs.id, buildForm({ [formField.file]: buildPdf() })),
    ).resolves.toEqual({
      failure: DocumentUploadFailure.Missing,
    });

    expect((await repository.find(OTHER_USER, theirs.id))?.versions).toHaveLength(1);
    expect(await storage.listOwnedBy(sessionUser.id)).toEqual([]);
  });

  it("refuses an id that is not one without storing anything", async () => {
    await expect(
      addDocumentVersion("not-a-uuid", buildForm({ [formField.file]: buildPdf() })),
    ).resolves.toEqual({
      failure: DocumentUploadFailure.Invalid,
    });
    expect(storage.listKeys()).toEqual([]);
  });

  it("refuses a file the checks refuse", async () => {
    const document = await storeUploadedFile();

    await expect(
      addDocumentVersion(
        document.id,
        buildForm({ [formField.file]: new File(["text"], "cv.exe") }),
      ),
    ).resolves.toEqual({ failure: DocumentUploadFailure.UnsupportedType });
  });
});

describe("renameDocument", () => {
  it("renames the document", async () => {
    const document = await storeUploadedFile();

    await expect(renameDocument(document.id, "  CV, German  ")).resolves.toBe(true);

    expect((await repository.find(sessionUser.id, document.id))?.title).toBe("CV, German");
  });

  it.each([
    ["a blank title", " "],
    ["a title over 200 characters", "x".repeat(201)],
    ["no title", undefined],
  ])("refuses %s", async (_, title) => {
    const document = await storeUploadedFile();

    await expect(renameDocument(document.id, title)).resolves.toBe(false);

    expect((await repository.find(sessionUser.id, document.id))?.title).toBe("CV");
  });

  it("does not rename another user's document", async () => {
    const theirs = await storeUploadedFile(OTHER_USER);

    await expect(renameDocument(theirs.id, "Mine")).resolves.toBe(false);

    expect((await repository.find(OTHER_USER, theirs.id))?.title).toBe("CV");
  });
});

/** Runs the work the action left for after its response, in order. */
async function runAfterResponse() {
  for (const [task] of vi.mocked(after).mock.calls) {
    await (typeof task === "function" ? task() : task);
  }
}

describe("deleteDocument", () => {
  it("answers once the rows are gone, and removes the files after the response", async () => {
    const document = await storeUploadedFile();
    await addDocumentVersion(document.id, buildForm({ [formField.file]: buildPdf("cv-v2.pdf") }));
    const deleteRowsSpy = vi.spyOn(repository, "delete");
    const removeFilesSpy = vi.spyOn(storage, "remove");

    await deleteDocument(document.id);

    expect(await repository.find(sessionUser.id, document.id)).toBeNull();
    expect(revalidatePath).toHaveBeenCalledWith(routes.documents);
    expect(removeFilesSpy).not.toHaveBeenCalled();
    expect(storage.listKeys()).toHaveLength(2);

    await runAfterResponse();

    expect(storage.listKeys()).toEqual([]);
    expect(deleteRowsSpy.mock.invocationCallOrder[0]).toBeLessThan(
      removeFilesSpy.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("tries removing the files a second time when the first attempt fails", async () => {
    const document = await storeUploadedFile();
    const removeForReal = storage.remove.bind(storage);
    const remove = vi
      .spyOn(storage, "remove")
      .mockRejectedValueOnce(new Error("storage hiccup"))
      .mockImplementation(removeForReal);

    await deleteDocument(document.id);
    await runAfterResponse();

    expect(remove).toHaveBeenCalledTimes(2);
    expect(storage.listKeys()).toEqual([]);
  });

  it("leaves the files behind, rows gone, when both attempts fail", async () => {
    const document = await storeUploadedFile();
    const removeSpy = vi.spyOn(storage, "remove").mockRejectedValue(new Error("storage down"));
    const loggedSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(deleteDocument(document.id)).resolves.toBeNull();
    await expect(runAfterResponse()).resolves.toBeUndefined();

    expect(await repository.find(sessionUser.id, document.id)).toBeNull();
    expect(removeSpy).toHaveBeenCalledTimes(2);
    expect(storage.listKeys()).toHaveLength(1);
    expect(loggedSpy).toHaveBeenCalledWith(
      "Document files left in storage:",
      storage.listKeys(),
      expect.any(Error),
    );
  });

  it("deletes nothing of another user's", async () => {
    const theirs = await storeUploadedFile(OTHER_USER);

    await deleteDocument(theirs.id);
    await runAfterResponse();

    expect(await repository.find(OTHER_USER, theirs.id)).not.toBeNull();
    expect(storage.listKeys()).toHaveLength(1);
  });

  it("ignores an unknown document", async () => {
    await expect(deleteDocument(MISSING_ID)).resolves.toBeNull();
  });

  it("refuses, keeping rows and files, while an application has a version attached", async () => {
    const document = await storeUploadedFile();
    attachedVersionIds.add(document.versions[0]?.id ?? "");

    await expect(deleteDocument(document.id)).resolves.toBe(DocumentDeleteFailure.InUse);

    expect(after).not.toHaveBeenCalled();
    expect(await repository.find(sessionUser.id, document.id)).not.toBeNull();
    expect(storage.listKeys()).toHaveLength(1);
  });

  it("deletes nothing without a session", async () => {
    const document = await storeUploadedFile();
    mockSignedOut();

    await expect(deleteDocument(document.id)).rejects.toBeInstanceOf(Redirected);

    expect(after).not.toHaveBeenCalled();
    expect(await repository.find(sessionUser.id, document.id)).not.toBeNull();
    expect(storage.listKeys()).toHaveLength(1);
  });
});

describe("a read-only user", () => {
  // Each action with arguments that would change the seeded document.
  const writes: [string, (id: string) => Promise<unknown>][] = [
    [
      "uploadDocument",
      () => uploadDocument(buildForm({ ...details, [formField.file]: buildPdf() })),
    ],
    [
      "addDocumentVersion",
      (id) =>
        addDocumentVersion(id, buildForm({ [formField.label]: "", [formField.file]: buildPdf() })),
    ],
    ["renameDocument", (id) => renameDocument(id, "Renamed")],
    ["deleteDocument", (id) => deleteDocument(id)],
  ];

  it.each(writes)("is refused by %s before anything is read or stored", async (_, write) => {
    const document = await storeUploadedFile();
    const files = await storage.listOwnedBy(sessionUser.id);
    vi.mocked(requireUser).mockResolvedValue({ ...sessionUser, isReadOnly: true });

    const refusal = write(document.id);

    await expect(refusal).rejects.toBeInstanceOf(ReadOnlyAccountError);
    await expect(refusal).rejects.toSatisfy(isReadOnlyAccount);
    expect(createDocumentRepositoryForRequest).not.toHaveBeenCalled();
    expect(createDocumentStorageForRequest).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
    await expect(repository.list(sessionUser.id)).resolves.toEqual([document]);
    await expect(storage.listOwnedBy(sessionUser.id)).resolves.toEqual(files);
  });
});
