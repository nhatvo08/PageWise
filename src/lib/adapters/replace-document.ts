import { eq } from "drizzle-orm";
import fs from "fs";
import path from "path";
import { getDb, getSqlite, getUploadsDir, schema } from "@/db";
import { deleteVecChunksForDocument } from "@/db/vec";
import {
  parseRagSettings,
  resolveAiTaskRuntime,
  resolveSetting,
} from "@/features/settings/server";
import { reindexDocumentEmbeddings } from "@/lib/ai/retrieval";
import { chunkSections, type ParsedDocument, type SupportedFileType } from "./types";

export interface ReplaceDocumentInput {
  buffer: Buffer;
  fileName: string;
  fileType?: SupportedFileType;
  sourceUrl?: string;
  folder?: string;
  tags?: string[];
}

export function bindMediaPlaceholders(parsed: ParsedDocument, docId: string): ParsedDocument {
  const prefix = `/api/documents/${docId}/media/`;
  const rewrite = (str: string) => str.replaceAll("__PW_MEDIA__/", prefix);
  const sections = parsed.sections.map((s) =>
    s.content.includes("__PW_MEDIA__/") ? { ...s, content: rewrite(s.content) } : s
  );
  let mediaMeta = parsed.mediaMeta;
  if (mediaMeta) {
    const json = JSON.stringify(mediaMeta);
    if (json.includes("__PW_MEDIA__/")) {
      mediaMeta = JSON.parse(rewrite(json)) as Record<string, unknown>;
    }
  }
  return { ...parsed, sections, mediaMeta };
}

/**
 * Replaces an existing document's content, chunks, and media assets in place
 * while preserving highlights, notes, flashcards, bookmarks, and reading logs.
 */
export async function replaceDocumentContent(
  docId: string,
  params: ReplaceDocumentInput,
  parsed: ParsedDocument
) {
  const db = getDb();
  const sqlite = getSqlite();
  const existing = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, docId))
    .get();
  if (!existing) throw new Error("Document not found");

  const rag = parseRagSettings(resolveSetting("ragSettings").value);
  if (parsed.sections.length && parsed.chunks.length) {
    parsed = {
      ...parsed,
      chunks: chunkSections(parsed.sections, rag.chunkSizeChars, rag.chunkOverlapChars),
    };
  }
  parsed = bindMediaPlaceholders(parsed, docId);

  const safeExt = params.fileType || parsed.fileType;
  const storedFileName = `${docId}.${safeExt}`;
  const absoluteFilePath = path.join(getUploadsDir(), storedFileName);
  const mediaDirPath = path.join(getUploadsDir(), `${docId}_media`);

  fs.writeFileSync(absoluteFilePath, params.buffer);
  if (parsed.extractedMedia && parsed.extractedMedia.length > 0) {
    fs.rmSync(mediaDirPath, { recursive: true, force: true });
    fs.mkdirSync(mediaDirPath, { recursive: true });
    for (const asset of parsed.extractedMedia) {
      const safeBase = path.basename(asset.relativePath);
      if (!safeBase || safeBase === "." || safeBase === "..") continue;
      fs.writeFileSync(path.join(mediaDirPath, safeBase), asset.buffer);
    }
  }

  const now = Date.now();
  const clampedUnit = Math.min(
    Math.max(1, existing.currentUnit),
    Math.max(1, parsed.totalUnits)
  );
  const mergedTags = params.tags?.length
    ? Array.from(
        new Set([...(JSON.parse(existing.tagsJson || "[]") as string[]), ...params.tags])
      )
    : undefined;

  const updateTx = sqlite.transaction(() => {
    db.update(schema.documents)
      .set({
        title: parsed.title,
        author: parsed.author || existing.author,
        fileType: parsed.fileType,
        fileName: params.fileName,
        filePath: storedFileName,
        fileSize: params.buffer.length,
        sourceUrl: params.sourceUrl || existing.sourceUrl,
        totalUnits: parsed.totalUnits,
        currentUnit: clampedUnit,
        tocJson: JSON.stringify(parsed.toc),
        mediaMetaJson: parsed.mediaMeta
          ? JSON.stringify(parsed.mediaMeta)
          : existing.mediaMetaJson,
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
        ...(mergedTags ? { tagsJson: JSON.stringify(mergedTags) } : {}),
        ...(params.folder ? { folder: params.folder } : {}),
        lastOpenedAt: now,
      })
      .where(eq(schema.documents.id, docId))
      .run();

    db.delete(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, docId))
      .run();
    deleteVecChunksForDocument(sqlite, docId);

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

  updateTx();

  const embedProvider = resolveAiTaskRuntime("embedding", { documentId: docId }).config;
  if (rag.autoEmbedOnUpload && embedProvider && parsed.chunks.length > 0) {
    await reindexDocumentEmbeddings(docId, { missingOnly: true }).catch(() => undefined);
  }

  return {
    id: docId,
    title: parsed.title,
    fileType: parsed.fileType,
    totalUnits: parsed.totalUnits,
    chunkCount: parsed.chunks.length,
    updated: true,
    previousUnits: existing.totalUnits,
  };
}
