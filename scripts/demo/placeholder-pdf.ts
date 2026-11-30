/**
 * A one-page PDF showing `lines` in Helvetica, the first as a heading.
 * Only printable ASCII is shown as written; other characters become "?".
 */
export function placeholderPdf(lines: readonly string[]): Blob {
  const toTextCommand = (line: string) =>
    line.replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, (character) => `\\${character}`);
  const [heading = "", ...body] = lines;
  const content = [
    "BT",
    "/F1 20 Tf 72 760 Td",
    `(${toTextCommand(heading)}) Tj`,
    "/F1 11 Tf 0 -32 Td",
    ...body.flatMap((line) => [`(${toTextCommand(line)}) Tj`, "0 -16 Td"]),
    "ET",
  ].join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];

  // The cross-reference table gives each object's byte offset; all of it is ASCII.
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  return new Blob([pdf], { type: "application/pdf" });
}
