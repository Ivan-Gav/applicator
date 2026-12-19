"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { createDocumentRepositoryForRequest } from "@/adapters/supabase/document.repository";
import { createDocumentStorageForRequest } from "@/adapters/supabase/document.storage";
import { requireWriter } from "@/app/auth/_utils/require-writer";
import { routes } from "@/app/routes";
import {
  DocumentDeleteFailure,
  type DocumentUploadOutcome,
  DocumentUploadFailure,
  type NewDocumentOutcome,
} from "@/domain/document/model";
import {
  documentDetailsSchema,
  documentFormField,
  documentIdSchema,
  documentTitleSchema,
  versionLabelSchema,
} from "@/domain/document/schema";
import {
  checkUploadedFile,
  removeFiles,
  type UploadDestination,
  uploadNewDocument,
  uploadNextVersion,
} from "@/domain/document/upload";

const stored: DocumentUploadOutcome = { failure: null };

function toRefusal(failure: DocumentUploadFailure): { failure: DocumentUploadFailure } {
  return { failure };
}

async function openUploadDestination(): Promise<UploadDestination> {
  const [documents, storage] = await Promise.all([
    createDocumentRepositoryForRequest(),
    createDocumentStorageForRequest(),
  ]);
  return { documents, storage };
}

// The documents list, and every application page, which lists documents to attach.
function revalidateDocuments() {
  revalidatePath(routes.documents);
  revalidatePath(routes.applications, "layout");
}

/** Stores a new document with the uploaded file as its first version, and resolves with its id. */
export async function uploadDocument(form: FormData): Promise<NewDocumentOutcome> {
  const user = await requireWriter();
  const formField = documentFormField;
  const details = documentDetailsSchema.safeParse({
    type: form.get(formField.type),
    title: form.get(formField.title),
    language: form.get(formField.language),
  });
  const label = versionLabelSchema.safeParse(form.get(formField.label));
  if (!details.success || !label.success) {
    return toRefusal(DocumentUploadFailure.Invalid);
  }
  const upload = await checkUploadedFile(form.get(formField.file));
  if (!upload.isOk) {
    return toRefusal(upload.failure);
  }

  const destination = await openUploadDestination();
  const { documentId } = await uploadNewDocument(
    destination,
    user.id,
    details.data,
    upload,
    label.data,
  );
  revalidateDocuments();
  return { failure: null, documentId };
}

/** Adds the uploaded file as the newest version of a document, which is then its current one. */
export async function addDocumentVersion(
  documentId: unknown,
  form: FormData,
): Promise<DocumentUploadOutcome> {
  const user = await requireWriter();
  const id = documentIdSchema.safeParse(documentId);
  const label = versionLabelSchema.safeParse(form.get(documentFormField.label));
  if (!id.success || !label.success) {
    return toRefusal(DocumentUploadFailure.Invalid);
  }
  const upload = await checkUploadedFile(form.get(documentFormField.file));
  if (!upload.isOk) {
    return toRefusal(upload.failure);
  }

  const destination = await openUploadDestination();
  const added = await uploadNextVersion(destination, user.id, id.data, upload, label.data);
  revalidateDocuments();
  return added === null ? toRefusal(DocumentUploadFailure.Missing) : stored;
}

/** Whether the title was valid and the document still there to take it. */
export async function renameDocument(documentId: unknown, title: unknown): Promise<boolean> {
  const user = await requireWriter();
  const id = documentIdSchema.safeParse(documentId);
  const parsed = documentTitleSchema.safeParse(title);
  if (!id.success || !parsed.success) {
    return false;
  }
  const repository = await createDocumentRepositoryForRequest();
  const isRenamed = await repository.rename(user.id, id.data, parsed.data);
  revalidateDocuments();
  return isRenamed;
}

/**
 * Deletes the rows first, then the files. A failure between the two leaves a
 * file no row names, never a row naming a missing file. The files go after
 * the response: once the rows are gone, the deletion is done for the user.
 * Resolves with why nothing was deleted, or null.
 */
export async function deleteDocument(documentId: unknown): Promise<DocumentDeleteFailure | null> {
  const user = await requireWriter();
  const id = documentIdSchema.safeParse(documentId);
  if (!id.success) {
    return null;
  }
  const { documents, storage } = await openUploadDestination();
  const keys = await documents.delete(user.id, id.data);
  revalidateDocuments();
  if (keys === null) {
    return DocumentDeleteFailure.InUse;
  }
  after(() => removeFiles(storage, keys));
  return null;
}
