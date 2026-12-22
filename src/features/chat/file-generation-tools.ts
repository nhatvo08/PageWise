import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { parseCsvText } from "./workspace-file-parsers";
import {
  buildDocxBufferFromMarkdown,
  buildEpubBufferFromChapters,
  buildIcsCalendarBuffer,
  buildLatexDocument,
  buildPdfBufferFromMarkdown,
  buildPptxBufferFromSlides,
  buildRtfBufferFromMarkdown,
  buildXlsxBufferFromSheets,
  buildZipBufferFromEntries,
  parseMarkdownToSlides,
  saveGeneratedFileBuffer,
} from "./file-generation";

const SUPPORTED_FORMATS = [
  "md",
  "html",
  "svg",
  "csv",
  "tsv",
  "json",
  "yaml",
  "xml",
  "txt",
  "code",
  "docx",
  "xlsx",
  "pptx",
  "pdf",
  "epub",
  "rtf",
  "tex",
  "mmd",
  "ics",
  "zip",
] as const;

export function buildFileGenerationTools(args: { locale: "vi" | "en" }): ToolSet {
  const isVi = args.locale === "vi";

  return {
    create_artifact_file: tool({
      description: isVi
        ? "Tạo và xuất trực tiếp tệp tài liệu tải về đa định dạng cho người dùng: Văn phòng (DOCX Word hỗ trợ bảng/code/heading, PPTX PowerPoint slide thuyết trình có ghi chú diễn giả, XLSX Excel nhiều sheet & công thức), Xuất bản & Học thuật (PDF, EPUB sách điện tử, RTF, LaTeX .tex, HTML báo cáo in ấn), Trực quan & Dữ liệu (SVG, Mermaid .mmd, CSV, TSV, JSON, YAML, XML), Lịch học/công việc (ICS Calendar), Mã nguồn (Code), hoặc gói ZIP nhiều tệp. Gọi công cụ này bất cứ khi nào người dùng muốn tạo/xuất tài liệu, slide, bảng tính, sách, lịch hoặc tệp tải về."
        : "Generate and export diverse downloadable documents for the user: Office (DOCX Word with tables/code/headings, PPTX PowerPoint slide deck with speaker notes, XLSX multi-sheet Excel with formulas), Publishing & Academic (PDF, EPUB e-book, RTF, LaTeX .tex, print-ready HTML), Visual & Data (SVG, Mermaid .mmd, CSV, TSV, JSON, YAML, XML), Schedules (ICS Calendar), Source Code, or multi-file ZIP bundles. Use whenever the user asks to create or export any document, presentation, spreadsheet, e-book, schedule, or downloadable file.",
      inputSchema: z.object({
        fileName: z
          .string()
          .min(1)
          .max(140)
          .describe(
            "Output filename including extension, e.g. report.docx, pitch.pptx, sales.xlsx, guide.pdf, book.epub, study-plan.ics, paper.tex, diagram.mmd, bundle.zip"
          ),
        format: z
          .enum(SUPPORTED_FORMATS)
          .describe("Target output document format."),
        title: z.string().max(180).optional(),
        author: z.string().max(120).optional().describe("Optional author name for docx, pdf, epub, or tex."),
        theme: z
          .enum(["light", "dark", "corporate", "academic"])
          .optional()
          .describe("Visual theme for pptx presentations (default: corporate)."),
        content: z
          .string()
          .max(300_000)
          .optional()
          .describe(
            "Primary text content (Markdown/HTML/SVG/CSV/TSV/JSON/YAML/XML/LaTeX/Mermaid/Code). For docx/pdf/rtf, pass rich Markdown. For pptx/epub, may pass Markdown if slides/chapters are omitted. For xlsx, pass CSV text if sheets are omitted."
          ),
        language: z.string().max(40).optional(),
        sheets: z
          .array(
            z.object({
              name: z.string().min(1).max(31),
              rows: z.array(
                z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))
              ),
            })
          )
          .optional()
          .describe("Structured sheets for xlsx format. Cells starting with '=' become Excel formulas."),
        slides: z
          .array(
            z.object({
              title: z.string().min(1).max(160),
              subtitle: z.string().max(240).optional(),
              bullets: z.array(z.string().max(400)).max(12).optional(),
              body: z.string().max(2000).optional(),
              notes: z.string().max(2000).optional(),
              layout: z.enum(["title", "content", "two_column"]).optional(),
            })
          )
          .optional()
          .describe("Structured slides for pptx PowerPoint presentation."),
        chapters: z
          .array(
            z.object({
              title: z.string().min(1).max(180),
              content: z.string().max(100_000),
            })
          )
          .optional()
          .describe("Structured chapters (Markdown content) for epub e-book."),
        events: z
          .array(
            z.object({
              summary: z.string().min(1).max(200),
              start: z.string().min(8).max(40).describe("ISO date (YYYY-MM-DD) or ISO datetime"),
              end: z.string().max(40).optional(),
              description: z.string().max(1000).optional(),
              location: z.string().max(200).optional(),
            })
          )
          .optional()
          .describe("Structured calendar events for ics format."),
        zipEntries: z
          .array(
            z.object({
              path: z.string().min(1).max(200),
              content: z.string().max(100_000),
            })
          )
          .optional()
          .describe("File entries for zip format."),
      }),
      execute: async ({
        fileName,
        format,
        title,
        author,
        theme,
        content,
        language,
        sheets,
        slides,
        chapters,
        events,
        zipEntries,
      }) => {
        try {
          let buffer: Buffer;
          let previewContent: string | undefined;
          const docTitle = title || fileName.replace(/\.[^.]+$/, "");

          if (format === "xlsx") {
            const resolvedSheets =
              sheets && sheets.length > 0
                ? sheets
                : [{ name: docTitle.slice(0, 31) || "Sheet1", rows: parseCsvText(content || "") }];
            buffer = await buildXlsxBufferFromSheets(resolvedSheets);
            previewContent = JSON.stringify({ sheets: resolvedSheets }, null, 2);
          } else if (format === "docx") {
            const md = content || "";
            buffer = await buildDocxBufferFromMarkdown(docTitle, md, author);
            previewContent = md;
          } else if (format === "pptx") {
            const resolvedSlides =
              slides && slides.length > 0
                ? slides
                : parseMarkdownToSlides(docTitle, content || "");
            buffer = await buildPptxBufferFromSlides(resolvedSlides, theme ?? "corporate");
            previewContent = JSON.stringify(
              { theme: theme ?? "corporate", slides: resolvedSlides },
              null,
              2
            );
          } else if (format === "pdf") {
            const md = content || "";
            buffer = buildPdfBufferFromMarkdown(docTitle, md, author);
            previewContent = md;
          } else if (format === "epub") {
            const resolvedChapters =
              chapters && chapters.length > 0
                ? chapters
                : [{ title: docTitle, content: content || "" }];
            buffer = await buildEpubBufferFromChapters({
              title: docTitle,
              author,
              language: isVi ? "vi" : "en",
              chapters: resolvedChapters,
            });
            previewContent = resolvedChapters
              .map((ch) => `# ${ch.title}\n\n${ch.content}`)
              .join("\n\n---\n\n");
          } else if (format === "rtf") {
            const md = content || "";
            buffer = buildRtfBufferFromMarkdown(docTitle, md);
            previewContent = md;
          } else if (format === "tex") {
            const tex = buildLatexDocument(docTitle, content || "", author);
            buffer = Buffer.from(tex, "utf8");
            previewContent = tex;
          } else if (format === "ics") {
            const resolvedEvents =
              events && events.length > 0
                ? events
                : [
                    {
                      summary: docTitle,
                      start: new Date().toISOString().slice(0, 10),
                      description: content || undefined,
                    },
                  ];
            buffer = buildIcsCalendarBuffer(docTitle, resolvedEvents);
            previewContent = buffer.toString("utf8");
          } else if (format === "zip") {
            const entries =
              zipEntries && zipEntries.length > 0
                ? zipEntries
                : [{ path: "README.md", content: content || "" }];
            buffer = await buildZipBufferFromEntries(entries);
            previewContent = JSON.stringify(
              {
                entries: entries.map((e) => ({
                  path: e.path,
                  size: Buffer.byteLength(e.content, "utf8"),
                  isText: true,
                  content: e.content,
                })),
              },
              null,
              2
            );
          } else {
            const text = content ?? "";
            buffer = Buffer.from(text, "utf8");
            previewContent = text;
          }

          const finalName = fileName.includes(".")
            ? fileName
            : `${fileName}.${format === "code" ? language || "txt" : format}`;
          const part = saveGeneratedFileBuffer({
            fileName: finalName,
            buffer,
            previewContent,
            language:
              language ??
              (format === "code"
                ? undefined
                : format === "mmd"
                  ? "mermaid"
                  : format === "tex"
                    ? "latex"
                    : format),
          });

          return {
            ok: true,
            fileName: part.fileName,
            format,
            url: part.url,
            size: part.size,
            summary: isVi
              ? `Đã tạo tệp ${part.fileName} (${Math.max(1, Math.round(part.size / 1024))} KB)`
              : `Generated ${part.fileName} (${Math.max(1, Math.round(part.size / 1024))} KB)`,
            __pwGeneratedFile: part,
          };
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : "Failed to generate file",
          };
        }
      },
    }),
  };
}
