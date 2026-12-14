import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { parseDocumentBuffer } from "@/lib/adapters";

describe("multi-format document adapters", () => {
  it("parses Markdown with YAML frontmatter, headings, TOC, Mermaid, and math", async () => {
    const md = `---
title: Deep Learning Notes
author: Ada Lovelace
---

# Deep Learning Notes

## Chapter 1: Backpropagation
Gradient descent updates weights using $\\theta = \\theta - \\eta \\nabla L$.

\`\`\`mermaid
flowchart LR
  Input --> Hidden --> Output
\`\`\`

## Chapter 2: Transformers
Self-attention computes scaled dot-product attention across tokens.`;

    const parsed = await parseDocumentBuffer(
      Buffer.from(md, "utf8"),
      "deep_learning.md"
    );

    expect(parsed.fileType).toBe("md");
    expect(parsed.title).toBe("Deep Learning Notes");
    expect(parsed.author).toBe("Ada Lovelace");
    expect(parsed.toc.length).toBeGreaterThanOrEqual(3);
    expect(parsed.sections.length).toBeGreaterThanOrEqual(2);
    expect(parsed.chunks.length).toBeGreaterThanOrEqual(2);
  });

  it("parses HTML articles using Readability", async () => {
    const html = `<!doctype html>
<html>
<head><title>Understanding Spaced Repetition</title></head>
<body>
  <nav>Menu Home About</nav>
  <article>
    <h1>Understanding Spaced Repetition</h1>
    <p>Spaced repetition is an evidence-based learning technique that schedules reviews right before you forget.</p>
    <h2>Why FSRS Works</h2>
    <p>FSRS models memory stability and difficulty over time, optimizing retention while minimizing review count.</p>
  </article>
</body>
</html>`;

    const parsed = await parseDocumentBuffer(
      Buffer.from(html, "utf8"),
      "article.html",
      "html",
      "https://example.com/fsrs"
    );

    expect(parsed.fileType).toBe("html");
    expect(parsed.title).toContain("Understanding Spaced Repetition");
    expect(parsed.chunks.some((c) => c.content.includes("FSRS"))).toBe(true);
  });

  it("parses PPTX slides and speaker notes", async () => {
    const zip = new JSZip();
    zip.file(
      "ppt/slides/slide1.xml",
      `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <p:cSld><p:spTree>
          <p:sp><p:txBody><a:p><a:r><a:t>Architecture Overview</a:t></a:r></a:p></p:txBody></p:sp>
          <p:sp><p:txBody><a:p><a:r><a:t>Modular document adapters</a:t></a:r></a:p></p:txBody></p:sp>
        </p:spTree></p:cSld>
      </p:sld>`
    );
    zip.file(
      "ppt/notesSlides/notesSlide1.xml",
      `<p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <p:cSld><p:spTree>
          <p:sp><p:txBody><a:p><a:r><a:t>Remember to explain SQLite FTS5 indexing</a:t></a:r></a:p></p:txBody></p:sp>
        </p:spTree></p:cSld>
      </p:notes>`
    );

    const buf = await zip.generateAsync({ type: "nodebuffer" });
    const parsed = await parseDocumentBuffer(buf, "lecture.pptx");

    expect(parsed.fileType).toBe("pptx");
    expect(parsed.title).toBe("Architecture Overview");
    expect(parsed.totalUnits).toBe(1);
    expect(parsed.sections[0].notes).toContain("SQLite FTS5");
    expect(parsed.chunks[0].unitLabel).toBe("Slide 1");
  });

  it("parses EPUB archive chapters and metadata", async () => {
    const zip = new JSZip();
    zip.file(
      "META-INF/container.xml",
      `<?xml version="1.0"?>
      <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
        <rootfiles>
          <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
        </rootfiles>
      </container>`
    );
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0"?>
      <package xmlns="http://www.idpf.org/2007/opf">
        <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
          <dc:title>Atomic Learning</dc:title>
          <dc:creator>Jane Researcher</dc:creator>
        </metadata>
        <manifest>
          <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
        </manifest>
        <spine>
          <itemref idref="ch1"/>
        </spine>
      </package>`
    );
    zip.file(
      "OEBPS/ch1.xhtml",
      `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Chapter 1: Focus</h1><p>Active recall strengthens neural pathways significantly better than passive rereading.</p></body></html>`
    );

    const buf = await zip.generateAsync({ type: "nodebuffer" });
    const parsed = await parseDocumentBuffer(buf, "atomic.epub");

    expect(parsed.fileType).toBe("epub");
    expect(parsed.title).toBe("Atomic Learning");
    expect(parsed.author).toBe("Jane Researcher");
    expect(parsed.sections.length).toBe(1);
    expect(parsed.chunks[0].content).toContain("Active recall");
  });

  it("recognizes h4/Setext headings in Markdown and Vietnamese chapter headings in TXT", async () => {
    const md = `Giới thiệu chung
================

Nội dung mở đầu.

#### Chi tiết triển khai
Đoạn mô tả chi tiết.`;

    const parsedMd = await parseDocumentBuffer(
      Buffer.from(md, "utf8"),
      "setext.md"
    );
    expect(parsedMd.sections.length).toBe(2);
    expect(parsedMd.sections[0].heading).toBe("Giới thiệu chung");
    expect(parsedMd.sections[1].heading).toBe("Chi tiết triển khai");

    const txt = `Chương 1: Khởi đầu
Nội dung chương một.

Chương 2: Thực hành
Nội dung chương hai.`;

    const parsedTxt = await parseDocumentBuffer(
      Buffer.from(txt, "utf8"),
      "handbook.txt"
    );
    expect(parsedTxt.sections.length).toBe(2);
    expect(parsedTxt.sections[0].heading).toBe("Chương 1: Khởi đầu");
    expect(parsedTxt.sections[1].heading).toBe("Chương 2: Thực hành");
  });
});
