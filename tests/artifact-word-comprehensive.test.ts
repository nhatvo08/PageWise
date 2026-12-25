import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  computeWordPagination,
  pageAtPosition,
  pageSetup,
  pageSize,
  resolvedMargins,
  wordArticle,
  wordHtml,
  wordPageMetrics,
} from "@/features/artifacts";
import { buildExportedArtifactBinary, inspectFileBufferToArtifact } from "@/features/artifacts/server";

async function roundTripWord(content: string) {
  const { buffer, fileName } = await buildExportedArtifactBinary({
    format: "docx",
    title: "Comprehensive",
    content,
  });
  const { code } = await inspectFileBufferToArtifact({
    buffer,
    fileName,
    id: "word-comp",
    fileUrl: "",
    origin: "attachment",
  });
  return { code, zip: await JSZip.loadAsync(buffer) };
}

describe("Word comprehensive display & Markdown conversion", () => {
  it("converts rich Markdown (math, callouts, TOC, footnotes, tasks, images) to Word nodes", () => {
    const md = [
      "[TOC]",
      "",
      "# Báo cáo tài chính",
      "",
      "Giá là $100 và công thức là $E = mc^2$ với chú thích[^1].",
      "",
      "$$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$",
      "",
      "> [!TIP]",
      "> Mẹo tối ưu hiệu năng.",
      "",
      "- [x] Hoàn thành thiết kế",
      "- [ ] Kiểm thử tự động",
      "",
      "![Biểu đồ](https://example.com/chart.png)",
      "",
      "[^1]: Nguồn dữ liệu năm 2026.",
    ].join("\n");

    const html = wordHtml(md);
    expect(html).toContain('data-word-toc="true"');
    expect(html).toContain("$100");
    expect(html).toContain('data-word-math="inline"');
    expect(html).toContain('data-latex="E = mc^2"');
    expect(html).toContain('data-word-math="block"');
    expect(html).toContain('data-word-callout="tip"');
    expect(html).toContain('data-type="taskList"');
    expect(html).toContain('data-checked="true"');
    expect(html).toContain('data-checked="false"');
    expect(html).toContain('data-word-image="true"');
    expect(html).toContain("<figcaption>Biểu đồ</figcaption>");
    expect(html).toContain('data-word-footnote="1"');
    expect(html).toContain('data-note="Nguồn dữ liệu năm 2026."');
  });

  it("supports extended paper sizes, independent margins, columns, watermark, and keeps legacy compatibility", () => {
    const legacy = pageSetup('<article data-page="%7B%22paper%22%3A%22Letter%22%2C%22margin%22%3A25%7D"><p>Hi</p></article>');
    expect(legacy).toEqual({
      paper: "Letter",
      landscape: false,
      margin: 25,
      header: "",
      footer: "",
      numbered: false,
    });
    expect(resolvedMargins(legacy)).toEqual({ top: 25, bottom: 25, left: 25, right: 25 });

    const custom = {
      ...pageSetup(""),
      paper: "A5" as const,
      landscape: true,
      marginTop: 15,
      marginBottom: 18,
      marginLeft: 22,
      marginRight: 16,
      header: "Left H",
      headerCenter: "Center H",
      headerRight: "Right H",
      footer: "Left F",
      footerCenter: "Center F",
      footerRight: "Right F",
      numbered: true,
      numberFormat: "page-of-total" as const,
      differentFirstPage: true,
      columns: 2 as const,
      watermark: "DRAFT",
    };
    expect(pageSize(custom)).toEqual([210, 148]);
    const serialized = wordArticle("<p>Body</p>", custom);
    expect(pageSetup(serialized)).toEqual(custom);
  });

  it("prevents orphaned headings with keepWithNext and supports asymmetric margins", () => {
    const metrics = wordPageMetrics(794, 210, 297, { top: 20, bottom: 30, left: 25, right: 25 }, 20);
    const bodyHeight = metrics.pageHeight - metrics.marginTop - metrics.marginBottom;

    // Heading fits near bottom, but following paragraph does not -> heading + paragraph move to page 2 together
    const plan = computeWordPagination(
      [
        { pos: 0, nodeSize: 10, isPageBreak: false, height: bodyHeight - 55, marginTop: 0, marginBottom: 10 },
        { pos: 10, nodeSize: 8, isPageBreak: false, height: 30, marginTop: 10, marginBottom: 8, keepWithNext: true },
        { pos: 18, nodeSize: 12, isPageBreak: false, height: 80, marginTop: 8, marginBottom: 10 },
      ],
      metrics,
    );
    expect(plan.pageCount).toBe(2);
    expect(plan.spacers).toHaveLength(1);
    expect(plan.spacers[0].pos).toBe(10);
    expect(pageAtPosition(plan, 12)).toBe(2);
    expect(pageAtPosition(plan, 22)).toBe(2);
  });

  it("splits tall code blocks and tables cleanly across page boundaries without overflowing into page gaps", () => {
    const metrics = wordPageMetrics(794, 210, 297, { top: 20, bottom: 20, left: 25, right: 25 }, 20);
    const bodyHeight = metrics.pageHeight - metrics.marginTop - metrics.marginBottom;
    const lineHeight = 20;
    const totalLines = Math.ceil((bodyHeight * 1.4) / lineHeight);
    const children = Array.from({ length: totalLines }, (_, idx) => ({
      pos: 10 + idx * 10,
      offsetTop: 12 + idx * lineHeight,
      height: lineHeight,
      kind: "inline" as const,
    }));

    const plan = computeWordPagination(
      [
        {
          pos: 0,
          nodeSize: totalLines * 10 + 20,
          isPageBreak: false,
          height: 24 + totalLines * lineHeight,
          marginTop: 0,
          marginBottom: 12,
          children,
        },
        {
          pos: totalLines * 10 + 20,
          nodeSize: 15,
          isPageBreak: false,
          height: 24,
          marginTop: 12,
          marginBottom: 8,
        },
      ],
      metrics,
    );

    expect(plan.pageCount).toBe(2);
    expect(plan.spacers.some(s => s.kind === "inline" && s.height >= metrics.marginTop + metrics.marginBottom + metrics.gap)).toBe(true);
    expect(pageAtPosition(plan, totalLines * 10 + 25)).toBe(2);
  });

  it("round-trips 4-side margins, 3-zone header/footer, page-of-total, columns, differentFirstPage, footnotes, and paragraph spacing via DOCX", async () => {
    const page = {
      ...pageSetup(""),
      paper: "Legal" as const,
      margin: 18,
      marginTop: 15,
      marginBottom: 22,
      marginLeft: 18,
      marginRight: 24,
      header: "H-Left",
      headerCenter: "H-Center",
      headerRight: "H-Right",
      footer: "F-Left",
      footerCenter: "F-Center",
      footerRight: "F-Right",
      numbered: true,
      numberFormat: "page-of-total" as const,
      differentFirstPage: true,
      columns: 2 as const,
    };

    const body = [
      "<h1>Tiêu đề chính</h1>",
      '<p style="margin-top: 12pt; margin-bottom: 18pt; text-indent: 24pt">Đoạn văn có chú thích<sup data-word-footnote="fn1" data-note="Nội dung chú thích"></sup>.</p>',
      '<div data-word-callout="warning"><p>Cảnh báo quan trọng</p></div>',
      '<table><tr><td style="vertical-align: middle; background-color: #fde68a">Ô giữa</td></tr></table>',
    ].join("");

    const { code, zip } = await roundTripWord(wordArticle(body, page));
    const docXml = await zip.file("word/document.xml")!.async("string");
    const fnXml = await zip.file("word/footnotes.xml")!.async("string");
    const footerXml = await zip.file("word/footer1.xml")!.async("string");

    expect(docXml).toContain("w:titlePg");
    expect(docXml).toContain('w:num="2"');
    expect(docXml).toContain('w:before="240"');
    expect(docXml).toContain('w:firstLine="480"');
    expect(docXml).toContain('w:val="center"');
    expect(fnXml).toContain("Nội dung chú thích");
    expect(footerXml).toContain("NUMPAGES");

    const parsedPage = pageSetup(code);
    expect(parsedPage.paper).toBe("Legal");
    expect(parsedPage.columns).toBe(2);
    expect(parsedPage.differentFirstPage).toBe(true);
    expect(parsedPage.numbered).toBe(true);
    expect(parsedPage.numberFormat).toBe("page-of-total");
    expect(parsedPage.header).toBe("H-Left");
    expect(parsedPage.headerCenter).toBe("H-Center");
    expect(parsedPage.headerRight).toBe("H-Right");
    expect(parsedPage.footer).toBe("F-Left");
    expect(parsedPage.footerCenter).toBe("F-Center");
    expect(parsedPage.footerRight).toBe("F-Right");
    expect(resolvedMargins(parsedPage)).toEqual({ top: 15, bottom: 22, left: 18, right: 24 });
    expect(code).toContain('data-word-footnote');
    expect(code).toContain("Nội dung chú thích");
    expect(code).toContain("vertical-align: middle");
  });
});
