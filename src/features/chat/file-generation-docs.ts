import JSZip from "jszip";
import { escapeXml } from "./file-generation-office";

// ---------------------------------------------------------------------------
// 1. PDF 1.4 Generator (Zero-dependency, multi-page A4, headings/lists/code)
// ---------------------------------------------------------------------------

function toPdfWinAnsi(text: string): string {
  // Normalize Vietnamese/Unicode characters outside WinAnsi safely so no mojibake occurs
  const replaced = text
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/–|—/g, "-")
    .replace(/•/g, "-")
    .replace(/…/g, "...");

  let out = "";
  for (const ch of replaced) {
    const code = ch.charCodeAt(0);
    if (code >= 32 && code <= 126) {
      out += ch;
    } else if (code >= 160 && code <= 255) {
      out += ch;
    } else {
      const stripped = ch.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
      for (const s of stripped) {
        const sc = s.charCodeAt(0);
        if (sc >= 32 && sc <= 126) out += s;
      }
    }
  }
  return out
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += ` ${w}`;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function buildPdfBufferFromMarkdown(
  title: string,
  markdown: string,
  author?: string
): Buffer {
  const PAGE_W = 595.28; // A4 pt
  const PAGE_H = 841.89;
  const MARGIN_X = 54;
  const MARGIN_TOP = 60;
  const MARGIN_BOTTOM = 54;

  const pages: string[][] = [[]];
  let curY = PAGE_H - MARGIN_TOP;

  const ensureSpace = (needed: number) => {
    if (curY - needed < MARGIN_BOTTOM) {
      pages.push([]);
      curY = PAGE_H - MARGIN_TOP;
    }
  };

  const pushTextLine = (
    text: string,
    font: "F1" | "F2" | "F3",
    size: number,
    indent = 0,
    leading?: number
  ) => {
    const lh = leading ?? Math.round(size * 1.45);
    ensureSpace(lh);
    const escaped = toPdfWinAnsi(text);
    pages[pages.length - 1].push(
      `BT /${font} ${size} Tf ${(MARGIN_X + indent).toFixed(2)} ${curY.toFixed(2)} Td (${escaped}) Tj ET`
    );
    curY -= lh;
  };

  if (title.trim() && !markdown.trimStart().startsWith("# ")) {
    for (const line of wrapText(title.trim(), 46)) {
      pushTextLine(line, "F2", 20, 0, 28);
    }
    if (author?.trim()) {
      pushTextLine(author.trim(), "F1", 10, 0, 16);
    }
    curY -= 8;
  }

  const rawLines = markdown.replace(/\r\n/g, "\n").split("\n");
  let inCode = false;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith("```")) {
      inCode = !inCode;
      curY -= 4;
      continue;
    }
    if (inCode) {
      for (const cl of wrapText(rawLine || " ", 76)) {
        pushTextLine(cl, "F3", 9, 12, 13);
      }
      continue;
    }
    if (!trimmed) {
      curY -= 8;
      continue;
    }
    if (/^([-*_]){3,}$/.test(trimmed)) {
      ensureSpace(14);
      pages[pages.length - 1].push(
        `0.8 0.82 0.86 RG 0.7 w ${MARGIN_X} ${curY.toFixed(2)} m ${(PAGE_W - MARGIN_X).toFixed(2)} ${curY.toFixed(2)} l S 0 0 0 RG`
      );
      curY -= 14;
      continue;
    }
    const hMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (hMatch) {
      curY -= 6;
      const lvl = hMatch[1].length;
      const sz = lvl === 1 ? 18 : lvl === 2 ? 14 : 12;
      const maxC = lvl === 1 ? 50 : lvl === 2 ? 64 : 74;
      for (const l of wrapText(hMatch[2], maxC)) {
        pushTextLine(l, "F2", sz, 0, Math.round(sz * 1.45));
      }
      curY -= 2;
      continue;
    }
    const cleanInline = trimmed
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1");
    const bulletMatch = /^[-*•]\s+(.+)$/.exec(cleanInline);
    if (bulletMatch) {
      const wrapped = wrapText(bulletMatch[1], 74);
      wrapped.forEach((l, idx) => {
        pushTextLine(idx === 0 ? `- ${l}` : `  ${l}`, "F1", 11, 14, 16);
      });
      continue;
    }
    for (const l of wrapText(cleanInline, 80)) {
      pushTextLine(l, "F1", 11, 0, 16);
    }
  }

  // Add page numbers
  const totalPages = pages.length;
  pages.forEach((ops, idx) => {
    ops.push(
      `BT /F1 9 Tf ${(PAGE_W / 2 - 22).toFixed(2)} 28 Td (Page ${idx + 1} / ${totalPages}) Tj ET`
    );
  });

  // Assemble PDF objects:
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold, 5: Courier
  // Then for each page: content stream obj, page obj
  const objects: string[] = [];
  const pageObjNums: number[] = [];

  objects.push(`<< /Type /Catalog /Pages 2 0 R >>`); // 1
  objects.push(""); // 2 placeholder
  objects.push(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`); // 3
  objects.push(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`); // 4
  objects.push(`<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>`); // 5

  for (const ops of pages) {
    const streamData = ops.join("\n");
    const contentNum = objects.length + 1;
    objects.push(
      `<< /Length ${Buffer.byteLength(streamData, "latin1")} >>\nstream\n${streamData}\nendstream`
    );
    const pageNum = objects.length + 1;
    pageObjNums.push(pageNum);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentNum} 0 R >>`
    );
  }

  objects[1] = `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageObjNums.length} >>`;

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "latin1")];
  let offset = chunks[0].length;
  const offsets: number[] = [0];

  objects.forEach((body, idx) => {
    offsets.push(offset);
    const part = Buffer.from(`${idx + 1} 0 obj\n${body}\nendobj\n`, "latin1");
    chunks.push(part);
    offset += part.length;
  });

  const xrefStart = offset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, "latin1"));

  return Buffer.concat(chunks);
}

// ---------------------------------------------------------------------------
// 2. EPUB 3.0 E-book Generator (Full UTF-8 / Vietnamese support)
// ---------------------------------------------------------------------------

export interface EpubChapterInput {
  title: string;
  content: string;
}

function markdownToSimpleXhtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inList = false;
  let inCode = false;
  let codeBuf: string[] = [];

  const closeList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };

  const inline = (s: string) =>
    escapeXml(s)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (trimmed.startsWith("```")) {
      closeList();
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        out.push(`<pre><code>${escapeXml(codeBuf.join("\n"))}</code></pre>`);
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(raw);
      continue;
    }
    if (!trimmed) {
      closeList();
      continue;
    }
    const h = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (h) {
      closeList();
      const lvl = Math.min(4, h[1].length);
      out.push(`<h${lvl}>${inline(h[2])}</h${lvl}>`);
      continue;
    }
    const b = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (b) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inline(b[1])}</li>`);
      continue;
    }
    closeList();
    if (trimmed.startsWith("> ")) {
      out.push(`<blockquote><p>${inline(trimmed.slice(2))}</p></blockquote>`);
    } else {
      out.push(`<p>${inline(trimmed)}</p>`);
    }
  }
  closeList();
  return out.join("\n");
}

export async function buildEpubBufferFromChapters(opts: {
  title: string;
  author?: string;
  language?: string;
  chapters: EpubChapterInput[];
}): Promise<Buffer> {
  const safeChapters =
    opts.chapters.length > 0
      ? opts.chapters.slice(0, 60)
      : [{ title: opts.title || "Chapter 1", content: "" }];
  const title = opts.title.trim() || "Untitled Book";
  const author = opts.author?.trim() || "PageWise AI";
  const lang = opts.language || "vi";
  const bookId = `urn:uuid:pagewise-${Date.now()}`;

  const zip = new JSZip();
  // EPUB spec requires uncompressed mimetype as first entry
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });

  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  zip.file(
    "OEBPS/styles.css",
    `body { font-family: Georgia, "Times New Roman", serif; line-height: 1.65; margin: 1.2em; color: #1e293b; }
h1, h2, h3 { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; }
pre { background: #f1f5f9; padding: 0.75em; border-radius: 6px; overflow-x: auto; }
code { font-family: monospace; font-size: 0.9em; }
blockquote { border-left: 3px solid #2563eb; padding-left: 0.9em; color: #475569; margin-left: 0; }`
  );

  const manifestItems = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
    `<item id="css" href="styles.css" media-type="text/css"/>`,
    ...safeChapters.map(
      (_, i) =>
        `<item id="ch${i + 1}" href="chapter${i + 1}.xhtml" media-type="application/xhtml+xml"/>`
    ),
  ].join("\n    ");

  const spineItems = safeChapters
    .map((_, i) => `<itemref idref="ch${i + 1}"/>`)
    .join("\n    ");

  zip.file(
    "OEBPS/content.opf",
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="BookId">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="BookId">${escapeXml(bookId)}</dc:identifier>
    <dc:title>${escapeXml(title)}</dc:title>
    <dc:creator>${escapeXml(author)}</dc:creator>
    <dc:language>${escapeXml(lang)}</dc:language>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d{3}Z$/, "Z")}</meta>
  </metadata>
  <manifest>
    ${manifestItems}
  </manifest>
  <spine toc="ncx">
    ${spineItems}
  </spine>
</package>`
  );

  const navLis = safeChapters
    .map((ch, i) => `<li><a href="chapter${i + 1}.xhtml">${escapeXml(ch.title)}</a></li>`)
    .join("\n        ");

  zip.file(
    "OEBPS/nav.xhtml",
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${escapeXml(lang)}">
<head><meta charset="utf-8"/><title>${escapeXml(title)}</title><link rel="stylesheet" href="styles.css"/></head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>${escapeXml(title)}</h1>
    <ol>
        ${navLis}
    </ol>
  </nav>
</body>
</html>`
  );

  const ncxPoints = safeChapters
    .map(
      (ch, i) =>
        `<navPoint id="np${i + 1}" playOrder="${i + 1}"><navLabel><text>${escapeXml(ch.title)}</text></navLabel><content src="chapter${i + 1}.xhtml"/></navPoint>`
    )
    .join("\n    ");

  zip.file(
    "OEBPS/toc.ncx",
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head><meta name="dtb:uid" content="${escapeXml(bookId)}"/></head>
  <docTitle><text>${escapeXml(title)}</text></docTitle>
  <navMap>
    ${ncxPoints}
  </navMap>
</ncx>`
  );

  safeChapters.forEach((ch, i) => {
    const bodyHtml = markdownToSimpleXhtml(ch.content);
    zip.file(
      `OEBPS/chapter${i + 1}.xhtml`,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="${escapeXml(lang)}">
<head><meta charset="utf-8"/><title>${escapeXml(ch.title)}</title><link rel="stylesheet" href="styles.css"/></head>
<body>
  <h1>${escapeXml(ch.title)}</h1>
  ${bodyHtml}
</body>
</html>`
    );
  });

  return zip.generateAsync({ type: "nodebuffer" });
}

// ---------------------------------------------------------------------------
// 3. RTF Generator (Full Unicode / Vietnamese via \uN? escapes)
// ---------------------------------------------------------------------------

function escapeRtfUnicode(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (ch === "\\" || ch === "{" || ch === "}") {
      out += `\\${ch}`;
    } else if (code < 128) {
      out += ch;
    } else {
      const signed = code > 32767 ? code - 65536 : code;
      out += `\\u${signed}?`;
    }
  }
  return out;
}

export function buildRtfBufferFromMarkdown(title: string, markdown: string): Buffer {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const parts: string[] = [
    "{\\rtf1\\ansi\\ansicpg65001\\deff0{\\fonttbl{\\f0 Calibri;}{\\f1 Consolas;}}",
    "{\\colortbl;\\red15\\green23\\blue42;\\red31\\green78\\blue120;}",
    "\\viewkind4\\uc1\\pard\\f0\\fs22\\cf1 ",
  ];

  if (title.trim() && !markdown.trimStart().startsWith("# ")) {
    parts.push(`{\\b\\fs36\\cf2 ${escapeRtfUnicode(title.trim())}}\\par\\par `);
  }

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      parts.push("\\par ");
      continue;
    }
    const h = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (h) {
      const fs = h[1].length === 1 ? 32 : h[1].length === 2 ? 28 : 24;
      parts.push(`{\\b\\fs${fs}\\cf2 ${escapeRtfUnicode(h[2])}}\\par `);
      continue;
    }
    const b = /^[-*•]\s+(.+)$/.exec(trimmed);
    const body = b ? `\\u8226?  ${b[1]}` : trimmed;
    const formatted = body
      .split(/(\*\*[^*]+\*\*)/g)
      .filter(Boolean)
      .map((seg) =>
        seg.startsWith("**") && seg.endsWith("**") && seg.length > 4
          ? `{\\b ${escapeRtfUnicode(seg.slice(2, -2))}}`
          : escapeRtfUnicode(seg)
      )
      .join("");
    parts.push(`${formatted}\\par `);
  }

  parts.push("}");
  return Buffer.from(parts.join(""), "utf8");
}

// ---------------------------------------------------------------------------
// 4. iCalendar (.ics) Schedule Generator
// ---------------------------------------------------------------------------

export interface CalendarEventInput {
  summary: string;
  start: string; // ISO date/datetime e.g. 2026-12-22T09:00:00Z or 2026-12-22
  end?: string;
  description?: string;
  location?: string;
}

function formatIcsDate(raw: string): { value: string; isDateOnly: boolean } {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { value: trimmed.replace(/-/g, ""), isDateOnly: true };
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return {
      value: now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z"),
      isDateOnly: false,
    };
  }
  return {
    value: d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z"),
    isDateOnly: false,
  };
}

function escapeIcsText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

export function buildIcsCalendarBuffer(
  calendarName: string,
  events: CalendarEventInput[]
): Buffer {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PageWise AI//Document Generator//EN",
    `X-WR-CALNAME:${escapeIcsText(calendarName || "PageWise Schedule")}`,
    "CALSCALE:GREGORIAN",
  ];

  events.slice(0, 200).forEach((ev, idx) => {
    const start = formatIcsDate(ev.start);
    const end = ev.end ? formatIcsDate(ev.end) : null;
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:pw-${Date.now()}-${idx}@pagewise.local`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(
      start.isDateOnly ? `DTSTART;VALUE=DATE:${start.value}` : `DTSTART:${start.value}`
    );
    if (end) {
      lines.push(
        end.isDateOnly ? `DTEND;VALUE=DATE:${end.value}` : `DTEND:${end.value}`
      );
    }
    lines.push(`SUMMARY:${escapeIcsText(ev.summary)}`);
    if (ev.description) lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    if (ev.location) lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
    lines.push("END:VEVENT");
  });

  lines.push("END:VCALENDAR", "");
  return Buffer.from(lines.join("\r\n"), "utf8");
}

// ---------------------------------------------------------------------------
// 5. LaTeX (.tex) Document Builder
// ---------------------------------------------------------------------------

export function buildLatexDocument(
  title: string,
  content: string,
  author?: string
): string {
  if (/\\documentclass\b/.test(content)) {
    return content;
  }
  const safeTitle = (title || "Document").replace(/([#$%&_{}])/g, "\\$1");
  const safeAuthor = (author || "PageWise AI").replace(/([#$%&_{}])/g, "\\$1");
  return `\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T5,T1]{fontenc}
\\usepackage{amsmath,amssymb,amsthm}
\\usepackage{geometry}
\\usepackage{booktabs}
\\usepackage{hyperref}
\\geometry{margin=2.5cm}

\\title{${safeTitle}}
\\author{${safeAuthor}}
\\date{\\today}

\\begin{document}
\\maketitle

${content.trim()}

\\end{document}
`;
}
