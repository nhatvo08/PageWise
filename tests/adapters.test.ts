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

  it("indexes only referenced, packaged PPTX charts and preserves sparse category indexes", async () => {
    const zip = new JSZip();
    zip.file("ppt/slides/slide1.xml", `<p:sld><p:cSld><p:spTree>
      <p:grpSp><p:graphicFrame><a:graphic><a:graphicData>
        <c:chart r:id="r1"/>
      </a:graphicData></a:graphic></p:graphicFrame></p:grpSp>
      <p:graphicFrame><a:graphic><a:graphicData><c:chart r:id="r3"/></a:graphicData></a:graphic></p:graphicFrame>
    </p:spTree></p:cSld></p:sld>`);
    zip.file("ppt/slides/_rels/slide1.xml.rels", `<Relationships>
      <Relationship Id="r1" Type="office/chart" Target="../charts/chart2.xml"/>
      <Relationship Id="r2" Type="office/chart" Target="../charts/chart1.xml"/>
      <Relationship Id="r3" Type="office/chart" TargetMode="External" Target="../charts/chart1.xml"/>
      <Relationship Id="r4" Type="office/image" Target="../media/photo.png"/>
    </Relationships>`);
    const chart = `<c:chartSpace><c:chart>
      <c:title><c:tx><c:rich><a:p><a:r><a:t>Doanh thu</a:t></a:r></a:p></c:rich></c:tx></c:title>
      <c:plotArea><c:barChart><c:ser>
        <c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>Miền Nam</c:v></c:pt></c:strCache></c:strRef></c:tx>
        <c:cat><c:strLit><c:pt idx="0"><c:v>Q1</c:v></c:pt><c:pt idx="1"><c:v>Q2</c:v></c:pt></c:strLit></c:cat>
        <c:val><c:numRef><c:numCache><c:pt idx="1"><c:v>0</c:v></c:pt></c:numCache></c:numRef></c:val>
      </c:ser></c:barChart></c:plotArea>
    </c:chart></c:chartSpace>`;
    zip.file("ppt/charts/chart2.xml", chart);
    zip.file("ppt/charts/chart1.xml", chart.replace("Doanh thu", "Unused"));
    zip.file("ppt/media/photo.png", Buffer.from([1, 2]));
    const parsed = await parseDocumentBuffer(await zip.generateAsync({ type: "nodebuffer" }), "sales.pptx");
    expect(parsed.sections[0].plainText).toContain("Doanh thu");
    expect(parsed.sections[0].plainText).not.toMatch(/Q1|Unused/);
    expect(parsed.chunks[0].content).toContain("Miền Nam — Q2 = 0");
    expect(parsed.extractedMedia?.[0].relativePath).toBe("slide1_img1.png");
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

  it("extracts nested headings and bold structural headings from HTML", async () => {
    const html = `<!doctype html>
<html>
<head><title>Luật Mẫu</title></head>
<body>
  <main>
    <article>
      <section>
        <div>
          <h1>Chương I: Quy định chung</h1>
          <p>Văn bản quy định nguyên tắc áp dụng trên phạm vi toàn quốc và mọi đối tượng liên quan.</p>
          <p><strong>Điều 1. Phạm vi điều chỉnh</strong></p>
          <p>Nội dung chi tiết điều một mô tả các đối tượng và quy trình quản lý nhà nước.</p>
        </div>
      </section>
      <section>
        <div>
          <h2>Chương II: Tổ chức thực hiện</h2>
          <p>Các cơ quan có trách nhiệm phối hợp triển khai và giám sát thực hiện.</p>
        </div>
      </section>
    </article>
  </main>
</body>
</html>`;

    const parsed = await parseDocumentBuffer(
      Buffer.from(html, "utf8"),
      "luat.html",
      "html"
    );

    expect(parsed.toc.map((t) => t.title)).toContain("Chương I: Quy định chung");
    expect(parsed.toc.map((t) => t.title)).toContain("Điều 1. Phạm vi điều chỉnh");
    expect(parsed.toc.map((t) => t.title)).toContain("Chương II: Tổ chức thực hiện");
  });

  it("reads PPTX true slide order from presentation.xml, native sections, and title placeholders", async () => {
    const zip = new JSZip();
    zip.file(
      "ppt/presentation.xml",
      `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"
                       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
                       xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main">
        <p:sldIdLst>
          <p:sldId id="256" r:id="rId2"/>
          <p:sldId id="257" r:id="rId1"/>
        </p:sldIdLst>
        <p:extLst>
          <p:ext uri="{521415D9-36F7-43E2-AB2F-B90AF26B5E84}">
            <p14:sectionLst>
              <p14:section name="Part 1: Foundations" id="{1}">
                <p14:sldIdLst><p14:sldId id="256"/></p14:sldIdLst>
              </p14:section>
              <p14:section name="Part 2: Deep Dive" id="{2}">
                <p14:sldIdLst><p14:sldId id="257"/></p14:sldIdLst>
              </p14:section>
            </p14:sectionLst>
          </p:ext>
        </p:extLst>
      </p:presentation>`
    );
    zip.file(
      "ppt/_rels/presentation.xml.rels",
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
        <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>
      </Relationships>`
    );
    // slide2 is intentionally FIRST in presentation order and has a footer placed BEFORE its title placeholder!
    zip.file(
      "ppt/slides/slide2.xml",
      `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <p:cSld><p:spTree>
          <p:sp><p:nvSpPr><p:nvPr><p:ph type="ftr"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Confidential Footer</a:t></a:r></a:p></p:txBody></p:sp>
          <p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Opening Slide Title</a:t></a:r></a:p></p:txBody></p:sp>
          <p:sp><p:txBody><a:p><a:r><a:t>Key point one</a:t></a:r></a:p></p:txBody></p:sp>
        </p:spTree></p:cSld>
      </p:sld>`
    );
    zip.file(
      "ppt/slides/slide1.xml",
      `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <p:cSld><p:spTree>
          <p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Second Slide Topic</a:t></a:r></a:p></p:txBody></p:sp>
        </p:spTree></p:cSld>
      </p:sld>`
    );

    const buf = await zip.generateAsync({ type: "nodebuffer" });
    const parsed = await parseDocumentBuffer(buf, "deck.pptx");

    expect(parsed.title).toBe("Opening Slide Title");
    expect(parsed.totalUnits).toBe(2);
    expect(parsed.toc.map((t) => ({ title: t.title, level: t.level, unit: t.unitIndex }))).toEqual([
      { title: "Part 1: Foundations", level: 1, unit: 1 },
      { title: "1. Opening Slide Title", level: 2, unit: 1 },
      { title: "Part 2: Deep Dive", level: 1, unit: 2 },
      { title: "2. Second Slide Topic", level: 2, unit: 2 },
    ]);
  });

  it("parses EPUB 3 nested nav.xhtml hierarchy and preserves multi-level TOC", async () => {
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
      <package xmlns="http://www.idpf.org/2007/opf" version="3.0">
        <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
          <dc:title>Systems Design</dc:title>
        </metadata>
        <manifest>
          <item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>
          <item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
          <item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
        </manifest>
        <spine>
          <itemref idref="nav"/>
          <itemref idref="c1"/>
          <itemref idref="c2"/>
        </spine>
      </package>`
    );
    zip.file(
      "OEBPS/nav.xhtml",
      `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
        <body>
          <nav epub:type="toc">
            <ol>
              <li>
                <a href="ch1.xhtml">Part 1: Storage</a>
                <ol>
                  <li><a href="ch1.xhtml#s1">1.1 B-Trees</a></li>
                  <li><a href="ch1.xhtml#s2">1.2 LSM-Trees</a></li>
                </ol>
              </li>
              <li><a href="ch2.xhtml">Part 2: Consensus</a></li>
            </ol>
          </nav>
        </body>
      </html>`
    );
    zip.file(
      "OEBPS/ch1.xhtml",
      `<html><body><h1>Part 1: Storage</h1><h2 id="s1">1.1 B-Trees</h2><p>B-Trees store fixed-size pages on disk.</p><h2 id="s2">1.2 LSM-Trees</h2><p>LSM-Trees optimize sequential writes.</p></body></html>`
    );
    zip.file(
      "OEBPS/ch2.xhtml",
      `<html><body><h1>Part 2: Consensus</h1><p>Distributed nodes agree on replicated state.</p></body></html>`
    );

    const buf = await zip.generateAsync({ type: "nodebuffer" });
    const parsed = await parseDocumentBuffer(buf, "systems.epub");

    expect(parsed.totalUnits).toBe(2);
    expect(parsed.toc.map((t) => ({ title: t.title, level: t.level, unit: t.unitIndex }))).toEqual([
      { title: "Part 1: Storage", level: 1, unit: 1 },
      { title: "1.1 B-Trees", level: 2, unit: 1 },
      { title: "1.2 LSM-Trees", level: 2, unit: 1 },
      { title: "Part 2: Consensus", level: 1, unit: 2 },
    ]);
    expect(parsed.toc[0].source).toBe("native");
  });

  it("parses DOCX custom OpenXML outlineLvl styles and applies smart balanced splitting", async () => {
    const zip = new JSZip();
    zip.file(
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8"?>
      <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
        <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
      </Types>`
    );
    zip.file(
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
      </Relationships>`
    );
    zip.file(
      "word/_rels/document.xml.rels",
      `<?xml version="1.0" encoding="UTF-8"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
      </Relationships>`
    );
    zip.file(
      "word/styles.xml",
      `<?xml version="1.0" encoding="UTF-8"?>
      <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:style w:type="paragraph" w:styleId="CustomChap">
          <w:name w:val="CustomChap"/>
          <w:pPr><w:outlineLvl w:val="0"/></w:pPr>
          <w:rPr><w:b/><w:sz w:val="32"/></w:rPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="CustomSub">
          <w:name w:val="CustomSub"/>
          <w:pPr><w:outlineLvl w:val="1"/></w:pPr>
          <w:rPr><w:b/><w:sz w:val="26"/></w:rPr>
        </w:style>
      </w:styles>`
    );
    zip.file(
      "word/document.xml",
      `<?xml version="1.0" encoding="UTF-8"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:pPr><w:pStyle w:val="CustomChap"/></w:pPr><w:r><w:t>Chương 1: Kiến trúc hệ thống</w:t></w:r></w:p>
          <w:p><w:r><w:t>Tổng quan thiết kế hệ thống phân tán hiện đại.</w:t></w:r></w:p>
          <w:p><w:pPr><w:pStyle w:val="CustomSub"/></w:pPr><w:r><w:t>1.1 Lưu trữ dữ liệu</w:t></w:r></w:p>
          <w:p><w:r><w:t>Sử dụng SQLite kết hợp FTS5 để tìm kiếm toàn văn.</w:t></w:r></w:p>
        </w:body>
      </w:document>`
    );

    const buf = await zip.generateAsync({ type: "nodebuffer" });
    const parsed = await parseDocumentBuffer(buf, "spec.docx");

    expect(parsed.totalUnits).toBe(2);
    expect(parsed.toc.map((t) => ({ title: t.title, level: t.level }))).toEqual([
      { title: "Chương 1: Kiến trúc hệ thống", level: 1 },
      { title: "1.1 Lưu trữ dữ liệu", level: 2 },
    ]);
  });

  it("ignores tilde code fences in Markdown and parses VN legal TXT hierarchy", async () => {
    const md = `# Guide

~~~python
# Not a heading inside tilde code fence
print("hello")
~~~

## Section A
Details here.

### Sub A.1
Short note inside Section A.`;

    const parsedMd = await parseDocumentBuffer(Buffer.from(md, "utf8"), "guide.md");
    expect(parsedMd.toc.some((t) => t.title.includes("Not a heading"))).toBe(false);
    // Smart balanced splitting: # Guide (unit 1), ## Section A + ### Sub A.1 (unit 2 with anchor)
    const subA = parsedMd.toc.find((t) => t.title === "Sub A.1");
    expect(subA).toBeDefined();
    expect(subA?.level).toBe(3);
    expect(subA?.anchor).toBe("Sub A.1");

    const legalTxt = `Chương I: QUY ĐỊNH CHUNG

Mục 1: Nguyên tắc áp dụng

Điều 1. Phạm vi điều chỉnh
Nghị định này quy định chi tiết thi hành một số điều của Luật.

Điều 2. Đối tượng áp dụng
Áp dụng đối với cơ quan, tổ chức và cá nhân có liên quan.`;

    const parsedLegal = await parseDocumentBuffer(
      Buffer.from(legalTxt, "utf8"),
      "nghi_dinh.txt"
    );
    expect(parsedLegal.toc.map((t) => ({ title: t.title, level: t.level }))).toEqual([
      { title: "Chương I: QUY ĐỊNH CHUNG", level: 1 },
      { title: "Mục 1: Nguyên tắc áp dụng", level: 2 },
      { title: "Điều 1. Phạm vi điều chỉnh", level: 3 },
      { title: "Điều 2. Đối tượng áp dụng", level: 3 },
    ]);
  });
});
