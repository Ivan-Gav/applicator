import { beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryDocumentRepository } from "@/test/in-memory-document.repository";
import { InMemoryDocumentStorage } from "@/test/in-memory-document.storage";
import type { DocumentDetails } from "./model";
import { type AcceptedFile, uploadNewDocument, uploadNextVersion } from "./upload";

const OWNER = "00000000-0000-4000-8000-00000000000a";
const details: DocumentDetails = { type: "cover_letter", title: "Letter", language: null };
const accepted: AcceptedFile = { file: new File(["%PDF-"], "letter.pdf"), format: "pdf" };
const lostAnswer = new Error("connection lost");

let documents: InMemoryDocumentRepository;
let storage: InMemoryDocumentStorage;

beforeEach(() => {
  vi.restoreAllMocks();
  documents = new InMemoryDocumentRepository();
  storage = new InMemoryDocumentStorage();
});

describe("uploadNewDocument", () => {
  it("removes the file when no row was stored", async () => {
    vi.spyOn(documents, "create").mockRejectedValue(lostAnswer);

    await expect(uploadNewDocument({ documents, storage }, OWNER, details, accepted)).rejects.toBe(
      lostAnswer,
    );

    expect(storage.listKeys()).toEqual([]);
  });

  it("succeeds, keeping the file, when the row was stored but the answer was lost", async () => {
    const create = documents.create.bind(documents);
    vi.spyOn(documents, "create").mockImplementation(async (...args) => {
      await create(...args);
      throw lostAnswer;
    });

    const version = await uploadNewDocument({ documents, storage }, OWNER, details, accepted);

    const [entry] = documents.listAllStored();
    expect(version).toEqual(entry?.document.versions[0]);
    expect(storage.listKeys()).toEqual([version.storageKey]);
  });

  it("keeps the file when it cannot tell whether the row was stored", async () => {
    vi.spyOn(documents, "create").mockRejectedValue(lostAnswer);
    vi.spyOn(documents, "list").mockRejectedValue(new Error("still down"));
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(uploadNewDocument({ documents, storage }, OWNER, details, accepted)).rejects.toBe(
      lostAnswer,
    );

    const keys = storage.listKeys();
    expect(keys).toHaveLength(1);
    expect(consoleErrorSpy).toHaveBeenCalledWith(expect.any(String), keys[0]);
  });
});

describe("uploadNextVersion", () => {
  it("succeeds, keeping the file, when the row was stored but the answer was lost", async () => {
    const first = await uploadNewDocument({ documents, storage }, OWNER, details, accepted);
    const addVersion = documents.addVersion.bind(documents);
    vi.spyOn(documents, "addVersion").mockImplementation(async (...args) => {
      await addVersion(...args);
      throw lostAnswer;
    });

    const added = await uploadNextVersion(
      { documents, storage },
      OWNER,
      first.documentId,
      accepted,
      "short",
    );

    expect(added).toMatchObject({ documentId: first.documentId, label: "short" });
    expect(storage.listKeys()).toEqual([first.storageKey, added?.storageKey]);
  });

  it("removes the file when there is no such document", async () => {
    const added = await uploadNextVersion(
      { documents, storage },
      OWNER,
      "00000000-0000-4000-8000-0000000000ff",
      accepted,
      null,
    );

    expect(added).toBeNull();
    expect(storage.listKeys()).toEqual([]);
  });
});
