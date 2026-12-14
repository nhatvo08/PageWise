import fs from "fs";
import path from "path";
import { embedMany } from "ai";
import { eq } from "drizzle-orm";
import { getDb, getUploadsDir, schema } from "@/db";
import { createId } from "@/lib/utils";
import {
  createEmbeddingModelFromConfig,
  getActiveEmbeddingProvider,
} from "@/lib/ai/provider-factory";
import { pdfAdapter } from "./pdf";
import { markdownAdapter } from "./markdown";
import { docxAdapter } from "./docx";
import { epubAdapter } from "./epub";
import { htmlAdapter } from "./html";
import { pptxAdapter } from "./pptx";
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
};

export function detectFileType(fileName: string): SupportedFileType | null {
  const ext = path.extname(fileName).toLowerCase().replace(".", "");
  switch (ext) {
    case "pdf":
      return "pdf";
    case "md":
    case "markdown":
    case "mdx":
      return "md";
    case "txt":
      return "txt";
    case "docx":
      return "docx";
    case "epub":
      return "epub";
    case "html":
    case "htm":
      return "html";
    case "pptx":
      return "pptx";
    default:
      return null;
  }
}

export async function parseDocumentBuffer(
  buffer: Buffer,
  fileName: string,
  fileType?: SupportedFileType,
  sourceUrl?: string
): Promise<ParsedDocument> {
  const resolvedType = fileType || detectFileType(fileName);
  if (!resolvedType) {
    throw new Error(
      `Unsupported file format: ${fileName}. Supported: PDF, MD, TXT, DOCX, EPUB, HTML, PPTX.`
    );
  }
  const adapter = ADAPTER_REGISTRY[resolvedType];
  return adapter.parse(buffer, fileName, sourceUrl);
}

export async function ingestDocument(params: {
  buffer: Buffer;
  fileName: string;
  fileType?: SupportedFileType;
  sourceUrl?: string;
  folder?: string;
  tags?: string[];
}) {
  const resolvedType = params.fileType || detectFileType(params.fileName);
  if (!resolvedType) {
    throw new Error(`Unsupported file type: ${params.fileName}`);
  }

  const parsed = await parseDocumentBuffer(
    params.buffer,
    params.fileName,
    resolvedType,
    params.sourceUrl
  );

  const docId = createId("doc");
  const safeExt = resolvedType;
  const storedFileName = `${docId}.${safeExt}`;
  const filePath = path.join(getUploadsDir(), storedFileName);
  fs.writeFileSync(filePath, params.buffer);

  const now = Date.now();
  const db = getDb();

  db.insert(schema.documents)
    .values({
      id: docId,
      title: parsed.title,
      author: parsed.author,
      fileType: parsed.fileType,
      fileName: params.fileName,
      filePath,
      fileSize: params.buffer.length,
      sourceUrl: params.sourceUrl || null,
      totalUnits: parsed.totalUnits,
      currentUnit: 1,
      readingProgress: 0,
      tocJson: JSON.stringify(parsed.toc),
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

  // Optional background vector embeddings if user enabled an Embedding Provider
  const embedProvider = getActiveEmbeddingProvider();
  if (embedProvider && parsed.chunks.length > 0) {
    generateEmbeddingsForDocument(docId, embedProvider).catch(() => {
      // Non-fatal: FTS5 search still works seamlessly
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

async function generateEmbeddingsForDocument(
  documentId: string,
  embedProvider: NonNullable<ReturnType<typeof getActiveEmbeddingProvider>>
) {
  const model = createEmbeddingModelFromConfig(embedProvider);
  if (!model) return;
  const db = getDb();
  const chunks = db
    .select()
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, documentId))
    .all();

  const batchSize = 32;
  for (let i = 0; i < chunks.length; i += batchSize) {
    const slice = chunks.slice(i, i + batchSize);
    const { embeddings } = await embedMany({
      model,
      values: slice.map((c) => `${c.heading}\n${c.content}`.slice(0, 6000)),
    });
    for (let j = 0; j < slice.length; j++) {
      const vec = new Float32Array(embeddings[j]);
      const buf = Buffer.from(vec.buffer);
      db.update(schema.documentChunks)
        .set({ embedding: buf })
        .where(eq(schema.documentChunks.id, slice[j].id))
        .run();
    }
  }
}

export * from "./types";
