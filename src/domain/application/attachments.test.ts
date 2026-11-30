import { describe, expect, it } from "vitest";
import {
  isAttached,
  isSameAttachmentList,
  attachDocument,
  detachDocument,
  changeVersionSent,
} from "./attachments";

const cv = { id: "cv", versions: [{ id: "cv-2" }, { id: "cv-1" }] };
const attachedCv = { documentId: "cv", versionId: "cv-1" };
const attachedLetter = { documentId: "letter", versionId: "letter-1" };

describe("attachDocument", () => {
  it("adds the document last, at its current version", () => {
    expect(attachDocument([attachedLetter], cv)).toEqual([
      attachedLetter,
      { documentId: "cv", versionId: "cv-2" },
    ]);
  });

  it("attaches a document once: one already attached leaves the list as it is", () => {
    const attached = [attachedCv];

    expect(attachDocument(attached, cv)).toBe(attached);
  });

  it("leaves the list as it is for a document without versions", () => {
    expect(attachDocument([], { id: "empty", versions: [] })).toEqual([]);
  });
});

describe("changeVersionSent", () => {
  it("changes the version on the document's attachment, in the same place", () => {
    expect(changeVersionSent([attachedCv, attachedLetter], "cv", "cv-2")).toEqual([
      { documentId: "cv", versionId: "cv-2" },
      attachedLetter,
    ]);
  });
});

describe("detachDocument", () => {
  it("removes the document's attachment only", () => {
    expect(detachDocument([attachedCv, attachedLetter], "cv")).toEqual([attachedLetter]);
  });
});

describe("isAttached", () => {
  it("tells whether the document is attached, at any version", () => {
    expect(isAttached([attachedCv], "cv")).toBe(true);
    expect(isAttached([attachedCv], "letter")).toBe(false);
  });
});

describe("isSameAttachmentList", () => {
  it("counts the same versions in the same order as the same", () => {
    expect(
      isSameAttachmentList([attachedCv, attachedLetter], [{ ...attachedCv }, attachedLetter]),
    ).toBe(true);
  });

  it("tells apart another version, another order and another length", () => {
    expect(isSameAttachmentList([attachedCv], [{ documentId: "cv", versionId: "cv-2" }])).toBe(
      false,
    );
    expect(isSameAttachmentList([attachedCv, attachedLetter], [attachedLetter, attachedCv])).toBe(
      false,
    );
    expect(isSameAttachmentList([attachedCv], [attachedCv, attachedLetter])).toBe(false);
  });
});
