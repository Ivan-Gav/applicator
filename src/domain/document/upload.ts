import {
  checkFileContent,
  type DocumentFormat,
  FILE_CONTENT_CHECK_BYTES,
  type FileFailure,
  formatDetails,
} from "./format";
import {
  type DocumentDetails,
  DocumentUploadFailure,
  type DocumentVersion,
  type NewDocumentVersion,
} from "./model";
import type { DocumentRepository } from "./repository";
import { getCurrentVersion } from "./rules";
import type { DocumentStorage, StorageKey } from "./storage";

/** Where an upload goes: the rows and the files, both acting for the same user. */
export type UploadDestination = {
  documents: DocumentRepository;
  storage: DocumentStorage;
};

/** A file that passed the checks. */
export type AcceptedFile = { file: File; format: DocumentFormat };

export type UploadedFileCheck =
  | ({ isOk: true } & AcceptedFile)
  | { isOk: false; failure: FileFailure };

/** The file of an upload form, if it passes the checks, or why it does not. */
export async function checkUploadedFile(
  entry: FormDataEntryValue | null,
): Promise<UploadedFileCheck> {
  if (!(entry instanceof File)) {
    return { isOk: false, failure: DocumentUploadFailure.Invalid };
  }
  const leadingBytes = new Uint8Array(await entry.slice(0, FILE_CONTENT_CHECK_BYTES).arrayBuffer());
  const check = checkFileContent(entry.name, entry.size, leadingBytes);
  return check.isOk ? { isOk: true, file: entry, format: check.format } : check;
}

/**
 * Removes files whose rows are gone, trying twice. A file that still fails is
 * left behind for the maintenance script; the rows, which the app shows, are
 * already correct.
 */
export async function removeFiles(
  storage: DocumentStorage,
  keys: readonly StorageKey[],
): Promise<void> {
  try {
    await storage.remove(keys);
  } catch {
    try {
      await storage.remove(keys);
    } catch (error) {
      console.error("Document files left in storage:", keys, error);
    }
  }
}

async function findVersionByKey(
  documents: DocumentRepository,
  userId: string,
  storageKey: StorageKey,
): Promise<DocumentVersion | null> {
  const all = await documents.list(userId);
  return (
    all.flatMap(({ versions }) => versions).find((one) => one.storageKey === storageKey) ?? null
  );
}

/**
 * Stores the file, then the row naming it, so that a row never names a
 * missing file. `storeRow` resolves with null when there is no document to add
 * to. It may fail after the row was stored, as when the answer is lost: then the
 * stored version is the result. The file is removed only once no row is known
 * to name it; one left behind is cleared by the maintenance script.
 */
async function storeVersion<T extends null>(
  { documents, storage }: UploadDestination,
  userId: string,
  { file, format }: AcceptedFile,
  label: string | null,
  storeRow: (version: NewDocumentVersion) => Promise<DocumentVersion | T>,
): Promise<DocumentVersion | T> {
  const storageKey = await storage.save(userId, file, formatDetails[format].mediaType);
  const version = { storageKey, fileName: file.name, format, sizeBytes: file.size, label };
  let stored: DocumentVersion | T;
  try {
    stored = await storeRow(version);
  } catch (error) {
    let found: DocumentVersion | null;
    try {
      found = await findVersionByKey(documents, userId, storageKey);
    } catch {
      console.error("Document file kept, as its row may be stored:", storageKey);
      throw error;
    }
    if (found === null) {
      await removeFiles(storage, [storageKey]);
      throw error;
    }
    return found;
  }
  if (stored === null) {
    await removeFiles(storage, [storageKey]);
  }
  return stored;
}

/** Stores a new document with the file as its first version, and resolves with that version. */
export function uploadNewDocument(
  destination: UploadDestination,
  userId: string,
  details: DocumentDetails,
  accepted: AcceptedFile,
  label: string | null = null,
): Promise<DocumentVersion> {
  return storeVersion<never>(destination, userId, accepted, label, async (version) =>
    getCurrentVersion(await destination.documents.create(userId, details, version)),
  );
}

/** Adds the file as the document's newest version. `null` when there is no such document. */
export function uploadNextVersion(
  destination: UploadDestination,
  userId: string,
  documentId: string,
  accepted: AcceptedFile,
  label: string | null,
): Promise<DocumentVersion | null> {
  return storeVersion<null>(destination, userId, accepted, label, (version) =>
    destination.documents.addVersion(userId, documentId, version),
  );
}
