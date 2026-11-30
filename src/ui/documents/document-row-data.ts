import type { ApplicationStatus, DocumentUse } from "@/domain/application/model";
import type { DocumentFormat } from "@/domain/document/format";
import type {
  Document,
  DocumentLanguage,
  DocumentType,
  DocumentVersion,
} from "@/domain/document/model";
import { hasVersions } from "@/domain/document/rules";
import { messages } from "@/ui/messages";

/** One version as its row shows it, with where its file is opened and saved from. */
export type DocumentRowVersion = {
  id: string;
  /** Its label, or "Original" or "Version N" without one. */
  name: string;
  fileName: string;
  format: DocumentFormat;
  sizeBytes: number;
  uploadedAt: Date;
  open: string;
  download: string;
};

/** An application the document is attached to, as the refused deletion lists it. */
export type DocumentUseRow = {
  applicationId: string;
  /** Its page. */
  href: string;
  companyName: string;
  positionTitle: string;
  status: ApplicationStatus;
  isArchived: boolean;
  /** The name of the version sent; null when the document has no versions to tell apart. */
  version: string | null;
};

/**
 * What a document's row needs and nothing more: it goes to the browser, so
 * storage keys and ids the row does not use stay on the server.
 */
export type DocumentRowData = {
  id: string;
  title: string;
  type: DocumentType;
  language: DocumentLanguage | null;
  /** Newest first, as the version select lists them. */
  versions: DocumentRowVersion[];
  /** Whether there are versions to tell apart; without, the row names no version. */
  hasVersions: boolean;
  /** The applications holding the document, newest first; while any do, it cannot be deleted. */
  uses: DocumentUseRow[];
};

const t = messages.documents.versions;

/** A version's label, or its place counting from the first upload, which is the original. */
export function formatVersionName(document: Document, version: DocumentVersion): string {
  if (version.label !== null) {
    return version.label;
  }
  const number = document.versions.length - document.versions.indexOf(version);
  return number === 1 ? t.original : t.numbered(number);
}

/**
 * `uses` may hold other documents' uses, in the order to list them: newest
 * application first.
 */
export function toDocumentRowData(
  document: Document,
  fileHref: (versionId: string) => string,
  fileOpenHref: (versionId: string) => string,
  uses: readonly DocumentUse[],
  applicationHref: (applicationId: string) => string,
): DocumentRowData {
  const hasVersionsToTellApart = hasVersions(document);
  return {
    id: document.id,
    title: document.title,
    type: document.type,
    language: document.language,
    versions: document.versions.map((version) => ({
      id: version.id,
      name: formatVersionName(document, version),
      fileName: version.fileName,
      format: version.format,
      sizeBytes: version.sizeBytes,
      uploadedAt: version.uploadedAt,
      open: fileOpenHref(version.id),
      download: fileHref(version.id),
    })),
    hasVersions: hasVersionsToTellApart,
    uses: uses
      .filter((use) => use.documentId === document.id)
      .map(({ application, versionId }) => {
        const version = document.versions.find((candidate) => candidate.id === versionId);
        return {
          applicationId: application.id,
          href: applicationHref(application.id),
          companyName: application.companyName,
          positionTitle: application.positionTitle,
          status: application.status,
          isArchived: application.archivedAt !== null,
          version: hasVersionsToTellApart && version ? formatVersionName(document, version) : null,
        };
      }),
  };
}
