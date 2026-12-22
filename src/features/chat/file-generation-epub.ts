import JSZip from "jszip";
import { escapeXml } from "./file-generation-office";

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
