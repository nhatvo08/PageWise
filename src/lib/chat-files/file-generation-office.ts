import JSZip from "jszip";
import { escapeXml } from "./office-xml";
export {
  type SlideDefinition, type DeckTheme, parseMarkdownToSlides, buildPptxBufferFromSlides,
} from "./file-generation-presentation";

function buildInlineDocxRuns(text: string): string {
  const tokenRe = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts = text.split(tokenRe).filter(Boolean);
  return parts
    .map((seg) => {
      if (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4) {
        return `<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(seg.slice(2, -2))}</w:t></w:r>`;
      }
      if (seg.startsWith("*") && seg.endsWith("*") && seg.length > 2) {
        return `<w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">${escapeXml(seg.slice(1, -1))}</w:t></w:r>`;
      }
      if (seg.startsWith("`") && seg.endsWith("`") && seg.length > 2) {
        return `<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:shd w:val="clear" w:fill="F1F5F9"/></w:rPr><w:t xml:space="preserve">${escapeXml(seg.slice(1, -1))}</w:t></w:r>`;
      }
      return `<w:r><w:t xml:space="preserve">${escapeXml(seg)}</w:t></w:r>`;
    })
    .join("");
}

function buildDocxTableXml(tableLines: string[]): string {
  const rows = tableLines
    .filter((line) => !/^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/.test(line.trim()))
    .map((line) =>
      line
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((c) => c.trim())
    );
  if (rows.length === 0) return "";
  const rowsXml = rows
    .map((cells, rIdx) => {
      const isHeader = rIdx === 0;
      const cellsXml = cells
        .map((cell) => {
          const shd = isHeader ? `<w:shd w:val="clear" w:fill="1F4E78"/>` : "";
          const runXml = isHeader
            ? `<w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr><w:t xml:space="preserve">${escapeXml(cell)}</w:t></w:r>`
            : buildInlineDocxRuns(cell);
          return `<w:tc><w:tcPr>${shd}<w:tcMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar></w:tcPr><w:p>${runXml}</w:p></w:tc>`;
        })
        .join("");
      return `<w:tr>${cellsXml}</w:tr>`;
    })
    .join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:color="E2E8F0"/><w:insideV w:val="single" w:sz="4" w:color="E2E8F0"/></w:tblBorders></w:tblPr>${rowsXml}</w:tbl>`;
}

export async function buildDocxBufferFromMarkdown(
  title: string,
  markdown: string,
  author?: string
): Promise<Buffer> {
  const zip = new JSZip();

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`
  );

  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  );

  zip.file(
    "word/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:color w:val="1E293B"/></w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault>
  </w:docDefaults>
</w:styles>`
  );

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];

  if (title.trim() && !markdown.trimStart().startsWith("# ")) {
    blocks.push(
      `<w:p><w:pPr><w:spacing w:after="160"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="40"/><w:color w:val="0F172A"/></w:rPr><w:t>${escapeXml(title.trim())}</w:t></w:r></w:p>`
    );
  }
  if (author?.trim()) {
    blocks.push(
      `<w:p><w:pPr><w:spacing w:after="200"/></w:pPr><w:r><w:rPr><w:i/><w:sz w:val="20"/><w:color w:val="64748B"/></w:rPr><w:t>${escapeXml(author.trim())}</w:t></w:r></w:p>`
    );
  }

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      for (const cl of codeLines) {
        blocks.push(
          `<w:p><w:pPr><w:shd w:val="clear" w:fill="F1F5F9"/><w:ind w:left="240" w:right="240"/><w:spacing w:after="40" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">${escapeXml(cl || " ")}</w:t></w:r></w:p>`
        );
      }
      continue;
    }

    // Markdown table
    if (trimmed.includes("|") && i + 1 < lines.length && /^\|?[\s:-]+\|[\s|:-]+$/.test(lines[i + 1].trim())) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        tableLines.push(lines[i]);
        i++;
      }
      const tbl = buildDocxTableXml(tableLines);
      if (tbl) blocks.push(tbl);
      continue;
    }

    // Horizontal rule
    if (/^([-*_]){3,}$/.test(trimmed)) {
      blocks.push(
        `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="CBD5E1"/></w:pBdr></w:pPr></w:p>`
      );
      i++;
      continue;
    }

    // Heading
    const hMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (hMatch) {
      const level = hMatch[1].length;
      const sz = level === 1 ? 36 : level === 2 ? 30 : level === 3 ? 25 : 22;
      const color = level <= 2 ? "1F4E78" : "0F172A";
      blocks.push(
        `<w:p><w:pPr><w:spacing w:before="200" w:after="100"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="${sz}"/><w:color w:val="${color}"/></w:rPr><w:t>${escapeXml(hMatch[2])}</w:t></w:r></w:p>`
      );
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith("> ")) {
      blocks.push(
        `<w:p><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="3B82F6"/></w:pBdr><w:shd w:val="clear" w:fill="F8FAFC"/><w:ind w:left="320"/></w:pPr>${buildInlineDocxRuns(trimmed.slice(2))}</w:p>`
      );
      i++;
      continue;
    }

    // Bullet or numbered list
    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    const numMatch = /^(\d+\.)\s+(.+)$/.exec(trimmed);
    if (bulletMatch || numMatch) {
      const text = bulletMatch ? `•  ${bulletMatch[1]}` : `${numMatch![1]}  ${numMatch![2]}`;
      blocks.push(
        `<w:p><w:pPr><w:ind w:left="360"/><w:spacing w:after="60"/></w:pPr>${buildInlineDocxRuns(text)}</w:p>`
      );
      i++;
      continue;
    }

    blocks.push(`<w:p>${buildInlineDocxRuns(trimmed)}</w:p>`);
    i++;
  }

  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${blocks.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body>
</w:document>`
  );

  return zip.generateAsync({ type: "nodebuffer" });
}
