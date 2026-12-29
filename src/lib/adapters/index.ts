import { resolveAiTaskRuntime } from "@/features/settings/server";
import {extraFormats} from "./formats";
import {imageAdapter} from "./image";
import {spreadsheetAdapter} from "./spreadsheet";
import {localMediaAdapter} from "./local-media";
import {codeAdapter} from "./code";
import {genericFileAdapter} from "./generic-file";
import {enrichMultimodalDocumentBackground} from "./multimodal-enrich";
import { parseRagSettings, resolveSetting } from "@/features/settings/server";
import { chunkSections } from "./types";
import fs from "fs";
import path from "path";
import { getDb, getSqlite, getUploadsDir, schema } from "@/db";
import { createId } from "@/lib/utils";
import {
  detectFormatByFileName,
  documentAdapterRegistry,
  documentFormatRegistry,
  type DocumentFormatDescriptor,
} from "@/core";
import { reindexDocumentEmbeddings } from "@/lib/ai/retrieval";
import { pdfAdapter } from "./pdf";
import { markdownAdapter } from "./markdown";
import { docxAdapter } from "./docx";
import { epubAdapter } from "./epub";
import { htmlAdapter } from "./html";
import { pptxAdapter } from "./pptx";
import { convertSubtitleBufferToMarkdown } from "./media";
import { extractWebFromMhtml, isMhtmlBuffer } from "./web";
import { bindMediaPlaceholders, replaceDocumentContent } from "./replace-document";
import type {
  DocumentAdapter,
  ParsedDocument,
  SupportedFileType,
} from "./types";

const ADAPTER_REGISTRY: Record<SupportedFileType, DocumentAdapter> = {
  pdf: pdfAdapter,
  md: markdownAdapter,
  txt: markdownAdapter,
  docx: docxAdapter,
  epub: epubAdapter,
  html: htmlAdapter,
  pptx: pptxAdapter,
  xlsx:spreadsheetAdapter,csv:spreadsheetAdapter,image:imageAdapter,audio:localMediaAdapter,video:localMediaAdapter,code:codeAdapter,file:genericFileAdapter,
};

const BUILTIN_FORMAT_DESCRIPTORS: readonly DocumentFormatDescriptor[] = [
  ...extraFormats,
  {
    id: "pdf",
    extensions: ["pdf"],
    mimeTypes: ["application/pdf"],
    label: "PDF",
    unitLabelVi: "Trang",
    unitLabelEn: "Page",
    supportsVision: true,
    supportsToc: true,
    viewerId: "pdf",
  },
  {
    id: "md",
    extensions: ["md", "markdown", "mdx"],
    mimeTypes: ["text/markdown", "text/plain"],
    label: "Markdown",
    unitLabelVi: "Mục",
    unitLabelEn: "Section",
    supportsToc: true,
    viewerId: "markdown",
  },
  {
    id: "txt",
    extensions: ["txt"],
    mimeTypes: ["text/plain"],
    label: "Plain Text",
    unitLabelVi: "Mục",
    unitLabelEn: "Section",
    supportsToc: true,
    viewerId: "markdown",
  },
  {
    id: "docx",
    extensions: ["docx"],
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    label: "Word (DOCX)",
    unitLabelVi: "Mục",
    unitLabelEn: "Section",
    supportsToc: true,
    viewerId: "html",
  },
  {
    id: "epub",
    extensions: ["epub"],
    mimeTypes: ["application/epub+zip"],
    label: "EPUB",
    unitLabelVi: "Chương",
    unitLabelEn: "Chapter",
    supportsToc: true,
    viewerId: "epub",
  },
  {
    id: "html",
    extensions: ["html", "htm", "mhtml", "mht"],
    mimeTypes: ["text/html", "multipart/related", "message/rfc822"],
    label: "HTML",
    unitLabelVi: "Mục",
    unitLabelEn: "Section",
    supportsToc: true,
    viewerId: "html",
  },
  {
    id: "pptx",
    extensions: ["pptx"],
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
    label: "PowerPoint (PPTX)",
    unitLabelVi: "Slide",
    unitLabelEn: "Slide",
    supportsToc: true,
    viewerId: "pptx",
  },
];

// Register built-in document formats and adapters into src/core/documents (idempotent).
for (const desc of BUILTIN_FORMAT_DESCRIPTORS) {
  if (!documentFormatRegistry.has(desc.id)) {
    documentFormatRegistry.register(desc);
  }
}

for (const [type, adapter] of Object.entries(ADAPTER_REGISTRY) as Array<
  [SupportedFileType, DocumentAdapter]
>) {
  const id = `adapter.${type}`;
  if (!documentAdapterRegistry.has(id)) {
    documentAdapterRegistry.register({
      id,
      supportedTypes: [type],
      parse: (buffer, fileName, sourceUrl) =>
        adapter.parse(buffer, fileName, sourceUrl),
    });
  }
}

export function detectFileType(fileName: string): SupportedFileType {
  const hit = detectFormatByFileName(fileName);
  if (!hit) return "file";
  return hit.id in ADAPTER_REGISTRY ? (hit.id as SupportedFileType) : "file";
}

export async function parseDocumentBuffer(
  buffer: Buffer,
  fileName: string,
  fileType?: SupportedFileType,
  sourceUrl?: string
): Promise<ParsedDocument> {
  const resolvedType = fileType || detectFileType(fileName);

  if(!buffer.length)throw new Error("Empty file");
  if (!fileType) {
    const format = detectFormatByFileName(fileName);
    if (format && !(format.id in ADAPTER_REGISTRY)) {
      const plugin = documentAdapterRegistry.list().find(p => p.supportedTypes.includes(format.id));
      if (plugin) return await plugin.parse(buffer, fileName, sourceUrl) as ParsedDocument;
    }
  }
  const adapter = ADAPTER_REGISTRY[resolvedType];
  return adapter.parse(buffer, fileName, sourceUrl);
}

interface DocumentInput {
  buffer: Buffer;
  fileName: string;
  fileType?: SupportedFileType;
  sourceUrl?: string;
  folder?: string;
  tags?: string[];
}

export async function ingestDocument(params: DocumentInput) {
  // Automatically convert uploaded .srt / .vtt subtitle files into timestamped Markdown units
  if (/\.(srt|vtt)$/i.test(params.fileName)) {
    const converted = convertSubtitleBufferToMarkdown(
      params.buffer,
      params.fileName
    );
    if (converted.cueCount > 0) {
      return ingestDocument({
        ...params,
        buffer: Buffer.from(converted.markdown, "utf8"),
        fileName: params.fileName.replace(/\.(srt|vtt)$/i, ".md"),
        fileType: "md",
      });
    }
  }

  if (isMhtmlBuffer(params.buffer, params.fileName)) {
    const archiveImages = resolveSetting("webArchiveImages").value !== "false";
    const maxComments = Number(resolveSetting("webMaxComments").value) || 100;
    const parsed = await extractWebFromMhtml(params.buffer, params.fileName.replace(/\.[^.]+$/, ""), {
      archiveImages,
      maxComments,
    });
    const mhtmlUrl =
      params.sourceUrl ||
      ((parsed.mediaMeta as { web?: { canonicalUrl?: string } } | undefined)?.web?.canonicalUrl);
    return saveParsedDocument(
      { ...params, fileType: "html", sourceUrl: mhtmlUrl },
      parsed
    );
  }

  const resolvedType = params.fileType || detectFileType(params.fileName);


  const parsed = await parseDocumentBuffer(
    params.buffer,
    params.fileName,
    params.fileType,
    params.sourceUrl
  );

  const result=await saveParsedDocument({ ...params, fileType: resolvedType }, parsed);
  if(["image","audio","video"].includes(resolvedType))void enrichMultimodalDocumentBackground(result.id);
  return result;
}

export async function saveParsedDocument(params: DocumentInput, parsed: ParsedDocument) {
  const rag = parseRagSettings(resolveSetting("ragSettings").value);
  if (parsed.sections.length && parsed.chunks.length) {
    parsed = { ...parsed, chunks: chunkSections(parsed.sections, rag.chunkSizeChars, rag.chunkOverlapChars) };
  }
  const docId = createId("doc");
  parsed = bindMediaPlaceholders(parsed, docId);
  const safeExt = params.fileType || parsed.fileType;
  const storedFileName = `${docId}.${safeExt}`;
  const absoluteFilePath = path.join(getUploadsDir(), storedFileName);
  const mediaDirPath = path.join(getUploadsDir(), `${docId}_media`);

  try {
    fs.writeFileSync(absoluteFilePath, params.buffer);

    if (parsed.extractedMedia && parsed.extractedMedia.length > 0) {
      fs.mkdirSync(mediaDirPath, { recursive: true });
      for (const asset of parsed.extractedMedia) {
        const safeBase = path.basename(asset.relativePath);
        if (!safeBase || safeBase === "." || safeBase === "..") continue;
        fs.writeFileSync(path.join(mediaDirPath, safeBase), asset.buffer);
      }
    }

    const now = Date.now();
    const db = getDb();
    const sqlite = getSqlite();

    const persistTx = sqlite.transaction(() => {
      db.insert(schema.documents)
        .values({
          id: docId,
          title: parsed.title,
          author: parsed.author,
          fileType: parsed.fileType,
          fileName: params.fileName,
          filePath: storedFileName,
          fileSize: params.buffer.length,
          sourceUrl: params.sourceUrl || null,
          totalUnits: parsed.totalUnits,
          currentUnit: 1,
          readingProgress: 0,
          tocJson: JSON.stringify(parsed.toc),
          mediaMetaJson:parsed.mediaMeta?JSON.stringify(parsed.mediaMeta):null,
          renderedJson:
            parsed.sections.length > 0
              ? JSON.stringify(
                  parsed.sections.map((s) => ({
                    unitIndex: s.unitIndex,
                    unitLabel: s.unitLabel,
                    heading: s.heading,
                    content: s.content,
                    notes: s.notes,
                    plainText: "",
                  }))
                )
              : null,
          tagsJson: JSON.stringify(params.tags || []),
          folder: params.folder || "",
          ocrStatus: parsed.ocrStatus || "none",
          scannedPagesJson: JSON.stringify(parsed.scannedPages || []),
          createdAt: now,
          lastOpenedAt: now,
        })
        .run();

      if (parsed.chunks.length > 0) {
        const batchSize = 50;
        for (let i = 0; i < parsed.chunks.length; i += batchSize) {
          const batch = parsed.chunks.slice(i, i + batchSize);
          db.insert(schema.documentChunks)
            .values(
              batch.map((c) => ({
                documentId: docId,
                chunkIndex: c.chunkIndex,
                unitIndex: c.unitIndex,
                unitLabel: c.unitLabel,
                heading: c.heading,
                content: c.content,
              }))
            )
            .run();
        }
      }
    });

    persistTx();
  } catch (err) {
    try {
      fs.unlinkSync(absoluteFilePath);
    } catch {
      // ignore cleanup errors
    }
    try {
      fs.rmSync(mediaDirPath, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
    throw err;
  }

  // Optional background vector embeddings if user enabled an Embedding Provider
  const embedProvider = resolveAiTaskRuntime("embedding",{documentId:docId}).config;
  if (rag.autoEmbedOnUpload && embedProvider && parsed.chunks.length > 0) {
    await reindexDocumentEmbeddings(docId, { missingOnly: true }).catch((err) => {
      console.warn(
        "[PageWise Background Embeddings]",
        err instanceof Error ? err.message : err
      );
    });
  }

  return {
    id: docId,
    title: parsed.title,
    fileType: parsed.fileType,
    totalUnits: parsed.totalUnits,
    chunkCount: parsed.chunks.length,
  };
}

export { replaceDocumentContent };
export * from "./types";
