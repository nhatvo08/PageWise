import { Document, HeadingLevel, Packer, Paragraph } from "docx";
import JSZip from "jszip";

// Two pages, the first has two text columns, the second has image-only content.
function pdf(left: string, right: string) {
  const stream = (s: string) => "<< /Length " + s.length + " >>\nstream\n" + s + "\nendstream";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>",
    ...[6, 7].map(n => "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents " + n + " 0 R >>"),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    stream("BT /F1 10 Tf 30 710 Td (" + left + ") Tj 300 0 Td (" + right + ") Tj ET"),
    stream("q 120 0 0 120 40 40 cm BI /W 1 /H 1 /CS /RGB /BPC 8 /F /AHx ID 111111> EI Q"),
  ];
  let file = "%PDF-1.4\n";
  let xref = "xref\n0 8\n0000000000 65535 f \n";
  objects.forEach((object, index) => {
    xref += String(file.length).padStart(10, "0") + " 00000 n \n";
    file += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
  });
  return Buffer.from(file + xref + "trailer\n<< /Root 1 0 R /Size 8 >>\nstartxref\n" + file.length + "\n%%EOF\n");
}

export async function documents(i: number) {
  const heading = "Chapter " + (i + 1) + " Simulation";
  const start = "Physics experiment " + (1000 + i) + " measures speed.";
  const end = "Closing reading " + (2 * i + 4) + " m/s.";
  const vi = "Động năng tăng theo bình phương vận tốc.";
  const formula = "E = " + (i + 1) + " * v^2 / 2";
  const table = '<table><tr><th>Mass</th><th>Speed</th></tr><tr><td>' + (i + 1) + ' kg</td><td>' + (2 * i + 4) + ' m/s</td></tr></table>';
  const html = "<html><head><title>Lab</title></head><body><h1>" + heading + "</h1><p>" +
    [start, vi, formula].join("</p><p>") + "</p>" + table + "<p>" + end + "</p></body></html>";
  const doc = new Document({ sections: [{ children: [new Paragraph({ heading: HeadingLevel.HEADING_1, text: heading }),
    ...[start, vi, formula, end].map(t => new Paragraph(t))] }] });
  const book = new JSZip();
  book.file("mimetype", "application/epub+zip");
  book.file("META-INF/container.xml", '<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>');
  book.file("book.opf", '<package><metadata><title>Lab</title></metadata><manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/></spine></package>');
  book.file("one.xhtml", html);
  const files = {
    pdf: pdf(start, end), docx: await Packer.toBuffer(doc), epub: await book.generateAsync({ type: "nodebuffer" }),
    html: Buffer.from(html),
    md: Buffer.from(["# " + heading, start, vi, formula, "const energy = mass * speed ** 2 / 2", end].join("\n\n")),
  };
  return { start, end, heading, vi, formula, files };
}
