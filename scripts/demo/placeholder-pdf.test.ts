import { describe, expect, it } from "vitest";
import { checkFileContent, FILE_CONTENT_CHECK_BYTES } from "@/domain/document/format";
import { placeholderPdf } from "./placeholder-pdf";

async function readBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

describe("placeholderPdf", () => {
  it("passes the upload check as a PDF", async () => {
    const file = placeholderPdf(["CV, English", "Version 1"]);
    const leading = (await readBytes(file)).slice(0, FILE_CONTENT_CHECK_BYTES);

    expect(checkFileContent("cv.pdf", file.size, leading)).toEqual({ isOk: true, format: "pdf" });
  });

  it("points each cross-reference entry at the start of its object", async () => {
    const pdf = await placeholderPdf(["Title", "A line with (parentheses)"]).text();
    const xrefStart = Number(/startxref\n(\d+)/.exec(pdf)?.[1]);
    const entries = pdf
      .slice(xrefStart)
      .split("\n")
      .filter((line) => line.endsWith(" 00000 n "));

    expect(entries).toHaveLength(5);
    entries.forEach((entry, index) => {
      expect(pdf.startsWith(`${index + 1} 0 obj`, Number(entry.slice(0, 10)))).toBe(true);
    });
  });

  it("escapes what would end a PDF string and replaces what it cannot show", async () => {
    const pdf = await placeholderPdf(["Größe (draft) \\ done"]).text();

    expect(pdf).toContain("(Gr??e \\(draft\\) \\\\ done) Tj");
  });
});
