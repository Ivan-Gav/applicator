import { redeemUploadPermission } from "@/adapters/supabase/upload-permission";
import { type FileFailure, MAX_DOCUMENT_FILE_BYTES } from "@/domain/document/format";
import { DocumentUploadFailure } from "@/domain/document/model";
import { documentFormField } from "@/domain/document/schema";
import { checkUploadedFile, uploadNewDocument } from "@/domain/document/upload";
import { AuthenticationStatus } from "@/domain/user/model";
import { readBearerToken } from "@/lib/bearer-token";
import { formatFileSize } from "@/lib/file-size";

// The file and the multipart overhead around it.
const MAX_REQUEST_BYTES = MAX_DOCUMENT_FILE_BYTES + 64 * 1024;

type Refusal = { status: number; message: string };

// Read by the assistant, so each says what to do about it.
const refusals: Record<FileFailure, Refusal> = {
  [DocumentUploadFailure.Invalid]: {
    status: 400,
    message: `Send multipart/form-data with the named file in the field "${documentFormField.file}".`,
  },
  [DocumentUploadFailure.Empty]: { status: 400, message: "The file is empty." },
  [DocumentUploadFailure.TooLarge]: {
    status: 413,
    message: `The file is larger than ${formatFileSize(MAX_DOCUMENT_FILE_BYTES)}, the most a document may have.`,
  },
  [DocumentUploadFailure.UnsupportedType]: {
    status: 415,
    message: "Files with this extension are not accepted.",
  },
  [DocumentUploadFailure.ContentMismatch]: {
    status: 415,
    message: "The file's content is not what its extension says.",
  },
};

function respondRefused(failure: FileFailure): Response {
  const { status, message } = refusals[failure];
  return Response.json({ refusal: failure, message }, { status });
}

function respondUnauthorized(): Response {
  return Response.json(
    {
      message:
        "The upload token is missing, expired or used already. Ask for a new permission to upload.",
    },
    { status: 401, headers: { "WWW-Authenticate": 'Bearer error="invalid_token"' } },
  );
}

async function readForm(request: Request): Promise<FormData | null> {
  try {
    return await request.formData();
  } catch {
    return null;
  }
}

/**
 * Creates a document from an uploaded file, for an assistant holding an upload
 * token. The token says what document it is and whose; the request carries only
 * the file. Any request that presents a token uses it up.
 */
export async function POST(request: Request) {
  // Not requireWriter(): the caller is a program with a token, not a browser with cookies.
  const token = readBearerToken(request);
  if (token === null) {
    return respondUnauthorized();
  }
  const session = await redeemUploadPermission(token);
  if (session.status === AuthenticationStatus.SignedOut) {
    return respondUnauthorized();
  }
  if (session.status === AuthenticationStatus.Unavailable) {
    return new Response(null, { status: 503 });
  }

  // Refused before the body is read.
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) {
    return respondRefused(DocumentUploadFailure.TooLarge);
  }
  const form = await readForm(request);
  const upload = await checkUploadedFile(form?.get(documentFormField.file) ?? null);
  if (!upload.isOk) {
    return respondRefused(upload.failure);
  }

  const version = await uploadNewDocument(session, session.userId, session.details, upload);
  return Response.json({ documentId: version.documentId, versionId: version.id }, { status: 201 });
}
