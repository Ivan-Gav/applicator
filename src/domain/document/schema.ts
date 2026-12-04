import { z } from "zod";
import { blankToNull } from "@/lib/blank-to-null";
import {
  documentLanguages,
  documentTypes,
  MAX_DOCUMENT_TITLE_LENGTH,
  MAX_VERSION_LABEL_LENGTH,
} from "./model";

/** The names of the upload form's fields, as the upload actions read them. */
export const documentFormField = {
  file: "file",
  type: "type",
  title: "title",
  language: "language",
  label: "label",
} as const;

export const documentTitleSchema = z.string().trim().min(1).max(MAX_DOCUMENT_TITLE_LENGTH);

export const versionLabelSchema = z.preprocess(
  blankToNull,
  z.string().trim().min(1).max(MAX_VERSION_LABEL_LENGTH).nullable(),
);

export const documentDetailsSchema = z.object({
  type: z.enum(documentTypes),
  title: documentTitleSchema,
  language: z.preprocess(blankToNull, z.enum(documentLanguages).nullable()),
});

export const documentIdSchema = z.uuid();
