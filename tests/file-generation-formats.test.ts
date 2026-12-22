import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/db";
import { pptxAdapter } from "@/lib/adapters/pptx";
import { epubAdapter } from "@/lib/adapters/epub";
import {
  buildFileGenerationTools,
  parseXlsxBuffer,
  resolveGeneratedFile,
} from "@/features/chat/server";
import type { ChatGeneratedFilePart } from "@/features/chat";

describe("Diverse AI Document Generation Formats", () => {
  let tmpDir: string;
  const prevDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-doc-gen-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDir;
  });

  it("generates valid PPTX presentation with speaker notes and parses via pptxAdapter", async () => {
    const tools = buildFileGenerationTools({ locale: "vi" });
    const res = (await tools.create_artifact_file.execute!(
      {
        fileName: "ai-roadmap.pptx",
        format: "pptx",
        title: "AI Strategy 2026",
        theme: "dark",
        slides: [
          {
            title: "AI Strategy 2026",
            subtitle: "Quarterly Roadmap & Execution",
            layout: "title",
          },
          {
            title: "Key Milestones",
            bullets: ["Launch multi-format document engine", "Expand workspace ingestion"],
            notes: "Emphasize reliability and speed.",
          },
        ],
      },
      { toolCallId: "pptx1", messages: [], context: {} }
    )) as { ok: boolean; __pwGeneratedFile: ChatGeneratedFilePart };

    expect(res.ok).toBe(true);
    const resolved = resolveGeneratedFile(res.__pwGeneratedFile.storedFileName);
    expect(resolved).not.toBeNull();
    expect(resolved!.mediaType).toContain("presentationml");

    const buf = fs.readFileSync(resolved!.filePath);
    const parsed = await pptxAdapter.parse(buf, "ai-roadmap.pptx");
    expect(parsed.totalUnits).toBe(2);
    expect(parsed.sections[0].plainText).toContain("AI Strategy 2026");
    expect(parsed.sections[1].plainText).toContain("Launch multi-format document engine");

    const zip = await JSZip.loadAsync(buf);
    const notesXml = await zip.file("ppt/notesSlides/notesSlide2.xml")?.async("string");
    expect(notesXml).toContain("Emphasize reliability");
  });

  it("generates valid PDF document and extracts text via unpdf", async () => {
    const tools = buildFileGenerationTools({ locale: "en" });
    const res = (await tools.create_artifact_file.execute!(
      {
        fileName: "study-summary.pdf",
        format: "pdf",
        title: "Quantum Mechanics Summary",
        author: "PageWise AI",
        content: "# Overview\n\nWave-particle duality is fundamental.\n\n- Superposition\n- Entanglement\n\n```\nE = h * f\n```",
      },
      { toolCallId: "pdf1", messages: [], context: {} }
    )) as { ok: boolean; __pwGeneratedFile: ChatGeneratedFilePart };

    expect(res.ok).toBe(true);
    const resolved = resolveGeneratedFile(res.__pwGeneratedFile.storedFileName);
    expect(resolved).not.toBeNull();
    expect(resolved!.mediaType).toBe("application/pdf");

    const buf = fs.readFileSync(resolved!.filePath);
    expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    const extracted = await extractText(new Uint8Array(buf));
    const joined = Array.isArray(extracted.text) ? extracted.text.join("\n") : String(extracted.text);
    expect(joined).toContain("Overview");
    expect(joined).toContain("Superposition");
  });

  it("generates valid EPUB 3.0 e-book with Vietnamese UTF-8 and parses via epubAdapter", async () => {
    const tools = buildFileGenerationTools({ locale: "vi" });
    const res = (await tools.create_artifact_file.execute!(
      {
        fileName: "cam-nang-hoc-tap.epub",
        format: "epub",
        title: "Cẩm nang học sâu",
        author: "PageWise AI",
        chapters: [
          {
            title: "Chương 1: Tư duy phản biện",
            content: "Học sâu đòi hỏi **đặt câu hỏi** và *kiểm chứng*.\n\n- Phân tích giả định\n- Tổng hợp nguồn",
          },
          {
            title: "Chương 2: Lặp lại ngắt quãng",
            content: "Thuật toán FSRS giúp tối ưu trí nhớ dài hạn.",
          },
        ],
      },
      { toolCallId: "epub1", messages: [], context: {} }
    )) as { ok: boolean; __pwGeneratedFile: ChatGeneratedFilePart };

    expect(res.ok).toBe(true);
    const resolved = resolveGeneratedFile(res.__pwGeneratedFile.storedFileName);
    expect(resolved).not.toBeNull();
    expect(resolved!.mediaType).toBe("application/epub+zip");

    const buf = fs.readFileSync(resolved!.filePath);
    const parsed = await epubAdapter.parse(buf, "cam-nang-hoc-tap.epub");
    expect(parsed.totalUnits).toBeGreaterThanOrEqual(2);
    const allText = parsed.sections.map((s) => s.plainText).join("\n");
    expect(allText).toContain("Tư duy phản biện");
    expect(allText).toContain("FSRS");
  });

  it("generates rich DOCX (tables, code, headings), styled XLSX with formulas, RTF, ICS, LaTeX, and Mermaid", async () => {
    const tools = buildFileGenerationTools({ locale: "vi" });

    // Rich DOCX with Markdown table + code block
    const docxRes = (await tools.create_artifact_file.execute!(
      {
        fileName: "bao-cao.docx",
        format: "docx",
        title: "Báo cáo phân tích",
        content: "## Tổng quan\n\n| Hạng mục | Kết quả |\n| --- | --- |\n| Doanh thu | 120 tỷ |\n\n> Ghi chú quan trọng\n\n```ts\nconst ok = true;\n```",
      },
      { toolCallId: "d1", messages: [], context: {} }
    )) as { ok: boolean; __pwGeneratedFile: ChatGeneratedFilePart };
    expect(docxRes.ok).toBe(true);
    const docxPath = resolveGeneratedFile(docxRes.__pwGeneratedFile.storedFileName)!.filePath;
    const docxText = await mammoth.extractRawText({ buffer: fs.readFileSync(docxPath) });
    expect(docxText.value).toContain("Báo cáo phân tích");
    expect(docxText.value).toContain("120 tỷ");
    expect(docxText.value).toContain("const ok = true;");

    // XLSX with formula
    const xlsxRes = (await tools.create_artifact_file.execute!(
      {
        fileName: "budget.xlsx",
        format: "xlsx",
        sheets: [
          {
            name: "Budget",
            rows: [
              ["Item", "Amount"],
              ["Cloud", 100],
              ["AI", 250],
              ["Total", "=SUM(B2:B3)"],
            ],
          },
        ],
      },
      { toolCallId: "x1", messages: [], context: {} }
    )) as { ok: boolean; __pwGeneratedFile: ChatGeneratedFilePart };
    expect(xlsxRes.ok).toBe(true);
    const xlsxBuf = fs.readFileSync(
      resolveGeneratedFile(xlsxRes.__pwGeneratedFile.storedFileName)!.filePath
    );
    const xlsxZip = await JSZip.loadAsync(xlsxBuf);
    const sheet1Xml = await xlsxZip.file("xl/worksheets/sheet1.xml")?.async("string");
    expect(sheet1Xml).toContain("<f>SUM(B2:B3)</f>");
    const parsedXlsx = await parseXlsxBuffer(xlsxBuf);
    expect(parsedXlsx.sheets[0]?.name).toBe("Budget");

    // RTF with Vietnamese Unicode
    const rtfRes = (await tools.create_artifact_file.execute!(
      {
        fileName: "ghi-chu.rtf",
        format: "rtf",
        title: "Ghi chú tiếng Việt",
        content: "- Điểm **một**\n- Điểm hai",
      },
      { toolCallId: "r1", messages: [], context: {} }
    )) as { ok: boolean; __pwGeneratedFile: ChatGeneratedFilePart };
    expect(rtfRes.ok).toBe(true);
    const rtfStr = fs.readFileSync(
      resolveGeneratedFile(rtfRes.__pwGeneratedFile.storedFileName)!.filePath,
      "utf8"
    );
    expect(rtfStr.startsWith("{\\rtf1")).toBe(true);
    expect(rtfStr).toContain("\\u");

    // ICS Calendar
    const icsRes = (await tools.create_artifact_file.execute!(
      {
        fileName: "study-schedule.ics",
        format: "ics",
        title: "Lịch ôn thi",
        events: [
          {
            summary: "Ôn tập Giải tích",
            start: "2026-12-23T09:00:00Z",
            end: "2026-12-23T11:00:00Z",
            location: "Library",
          },
        ],
      },
      { toolCallId: "ics1", messages: [], context: {} }
    )) as { ok: boolean; __pwGeneratedFile: ChatGeneratedFilePart };
    expect(icsRes.ok).toBe(true);
    const icsStr = fs.readFileSync(
      resolveGeneratedFile(icsRes.__pwGeneratedFile.storedFileName)!.filePath,
      "utf8"
    );
    expect(icsStr).toContain("BEGIN:VCALENDAR");
    expect(icsStr).toContain("SUMMARY:Ôn tập Giải tích");

    // LaTeX (.tex)
    const texRes = (await tools.create_artifact_file.execute!(
      {
        fileName: "paper.tex",
        format: "tex",
        title: "Linear Algebra Notes",
        content: "\\section{Eigenvalues}\n$A v = \\lambda v$",
      },
      { toolCallId: "tex1", messages: [], context: {} }
    )) as { ok: boolean; __pwGeneratedFile: ChatGeneratedFilePart };
    expect(texRes.ok).toBe(true);
    const texStr = fs.readFileSync(
      resolveGeneratedFile(texRes.__pwGeneratedFile.storedFileName)!.filePath,
      "utf8"
    );
    expect(texStr).toContain("\\documentclass");
    expect(texStr).toContain("\\section{Eigenvalues}");

    // Mermaid (.mmd)
    const mmdRes = (await tools.create_artifact_file.execute!(
      {
        fileName: "architecture.mmd",
        format: "mmd",
        content: "flowchart TD\n  A[User] --> B[PageWise AI]",
      },
      { toolCallId: "mmd1", messages: [], context: {} }
    )) as { ok: boolean; __pwGeneratedFile: ChatGeneratedFilePart };
    expect(mmdRes.ok).toBe(true);
    expect(mmdRes.__pwGeneratedFile.language).toBe("mermaid");
  });
});
