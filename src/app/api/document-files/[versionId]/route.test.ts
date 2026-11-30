import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDocumentRepositoryForRequest } from "@/adapters/supabase/document.repository";
import { createDocumentStorageForRequest } from "@/adapters/supabase/document.storage";
import { requireUser } from "@/app/auth/_utils/require-user";
import { buildDocumentFileOpenPath, buildDocumentFilePath, buildSignInPath } from "@/app/routes";
import type { DocumentFormat } from "@/domain/document/format";
import { FileDeliveryKind, FileDisposition } from "@/domain/document/storage";
import { InMemoryDocumentRepository } from "@/test/in-memory-document.repository";
import { InMemoryDocumentStorage } from "@/test/in-memory-document.storage";
import { GET } from "./route";

vi.mock("@/adapters/supabase/document.repository", () => ({
  createDocumentRepositoryForRequest: vi.fn(),
}));
vi.mock("@/adapters/supabase/document.storage", () => ({
  createDocumentStorageForRequest: vi.fn(),
}));
vi.mock("@/app/auth/_utils/require-user", () => ({ requireUser: vi.fn() }));

const sessionUser = {
  id: "00000000-0000-4000-8000-00000000000a",
  email: "ivan@example.test",
  createdAt: new Date("2026-09-01T00:00:00.000Z"),
  isReadOnly: false,
  timeZone: null,
};
const OTHER_USER = "00000000-0000-4000-8000-00000000000b";
const CONTENT = "%PDF-1.7\nhello";

let repository: InMemoryDocumentRepository;
let storage: InMemoryDocumentStorage;

beforeEach(() => {
  repository = new InMemoryDocumentRepository();
  storage = new InMemoryDocumentStorage();
  vi.mocked(createDocumentRepositoryForRequest).mockResolvedValue(repository);
  vi.mocked(createDocumentStorageForRequest).mockResolvedValue(storage);
  vi.mocked(requireUser).mockResolvedValue(sessionUser);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

async function storeVersion(
  owner: string,
  fileName = "Lebenslauf (März).pdf",
  format: DocumentFormat = "pdf",
) {
  const storageKey = await storage.save(owner, new Blob([CONTENT]), "application/pdf");
  const document = await repository.create(
    owner,
    { type: "cv", title: "CV", language: null },
    { storageKey, fileName, format, sizeBytes: CONTENT.length, label: null },
  );
  return document.versions[0]!;
}

function requestFile(path: string, versionId: string) {
  const request = new NextRequest(new URL(path, "http://localhost:3000"));
  return GET(request, { params: Promise.resolve({ versionId }) });
}

const requestDownload = (versionId: string) =>
  requestFile(buildDocumentFilePath(versionId), versionId);
const requestOpen = (versionId: string) =>
  requestFile(buildDocumentFileOpenPath(versionId), versionId);

describe("GET /api/document-files/[versionId]", () => {
  it("sends the browser on to the address the storage gives, never cached", async () => {
    const version = await storeVersion(sessionUser.id);
    const signed = "https://storage.example.test/signed/abc?token=t";
    const deliver = vi
      .spyOn(storage, "deliver")
      .mockResolvedValue({ kind: FileDeliveryKind.Redirect, url: signed });

    const response = await requestDownload(version.id);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(signed);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(deliver).toHaveBeenCalledWith(version.storageKey, {
      fileName: version.fileName,
      mediaType: "application/pdf",
      disposition: FileDisposition.Attachment,
    });
  });

  it("saves the bytes under the original name when the storage hands them over", async () => {
    const version = await storeVersion(sessionUser.id);

    const response = await requestDownload(version.id);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="Lebenslauf (M_rz).pdf"; filename*=UTF-8''Lebenslauf%20%28M%C3%A4rz%29.pdf`,
    );
    await expect(response.text()).resolves.toBe(CONTENT);
  });

  it("shows a PDF in the browser, still under its name, its type never sniffed", async () => {
    const version = await storeVersion(sessionUser.id, "cv.pdf");
    const deliverSpy = vi.spyOn(storage, "deliver");

    const response = await requestOpen(version.id);

    expect(deliverSpy).toHaveBeenCalledWith(
      version.storageKey,
      expect.objectContaining({ disposition: FileDisposition.Inline }),
    );
    expect(response.headers.get("content-disposition")).toBe(
      `inline; filename="cv.pdf"; filename*=UTF-8''cv.pdf`,
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    await expect(response.text()).resolves.toBe(CONTENT);
  });

  it("saves a format browsers cannot show, even when asked to show it", async () => {
    const version = await storeVersion(sessionUser.id, "letter.docx", "docx");

    const response = await requestOpen(version.id);

    expect(response.headers.get("content-disposition")).toMatch(/^attachment; /);
  });

  it("does not find another user's version", async () => {
    const theirs = await storeVersion(OTHER_USER);
    const deliverSpy = vi.spyOn(storage, "deliver");

    expect((await requestDownload(theirs.id)).status).toBe(404);
    expect((await requestOpen(theirs.id)).status).toBe(404);
    expect(deliverSpy).not.toHaveBeenCalled();
  });

  it.each(["not-a-uuid", "00000000-0000-4000-8000-0000000000ff"])(
    "does not find %s",
    async (versionId) => {
      expect((await requestDownload(versionId)).status).toBe(404);
    },
  );

  it("delivers nothing without a session", async () => {
    const version = await storeVersion(sessionUser.id);
    const redirected = new Error(`redirected to ${buildSignInPath()}`);
    vi.mocked(requireUser).mockRejectedValue(redirected);

    await expect(requestDownload(version.id)).rejects.toBe(redirected);
    expect(createDocumentStorageForRequest).not.toHaveBeenCalled();
  });
});
