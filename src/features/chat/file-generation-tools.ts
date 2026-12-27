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

const CREATE_ARTIFACT_FILE_SCHEMA = z.object({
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
});

type CreateArtifactFileInput = z.infer<typeof CREATE_ARTIFACT_FILE_SCHEMA>;
type ResolveSourceFn = (id: string) => { language: string; content: string } | undefined;

const FORMAT_ALIASES: Record<string, string> = {
  markdown: "md",
  mermaid: "mmd",
  latex: "tex",
  jsx: "code",
  tsx: "code",
};

const JSON_EXPORTABLE_LANGUAGES = new Set(["chart", "whiteboard", "flashcards", "design"]);

function resolveSourceContent(
  input: CreateArtifactFileInput,
  resolveSource?: ResolveSourceFn
): string {
  let content = input.content;
  if (input.artifactId) {
    const source = resolveSource?.(input.artifactId);
    if (!source) throw new Error("Unknown artifactId. List sources with read_artifact first.");
    const expected = FORMAT_ALIASES[source.language] ?? source.language;
    const jsonAllowed = input.format === "json" && JSON_EXPORTABLE_LANGUAGES.has(source.language);
    if (input.format !== expected && !jsonAllowed) {
      throw new Error("Choose a matching export format for " + source.language);
    }
    if (content !== undefined || input.sheets || input.slides) {
      throw new Error("Use artifactId alone without content, sheets or slides.");
    }
    content = source.content;
  }

  const structuredByFormat: Partial<Record<CreateArtifactFileInput["format"], unknown[] | undefined>> = {
    xlsx: input.sheets,
    pptx: input.slides,
    epub: input.chapters,
    zip: input.zipEntries,
    ics: input.events,
  };
  const structured = structuredByFormat[input.format];
  if (!content?.trim() && !structured?.length) {
    throw new Error("Supply content or structured data for " + input.format);
  }
  return content ?? "";
}

async function buildSpreadsheetOrSlideBuffer(
  format: "xlsx" | "pptx",
  docTitle: string,
  source: string,
  input: CreateArtifactFileInput
): Promise<{ buffer: Buffer; previewContent: string }> {
  const jsonSource = /^\s*[\[{]/.test(source);
  let previewContent: string;
  if (format === "xlsx") {
    previewContent = input.sheets?.length
      ? JSON.stringify({ sheets: input.sheets })
      : jsonSource
        ? source
        : JSON.stringify({ sheets: [{ name: "Sheet1", rows: parseCsvText(source) }] });
  } else {
    previewContent =
      !input.slides?.length && jsonSource
        ? source
        : JSON.stringify({
            theme: input.theme ?? "corporate",
            slides: input.slides?.length
              ? input.slides
              : parseMarkdownToSlides(docTitle, source),
          });
  }
  validateStudioSource(format, previewContent);
  const built = await buildExportedArtifactBinary({
    format,
    title: docTitle,
    content: previewContent,
  });
  return { buffer: built.buffer, previewContent };
}

async function buildRichFormatBuffer(
  docTitle: string,
  source: string,
  input: CreateArtifactFileInput,
  isVi: boolean
): Promise<{ buffer: Buffer; previewContent: string }> {
  const { format, author, chapters, events, zipEntries } = input;
  if (format === "xlsx" || format === "pptx") {
    return buildSpreadsheetOrSlideBuffer(format, docTitle, source, input);
  }
  if (format === "docx") {
    const buffer = /^\s*<article\b/i.test(source)
      ? (await buildExportedArtifactBinary({ format, title: docTitle, content: source })).buffer
      : await buildDocxBufferFromMarkdown(docTitle, source, author);
    return { buffer, previewContent: source };
  }
  if (format === "pdf") {
    return { buffer: buildPdfBufferFromMarkdown(docTitle, source, author), previewContent: source };
  }
  if (format === "epub") {
    const resolvedChapters = chapters?.length ? chapters : [{ title: docTitle, content: source }];
    const buffer = await buildEpubBufferFromChapters({
      title: docTitle,
      author,
      language: isVi ? "vi" : "en",
      chapters: resolvedChapters,
    });
    const previewContent = resolvedChapters
      .map((ch) => `# ${ch.title}\n\n${ch.content}`)
      .join("\n\n---\n\n");
    return { buffer, previewContent };
  }
  if (format === "rtf") {
    return { buffer: buildRtfBufferFromMarkdown(docTitle, source), previewContent: source };
  }
  if (format === "tex") {
    const tex = buildLatexDocument(docTitle, source, author);
    return { buffer: Buffer.from(tex, "utf8"), previewContent: tex };
  }
  if (format === "ics") {
    let buffer: Buffer;
    if (events?.length) {
      buffer = buildIcsCalendarBuffer(docTitle, events);
    } else {
      if (!source.includes("BEGIN:VEVENT") || !source.includes("END:VCALENDAR")) {
        throw new Error("Provide events with explicit dates or complete iCalendar content.");
      }
      buffer = Buffer.from(source, "utf8");
    }
    return { buffer, previewContent: buffer.toString("utf8") };
  }
  if (format === "zip") {
    const entries = zipEntries?.length ? zipEntries : [{ path: "README.md", content: source }];
    const buffer = await buildZipBufferFromEntries(entries);
    const previewContent = JSON.stringify(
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
    return { buffer, previewContent };
  }
  if (format === "json" || format === "svg") validateStudioSource(format, source);
  return { buffer: Buffer.from(source, "utf8"), previewContent: source };
}

function resolveSavedFileMetadata(input: CreateArtifactFileInput) {
  const { fileName, format, language } = input;
  const ext =
    format === "code"
      ? fileName.match(/\.([a-z0-9]{1,8})$/i)?.[1] || language || "txt"
      : format;
  const stem = fileName.trim().replace(/\.[a-z0-9]{1,8}$/i, "") || "artifact";
  const finalName = stem.slice(0, 139 - ext.length) + "." + ext;
  const defaultLanguageByFormat: Partial<Record<CreateArtifactFileInput["format"], string>> = {
    mmd: "mermaid",
    tex: "latex",
  };
  const resolvedLanguage =
    language ?? (format === "code" ? undefined : defaultLanguageByFormat[format] ?? format);
  return { finalName, resolvedLanguage };
}

async function executeCreateArtifactFile(
  input: CreateArtifactFileInput,
  isVi: boolean,
  resolveSource?: ResolveSourceFn
) {
  try {
    const docTitle = input.title || input.fileName.replace(/\.[^.]+$/, "");
    const source = resolveSourceContent(input, resolveSource);
    const { buffer, previewContent } = await buildRichFormatBuffer(docTitle, source, input, isVi);
    const { finalName, resolvedLanguage } = resolveSavedFileMetadata(input);
    const part = saveGeneratedFileBuffer({
      fileName: finalName,
      buffer,
      previewContent,
      language: resolvedLanguage,
    });
    return {
      ok: true,
      fileName: part.fileName,
      format: input.format,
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
}

export function buildFileGenerationTools(args: {
  locale: "vi" | "en";
  resolveSource?: ResolveSourceFn;
}): ToolSet {
  const isVi = args.locale === "vi";

  return {
    create_artifact_file: tool({
      description: isVi
        ? "Xuất tệp tải về. Dùng artifactId để xuất bản đã có hoặc cung cấp nội dung đầy đủ. Chỉ báo thành công khi ok=true."
        : "Export a downloadable file. Use artifactId for an existing source or provide full content. Report success only when ok=true.",
      inputSchema: CREATE_ARTIFACT_FILE_SCHEMA,
      toModelOutput: ({ output }) => ({
        type: "text",
        value: JSON.stringify(output, (key, value) =>
          key === "__pwGeneratedFile" ? undefined : value
        ),
      }),
      execute: (input) => executeCreateArtifactFile(input, isVi, args.resolveSource),
    }),
  };
}
