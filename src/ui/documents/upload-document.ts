import type { NewDocumentOutcome } from "@/domain/document/model";

/** Stores a new document; resolves with its id, or with why the upload was refused. */
export type UploadDocument = (form: FormData) => Promise<NewDocumentOutcome>;
