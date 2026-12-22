import JSZip from "jszip";

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colIndexToLetters(idx: number): string {
  let n = idx + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export async function buildXlsxBufferFromSheets(
  sheets: Array<{
    name: string;
    rows: Array<Array<string | number | boolean | null | undefined>>;
  }>
): Promise<Buffer> {
  const safeSheets =
    sheets.length > 0
      ? sheets.slice(0, 20)
      : [{ name: "Sheet1", rows: [["No data"]] }];

  const zip = new JSZip();

  const contentTypesOverrides = safeSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join("");

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesOverrides}
</Types>`
  );

  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  const sheetDefsXml = safeSheets
    .map((s, i) => {
      const cleanName = escapeXml(
        (s.name || `Sheet${i + 1}`).replace(/[:\\/?*[\]]/g, "_").slice(0, 31)
      );
      return `<sheet name="${cleanName}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`;
    })
    .join("");

  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetDefsXml}</sheets>
</workbook>`
  );

  const wbRelsXml = [
    ...safeSheets.map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    ),
    `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
  ].join("");

  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${wbRelsXml}
</Relationships>`
  );

  zip.file(
    "xl/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD9E1F2"/></left>
      <right style="thin"><color rgb="FFD9E1F2"/></right>
      <top style="thin"><color rgb="FFD9E1F2"/></top>
      <bottom style="thin"><color rgb="FFD9E1F2"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
  </cellXfs>
</styleSheet>`
  );

  safeSheets.forEach((sheet, idx) => {
    const colWidths: number[] = [];
    const limitedRows = sheet.rows.slice(0, 10_000);
    const rowsXml = limitedRows
      .map((row, rIdx) => {
        const styleAttr = rIdx === 0 ? ` s="1"` : ` s="0"`;
        const cellsXml = row
          .slice(0, 100)
          .map((val, cIdx) => {
            const strLen = val == null ? 0 : String(val).length;
            colWidths[cIdx] = Math.min(48, Math.max(colWidths[cIdx] ?? 10, strLen + 3));
            const ref = `${colIndexToLetters(cIdx)}${rIdx + 1}`;
            if (val === null || val === undefined || val === "") {
              return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t></t></is></c>`;
            }
            if (typeof val === "number" && Number.isFinite(val)) {
              return `<c r="${ref}"${styleAttr}><v>${val}</v></c>`;
            }
            if (typeof val === "boolean") {
              return `<c r="${ref}"${styleAttr} t="b"><v>${val ? 1 : 0}</v></c>`;
            }
            const text = String(val);
            if (text.startsWith("=") && text.length > 1 && rIdx > 0) {
              return `<c r="${ref}"${styleAttr}><f>${escapeXml(text.slice(1))}</f></c>`;
            }
            return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t>${escapeXml(text)}</t></is></c>`;
          })
          .join("");
        return `<row r="${rIdx + 1}">${cellsXml}</row>`;
      })
      .join("");

    const colsXml =
      colWidths.length > 0
        ? `<cols>${colWidths
            .map(
              (w, i) =>
                `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`
            )
            .join("")}</cols>`
        : "";

    zip.file(
      `xl/worksheets/sheet${idx + 1}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
</worksheet>`
    );
  });

  return zip.generateAsync({ type: "nodebuffer" });
}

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

export interface SlideDefinition {
  title: string;
  subtitle?: string;
  bullets?: string[];
  body?: string;
  notes?: string;
  layout?: "title" | "content" | "two_column";
}

export type DeckTheme = "light" | "dark" | "corporate" | "academic";

const DECK_THEMES: Record<
  DeckTheme,
  { bg: string; accent: string; titleColor: string; textColor: string; mutedColor: string }
> = {
  light: {
    bg: "FFFFFF",
    accent: "2563EB",
    titleColor: "0F172A",
    textColor: "334155",
    mutedColor: "64748B",
  },
  dark: {
    bg: "0F172A",
    accent: "38BDF8",
    titleColor: "F8FAFC",
    textColor: "CBD5E1",
    mutedColor: "94A3B8",
  },
  corporate: {
    bg: "F8FAFC",
    accent: "1F4E78",
    titleColor: "0F172A",
    textColor: "1E293B",
    mutedColor: "475569",
  },
  academic: {
    bg: "FFFDF7",
    accent: "7C2D12",
    titleColor: "1C1917",
    textColor: "292524",
    mutedColor: "57534E",
  },
};

export function parseMarkdownToSlides(title: string, markdown: string): SlideDefinition[] {
  const sections = markdown
    .replace(/\r\n/g, "\n")
    .split(/\n---+\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const slides: SlideDefinition[] = [];
  for (const sec of sections) {
    const lines = sec.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    let slideTitle = "";
    const bullets: string[] = [];
    const bodyLines: string[] = [];
    for (const line of lines) {
      const h = /^#{1,3}\s+(.+)$/.exec(line);
      if (h && !slideTitle) {
        slideTitle = h[1];
        continue;
      }
      const b = /^[-*•]\s+(.+)$/.exec(line);
      if (b) {
        bullets.push(b[1]);
      } else {
        bodyLines.push(line);
      }
    }
    slides.push({
      title: slideTitle || title || `Slide ${slides.length + 1}`,
      bullets: bullets.length > 0 ? bullets : undefined,
      body: bodyLines.length > 0 ? bodyLines.join("\n") : undefined,
      layout: slides.length === 0 && bullets.length === 0 ? "title" : "content",
    });
  }
  return slides.length > 0
    ? slides
    : [{ title: title || "Presentation", subtitle: markdown.slice(0, 200), layout: "title" }];
}

function buildSlideXml(
  slide: SlideDefinition,
  index: number,
  total: number,
  palette: (typeof DECK_THEMES)[DeckTheme]
): string {
  const isTitleSlide = slide.layout === "title" || (!slide.layout && index === 0 && !slide.bullets?.length);
  const columns = slide.layout === "two_column" ? ' numCol="2" spcCol="365760"' : "";
  const titleLines = `<a:p><a:r><a:rPr lang="en-US" sz="${isTitleSlide ? 4000 : 2800}" b="1"><a:solidFill><a:srgbClr val="${palette.titleColor}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(slide.title)}</a:t></a:r></a:p>`;

  const contentParas: string[] = [];
  if (slide.subtitle) {
    contentParas.push(
      `<a:p><a:r><a:rPr lang="en-US" sz="${isTitleSlide ? 2200 : 1800}"><a:solidFill><a:srgbClr val="${palette.mutedColor}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(slide.subtitle)}</a:t></a:r></a:p>`
    );
  }
  if (slide.body) {
    for (const line of slide.body.split("\n").filter(Boolean)) {
      contentParas.push(
        `<a:p><a:spcAft><a:spcPts val="800"/></a:spcAft><a:r><a:rPr lang="en-US" sz="1800"><a:solidFill><a:srgbClr val="${palette.textColor}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(line)}</a:t></a:r></a:p>`
      );
    }
  }
  for (const bullet of slide.bullets ?? []) {
    contentParas.push(
      `<a:p><a:spcAft><a:spcPts val="1000"/></a:spcAft><a:r><a:rPr lang="en-US" sz="1900"><a:solidFill><a:srgbClr val="${palette.textColor}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>•  ${escapeXml(bullet)}</a:t></a:r></a:p>`
    );
  }

  const bodyXml = contentParas.length > 0 ? contentParas.join("") : "<a:p/>";
  const titleY = isTitleSlide ? 2100000 : 520000;
  const titleCy = isTitleSlide ? 1300000 : 950000;
  const bodyY = isTitleSlide ? 3550000 : 1650000;
  const bodyCy = isTitleSlide ? 1800000 : 4550000;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${palette.bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Accent Bar"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="180000"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:solidFill><a:srgbClr val="${palette.accent}"/></a:solidFill>
          <a:ln><a:noFill/></a:ln>
        </p:spPr>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="Title"/><p:cNvSpPr txBox="1"/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="720000" y="${titleY}"/><a:ext cx="10752000" cy="${titleCy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
        <p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>${titleLines}</p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="4" name="Content"/><p:cNvSpPr txBox="1"/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="720000" y="${bodyY}"/><a:ext cx="10752000" cy="${bodyCy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
        <p:txBody><a:bodyPr wrap="square"${columns}/><a:lstStyle/>${bodyXml}</p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="5" name="SlideNumber"/><p:cNvSpPr txBox="1"/><p:nvPr><p:ph type="sldNum" idx="2"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="10600000" y="6320000"/><a:ext cx="1000000" cy="360000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1200"><a:solidFill><a:srgbClr val="${palette.mutedColor}"/></a:solidFill></a:rPr><a:t>${index + 1} / ${total}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`;
}

export async function buildPptxBufferFromSlides(
  slides: SlideDefinition[],
  theme: DeckTheme = "corporate"
): Promise<Buffer> {
  const safeSlides =
    slides.length > 0 ? slides.slice(0, 60) : [{ title: "Presentation", layout: "title" as const }];
  const palette = DECK_THEMES[theme] ?? DECK_THEMES.corporate;
  const zip = new JSZip();

  const slideOverrides = safeSlides
    .map(
      (_, i) =>
        `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
    )
    .join("");
  const notesOverrides = safeSlides
    .map((s, i) =>
      s.notes
        ? `<Override PartName="/ppt/notesSlides/notesSlide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`
        : ""
    )
    .join("");

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${slideOverrides}
  ${notesOverrides}
</Types>`
  );

  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
  );

  const sldIdLst = safeSlides
    .map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`)
    .join("");
  zip.file(
    "ppt/presentation.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${sldIdLst}</p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
  );

  const presRels = [
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`,
    ...safeSlides.map(
      (_, i) =>
        `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`
    ),
  ].join("");
  zip.file(
    "ppt/_rels/presentation.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels}</Relationships>`
  );

  zip.file(
    "ppt/slideMasters/slideMaster1.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`
  );

  zip.file(
    "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`
  );

  zip.file(
    "ppt/slideLayouts/slideLayout1.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:sldLayout>`
  );

  zip.file(
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`
  );

  zip.file(
    "ppt/theme/theme1.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="PageWise">
  <a:themeElements>
    <a:clrScheme name="PageWise">
      <a:dk1><a:srgbClr val="0F172A"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1E293B"/></a:dk2><a:lt2><a:srgbClr val="F8FAFC"/></a:lt2>
      <a:accent1><a:srgbClr val="${palette.accent}"/></a:accent1><a:accent2><a:srgbClr val="10B981"/></a:accent2>
      <a:accent3><a:srgbClr val="F59E0B"/></a:accent3><a:accent4><a:srgbClr val="8B5CF6"/></a:accent4>
      <a:accent5><a:srgbClr val="EC4899"/></a:accent5><a:accent6><a:srgbClr val="06B6D4"/></a:accent6>
      <a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="PageWise"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme>
    <a:fmtScheme name="PageWise"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>
  </a:themeElements>
</a:theme>`
  );

  safeSlides.forEach((slide, i) => {
    const idx = i + 1;
    zip.file(`ppt/slides/slide${idx}.xml`, buildSlideXml(slide, i, safeSlides.length, palette));
    const rels = [
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`,
    ];
    if (slide.notes?.trim()) {
      rels.push(
        `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${idx}.xml"/>`
      );
      zip.file(
        `ppt/notesSlides/notesSlide${idx}.xml`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
    <p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${escapeXml(slide.notes.trim())}</a:t></a:r></a:p></p:txBody></p:sp>
  </p:spTree></p:cSld>
</p:notes>`
      );
    }
    zip.file(
      `ppt/slides/_rels/slide${idx}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join("")}</Relationships>`
    );
  });

  return zip.generateAsync({ type: "nodebuffer" });
}
