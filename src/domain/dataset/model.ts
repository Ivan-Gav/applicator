import type { ApplicationStatus } from "@/domain/application/model";
import type { CreateApplicationInput } from "@/domain/application/schema";
import type { DocumentFormat } from "@/domain/document/format";
import type { DocumentDetails } from "@/domain/document/model";

/**
 * Applications and documents written into an account in one go, with their
 * past: when each status was reached, which version went out with what.
 */
export type Dataset = {
  documents: readonly DatasetDocument[];
  applications: readonly DatasetApplication[];
};

export type DatasetDocument = {
  /** Names the document within the dataset; attachments refer to it. */
  key: string;
  details: DocumentDetails;
  /** Oldest first; the last is current. */
  versions: readonly DatasetDocumentVersion[];
};

export type DatasetDocumentVersion = {
  fileName: string;
  format: DocumentFormat;
  label: string | null;
  uploadedAt: Date;
  content: Blob;
};

export type DatasetStatusStep = { status: ApplicationStatus; at: Date };

export type DatasetAttachment = {
  /** The key of a document in the same dataset. */
  document: string;
  /** Which of its versions, counted from 0, the oldest. */
  version: number;
};

export type DatasetApplication = {
  /** Every field but status and appliedAt, which follow from the history. */
  fields: Omit<CreateApplicationInput, "status" | "appliedAt">;
  /** Oldest first: the first step is when it was recorded, the last its current status. */
  history: readonly DatasetStatusStep[];
  archivedAt: Date | null;
  /** In the order they are listed. */
  attachments: readonly DatasetAttachment[];
};
