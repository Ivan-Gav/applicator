import { type ApplicationJson, writeApplicationJson } from "@/domain/application/json";
import type {
  Application,
  ApplicationStatus,
  AttachedVersion,
  StatusEvent,
} from "@/domain/application/model";
import type { DocumentFormat } from "@/domain/document/format";
import type { Document, DocumentLanguage, DocumentType } from "@/domain/document/model";
import type { CalendarDay } from "@/lib/calendar-day";

/** The day an instant falls on in the owner's time zone. */
export type DayOf = (instant: Date) => CalendarDay;

/**
 * An application as the tools return it: its fields in the JSON format,
 * which is what create_application accepts, beside what only the tracker
 * writes. Only the full record carries the job description.
 */
export type ApplicationRecord = {
  id: string;
  application: Omit<ApplicationJson, "jobDescription">;
  /** The day the current status was entered. */
  statusChangedAt: string;
  lastContactAt?: string;
  archivedAt?: string;
};

export type StatusEventRecord = { status: ApplicationStatus; occurredAt: string };

/** A document version sent with an application, with the document it belongs to. */
export type SentDocumentRecord = {
  documentId: string;
  versionId: string;
  type: DocumentType;
  title: string;
  language?: DocumentLanguage;
  fileName: string;
  label?: string;
  uploadedAt: string;
};

export type FullApplicationRecord = Omit<ApplicationRecord, "application"> & {
  application: ApplicationJson;
  /** Oldest first. */
  statusHistory: StatusEventRecord[];
  documentsSent: SentDocumentRecord[];
};

export type DocumentVersionRecord = {
  id: string;
  fileName: string;
  format: DocumentFormat;
  label?: string;
  uploadedAt: string;
};

export type DocumentRecord = {
  id: string;
  type: DocumentType;
  title: string;
  language?: DocumentLanguage;
  /** Newest first; the first is the current one. */
  versions: DocumentVersionRecord[];
};

export function toApplicationRecord(application: Application, day: DayOf): ApplicationRecord {
  const record: ApplicationRecord = {
    id: application.id,
    application: writeApplicationJson({ ...application, jobDescription: null }, day),
    statusChangedAt: day(application.statusChangedAt),
  };
  if (application.lastContactAt !== null) {
    record.lastContactAt = day(application.lastContactAt);
  }
  if (application.archivedAt !== null) {
    record.archivedAt = day(application.archivedAt);
  }
  return record;
}

/** `documents` must hold every attached version's document; a version not found there is left out. */
export function toSentDocumentRecords(
  attached: readonly AttachedVersion[],
  documents: readonly Document[],
  day: DayOf,
): SentDocumentRecord[] {
  return attached.flatMap(({ documentId, versionId }) => {
    const document = documents.find(({ id }) => id === documentId);
    const version = document?.versions.find(({ id }) => id === versionId);
    if (!document || !version) {
      return [];
    }
    const sent: SentDocumentRecord = {
      documentId,
      versionId,
      type: document.type,
      title: document.title,
      fileName: version.fileName,
      uploadedAt: day(version.uploadedAt),
    };
    if (document.language !== null) {
      sent.language = document.language;
    }
    if (version.label !== null) {
      sent.label = version.label;
    }
    return [sent];
  });
}

/** `documents` as toSentDocumentRecords() takes them. */
export function toFullApplicationRecord(
  application: Application,
  history: readonly StatusEvent[],
  attached: readonly AttachedVersion[],
  documents: readonly Document[],
  day: DayOf,
): FullApplicationRecord {
  return {
    ...toApplicationRecord(application, day),
    application: writeApplicationJson(application, day),
    statusHistory: history.map(({ status, occurredAt }) => ({
      status,
      occurredAt: day(occurredAt),
    })),
    documentsSent: toSentDocumentRecords(attached, documents, day),
  };
}

export function toDocumentRecord(document: Document, day: DayOf): DocumentRecord {
  const record: DocumentRecord = {
    id: document.id,
    type: document.type,
    title: document.title,
    versions: document.versions.map((version) => {
      const written: DocumentVersionRecord = {
        id: version.id,
        fileName: version.fileName,
        format: version.format,
        uploadedAt: day(version.uploadedAt),
      };
      if (version.label !== null) {
        written.label = version.label;
      }
      return written;
    }),
  };
  if (document.language !== null) {
    record.language = document.language;
  }
  return record;
}
