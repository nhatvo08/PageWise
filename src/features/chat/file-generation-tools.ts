import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { buildExportedArtifactBinary, studioSourceError, validateStudioSource } from "@/features/artifacts/server";
import { parseCsvText } from "./workspace-file-parsers";
import {
  buildDocxBufferFromMarkdown,
  buildEpubBufferFromChapters,
  buildIcsCalendarBuffer,
  buildLatexDocument,
  buildPdfBufferFromMarkdown,
  buildRtfBufferFromMarkdown,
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

export function buildFileGenerationTools(args: {
  locale: "vi" | "en";
  resolveSource?: (id: string) => { language: string; content: string } | undefined;
}): ToolSet {
  const isVi = args.locale === "vi";

  return {
    create_artifact_file: tool({
      description: isVi
        ? "Xuất tệp tải về. Dùng artifactId để xuất bản đã có hoặc cung cấp nội dung đầy đủ. Chỉ báo thành công khi ok=true."
        : "Export a downloadable file. Use artifactId for an existing source or provide full content. Report success only when ok=true.",
      inputSchema: z.object({
        artifactId: z.string().min(1).max(200).optional()
          .describe("Export a Studio artifact by id in its matching format. Omit content, sheets and slides."),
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
            "Source text. DOCX accepts Markdown or Studio article HTML. For rich XLSX/PPTX use Studio JSON as a string here (including styles, graphics, scenes and transitions), omitting sheets/slides. Plain CSV for XLSX or Markdown for PPTX also works."
          ),
        language: z.string().max(40).optional(),
        sheets: z
          .array(
            z.looseObject({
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
            z.looseObject({
              title: z.string().min(1).max(160),
              subtitle: z.string().max(240).optional(),
              bullets: z.array(z.string().max(400)).max(12).optional(),
              body: z.string().max(2000).optional(),
              notes: z.string().max(2000).optional(),
              layout: z.enum(["title", "content", "two_column"]).optional(),
              transition: z.enum(["fade", "push", "wipe"]).optional(),
              hidden: z.boolean().optional(),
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
      toModelOutput: ({ output }) => ({
        type: "text", value: JSON.stringify(output, (key, value) => key === "__pwGeneratedFile" ? undefined : value),
      }),
      execute: async ({
        artifactId,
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

          if (artifactId) {
            const source = args.resolveSource?.(artifactId);
            if (!source) throw new Error("Unknown artifactId. List sources with read_artifact first.");
            const aliases: Record<string, string> = { markdown: "md", mermaid: "mmd", latex: "tex", jsx: "code", tsx: "code" };
            if (format !== (aliases[source.language] ?? source.language) &&
                !(format === "json" && ["chart", "whiteboard", "flashcards", "design"].includes(source.language)))
              throw new Error("Choose a matching export format for " + source.language);
            if (content !== undefined || sheets || slides) throw new Error("Use artifactId alone without content, sheets or slides.");
            content = source.content;
          }
          const structured = format === "xlsx" ? sheets : format === "pptx" ? slides :
            format === "epub" ? chapters : format === "zip" ? zipEntries : format === "ics" ? events : undefined;
          if (!content?.trim() && !structured?.length) throw new Error("Supply content or structured data for " + format);
          const source = content ?? "";
          const jsonSource = /^\s*[\[{]/.test(source);
          if (format === "xlsx" || format === "pptx") {
            if (format === "xlsx") {
              previewContent = sheets?.length ? JSON.stringify({ sheets }) : jsonSource ? source :
                JSON.stringify({ sheets: [{ name: "Sheet1", rows: parseCsvText(source) }] });
            } else {
              previewContent = !slides?.length && jsonSource ? source :
                JSON.stringify({ theme: theme ?? "corporate", slides: slides?.length ? slides : parseMarkdownToSlides(docTitle, source) });
            }
            validateStudioSource(format, previewContent);
            buffer = (await buildExportedArtifactBinary({ format, title: docTitle, content: previewContent })).buffer;
          } else if (format === "docx") {
            buffer = /^\s*<article\b/i.test(source)
              ? (await buildExportedArtifactBinary({ format, title: docTitle, content: source })).buffer
              : await buildDocxBufferFromMarkdown(docTitle, source, author);
            previewContent = source;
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
            if (events?.length) buffer = buildIcsCalendarBuffer(docTitle, events);
            else {
              if (!source.includes("BEGIN:VEVENT") || !source.includes("END:VCALENDAR"))
                throw new Error("Provide events with explicit dates or complete iCalendar content.");
              buffer = Buffer.from(source, "utf8");
            }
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
            if (format === "json" || format === "svg") validateStudioSource(format, text);
            buffer = Buffer.from(text, "utf8");
            previewContent = text;
          }

          const ext = format === "code" ? fileName.match(/\.([a-z0-9]{1,8})$/i)?.[1] || language || "txt" : format;
          const stem = fileName.trim().replace(/\.[a-z0-9]{1,8}$/i, "") || "artifact";
          const finalName = stem.slice(0, 139 - ext.length) + "." + ext;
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
            error: studioSourceError(err),
          };
        }
      },
    }),
  };
}
