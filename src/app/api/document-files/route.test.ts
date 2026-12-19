import { beforeEach, describe, expect, it, vi } from "vitest";
import { redeemUploadPermission } from "@/adapters/supabase/upload-permission";
import { routes } from "@/app/routes";
import { MAX_DOCUMENT_FILE_BYTES } from "@/domain/document/format";
import { DocumentUploadFailure } from "@/domain/document/model";
import { documentFormField } from "@/domain/document/schema";
import { AuthenticationStatus } from "@/domain/user/model";
import { InMemoryDocumentRepository } from "@/test/in-memory-document.repository";
import { InMemoryDocumentStorage } from "@/test/in-memory-document.storage";
import { POST } from "./route";

vi.mock("@/adapters/supabase/upload-permission", () => ({ redeemUploadPermission: vi.fn() }));

const OWNER = "00000000-0000-4000-8000-00000000000a";
const UPLOAD_URL = new URL(routes.apiDocumentFiles, "https://applicator.example.test");
const PDF_CONTENT = "%PDF-1.7\n1 0 obj\n";

let documents: InMemoryDocumentRepository;
let storage: InMemoryDocumentStorage;

beforeEach(() => {
  vi.resetAllMocks();
  documents = new InMemoryDocumentRepository();
  storage = new InMemoryDocumentStorage();
  vi.mocked(redeemUploadPermission).mockResolvedValue({
    status: AuthenticationStatus.SignedIn,
    userId: OWNER,
    details: { type: "cover_letter", title: "Letter, Initech", language: "en" },
    documents,
    storage,
  });
});

function buildForm(file: File | string = new File([PDF_CONTENT], "letter.pdf")): FormData {
  const form = new FormData();
  form.set(documentFormField.file, file);
  return form;
}

function postUpload(
  body: FormData | string,
  headers: Record<string, string> = { authorization: "Bearer the-token" },
) {
  return POST(new Request(UPLOAD_URL, { method: "POST", headers, body }));
}

function expectNothingStored() {
  expect(documents.listAllStored()).toEqual([]);
  expect(storage.listKeys()).toEqual([]);
}

describe("POST /api/document-files", () => {
  it("creates the document the token describes, with the file as its first version", async () => {
    const response = await postUpload(buildForm());

    expect(redeemUploadPermission).toHaveBeenCalledWith("the-token");
    const [entry] = documents.listAllStored();
    const [key] = storage.listKeys();
    expect(entry).toMatchObject({
      userId: OWNER,
      document: {
        type: "cover_letter",
        title: "Letter, Initech",
        language: "en",
        versions: [
          {
            fileName: "letter.pdf",
            format: "pdf",
            sizeBytes: PDF_CONTENT.length,
            label: null,
            storageKey: key,
          },
        ],
      },
    });
    expect(storage.get(key ?? "")?.mediaType).toBe("application/pdf");
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      documentId: entry?.document.id,
      versionId: entry?.document.versions[0]?.id,
    });
  });

  it("takes what the document is from the token, not from the request", async () => {
    const form = buildForm();
    form.set(documentFormField.type, "cv");
    form.set(documentFormField.title, "CV");

    await postUpload(form);

    expect(documents.listAllStored()).toMatchObject([
      { document: { type: "cover_letter", title: "Letter, Initech" } },
    ]);
  });

  it("refuses a request without a token", async () => {
    const response = await postUpload(buildForm(), {});

    expect(response.status).toBe(401);
    expect(redeemUploadPermission).not.toHaveBeenCalled();
    expectNothingStored();
  });

  it("refuses a token that grants nothing", async () => {
    vi.mocked(redeemUploadPermission).mockResolvedValue({ status: AuthenticationStatus.SignedOut });

    const response = await postUpload(buildForm());

    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe('Bearer error="invalid_token"');
    expectNothingStored();
  });

  it("asks to come back later when Supabase cannot be reached", async () => {
    vi.mocked(redeemUploadPermission).mockResolvedValue({
      status: AuthenticationStatus.Unavailable,
    });

    expect((await postUpload(buildForm())).status).toBe(503);
  });

  it.each([
    ["no file", buildForm("letter.pdf"), 400, DocumentUploadFailure.Invalid],
    ["a body that is no form", PDF_CONTENT, 400, DocumentUploadFailure.Invalid],
    ["an empty file", buildForm(new File([], "letter.pdf")), 400, DocumentUploadFailure.Empty],
    [
      "a file over the limit",
      buildForm(new File([new Uint8Array(MAX_DOCUMENT_FILE_BYTES + 1)], "letter.pdf")),
      413,
      DocumentUploadFailure.TooLarge,
    ],
    [
      "an extension not accepted",
      buildForm(new File([PDF_CONTENT], "letter.html")),
      415,
      DocumentUploadFailure.UnsupportedType,
    ],
    [
      "content that is not what the extension says",
      buildForm(new File(["<html>"], "letter.pdf")),
      415,
      DocumentUploadFailure.ContentMismatch,
    ],
  ])("refuses %s, saying why", async (_case, body, status, refusal) => {
    const response = await postUpload(body);

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ refusal, message: expect.any(String) as string });
    expectNothingStored();
  });

  it("refuses a request declared far too large without reading its body", async () => {
    const request = new Request(UPLOAD_URL, {
      method: "POST",
      headers: { authorization: "Bearer the-token", "content-length": String(12 * 1024 * 1024) },
      body: buildForm(),
    });

    const response = await POST(request);

    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ refusal: DocumentUploadFailure.TooLarge });
    expect(request.bodyUsed).toBe(false);
    expectNothingStored();
  });

  it("creates no document when the file cannot be stored", async () => {
    vi.spyOn(storage, "save").mockRejectedValue(new Error("storage down"));

    await expect(postUpload(buildForm())).rejects.toThrow("storage down");

    expectNothingStored();
  });

  it("removes the file again when the document cannot be stored", async () => {
    vi.spyOn(documents, "create").mockRejectedValue(new Error("database down"));

    await expect(postUpload(buildForm())).rejects.toThrow("database down");

    expectNothingStored();
  });
});
