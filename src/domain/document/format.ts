import { DocumentUploadFailure } from "./model";

/** The largest file accepted: 4 MiB. */
export const MAX_DOCUMENT_FILE_BYTES = 4 * 1024 * 1024;

/** The longest file name kept; file systems allow no longer ones. */
export const MAX_FILE_NAME_LENGTH = 255;

/** How many leading bytes checkFileContent() reads. */
export const FILE_CONTENT_CHECK_BYTES = 512;

/** The file formats accepted, by an allowlist. */
export const documentFormats = [
  "pdf",
  "doc",
  "docx",
  "odt",
  "rtf",
  "txt",
  "png",
  "jpeg",
  "webp",
] as const;
export type DocumentFormat = (typeof documentFormats)[number];

type ByteAt = { offset: number; bytes: readonly number[] };

type FormatDetails = {
  mediaType: string;
  /** Lower case, with the dot. */
  extensions: readonly string[];
  /** Bytes every file of the format holds at the given offsets; empty for plain text. */
  signature: readonly ByteAt[];
  /** Whether browsers show such a file themselves, so it can be opened rather than only saved. */
  canOpenInBrowser: boolean;
};

const toAsciiCodes = (text: string) => [...text].map((character) => character.charCodeAt(0));
// ZIP: the container of DOCX and ODT.
const zip = [{ offset: 0, bytes: [0x50, 0x4b, 0x03, 0x04] }];

export const formatDetails = {
  pdf: {
    mediaType: "application/pdf",
    extensions: [".pdf"],
    signature: [{ offset: 0, bytes: toAsciiCodes("%PDF-") }],
    canOpenInBrowser: true,
  },
  doc: {
    mediaType: "application/msword",
    extensions: [".doc"],
    signature: [{ offset: 0, bytes: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] }],
    canOpenInBrowser: false,
  },
  docx: {
    mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    extensions: [".docx"],
    signature: zip,
    canOpenInBrowser: false,
  },
  odt: {
    mediaType: "application/vnd.oasis.opendocument.text",
    extensions: [".odt"],
    signature: zip,
    canOpenInBrowser: false,
  },
  rtf: {
    mediaType: "application/rtf",
    extensions: [".rtf"],
    signature: [{ offset: 0, bytes: toAsciiCodes("{\\rtf") }],
    canOpenInBrowser: false,
  },
  txt: {
    mediaType: "text/plain",
    extensions: [".txt"],
    signature: [],
    canOpenInBrowser: true,
  },
  png: {
    mediaType: "image/png",
    extensions: [".png"],
    signature: [{ offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] }],
    canOpenInBrowser: true,
  },
  jpeg: {
    mediaType: "image/jpeg",
    extensions: [".jpg", ".jpeg"],
    signature: [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }],
    canOpenInBrowser: true,
  },
  webp: {
    mediaType: "image/webp",
    extensions: [".webp"],
    signature: [
      { offset: 0, bytes: toAsciiCodes("RIFF") },
      { offset: 8, bytes: toAsciiCodes("WEBP") },
    ],
    canOpenInBrowser: true,
  },
} as const satisfies Record<DocumentFormat, FormatDetails>;

/** Every accepted extension and media type, as a file input's `accept` takes them. */
export const acceptedFormats = documentFormats
  .flatMap((format) => [...formatDetails[format].extensions, formatDetails[format].mediaType])
  .join(",");

/** The format a file name's extension stands for, or null when the allowlist does not hold it. */
export function findFormatByName(fileName: string): DocumentFormat | null {
  const dot = fileName.lastIndexOf(".");
  if (dot === -1) {
    return null;
  }
  const extension = fileName.slice(dot).toLowerCase();
  return (
    documentFormats.find((format) =>
      (formatDetails[format].extensions as readonly string[]).includes(extension),
    ) ?? null
  );
}

/** The format stored under a media type, or null for one the allowlist does not hold. */
export function findFormatByMediaType(mediaType: string): DocumentFormat | null {
  return documentFormats.find((format) => formatDetails[format].mediaType === mediaType) ?? null;
}

/** Why a file itself is refused, whatever document it is for. */
export type FileFailure = Exclude<DocumentUploadFailure, typeof DocumentUploadFailure.Missing>;

export type FileCheck =
  | { isOk: true; format: DocumentFormat }
  | { isOk: false; failure: FileFailure };

/**
 * What can be told from a file's name and size alone. The browser checks this
 * before uploading; the server checks it again with checkFileContent().
 */
export function checkFileNameAndSize(fileName: string, sizeBytes: number): FileCheck {
  if (fileName.length === 0 || fileName.length > MAX_FILE_NAME_LENGTH) {
    return { isOk: false, failure: DocumentUploadFailure.Invalid };
  }
  if (sizeBytes === 0) {
    return { isOk: false, failure: DocumentUploadFailure.Empty };
  }
  if (sizeBytes > MAX_DOCUMENT_FILE_BYTES) {
    return { isOk: false, failure: DocumentUploadFailure.TooLarge };
  }
  const format = findFormatByName(fileName);
  return format === null
    ? { isOk: false, failure: DocumentUploadFailure.UnsupportedType }
    : { isOk: true, format };
}

/**
 * checkFileNameAndSize(), and whether the file starts the way files of its
 * format do. `leadingBytes` are its first FILE_CONTENT_CHECK_BYTES bytes, or all
 * of a shorter file. Plain text has no signature; it must not hold a NUL byte.
 */
export function checkFileContent(
  fileName: string,
  sizeBytes: number,
  leadingBytes: Uint8Array,
): FileCheck {
  const check = checkFileNameAndSize(fileName, sizeBytes);
  if (!check.isOk) {
    return check;
  }
  const { signature } = formatDetails[check.format];
  const isSignatureMatching =
    signature.length === 0
      ? !leadingBytes.includes(0)
      : signature.every(({ offset, bytes }) =>
          bytes.every((byte, index) => leadingBytes[offset + index] === byte),
        );
  return isSignatureMatching
    ? check
    : { isOk: false, failure: DocumentUploadFailure.ContentMismatch };
}
