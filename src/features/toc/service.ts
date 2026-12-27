import type { LanguageModel } from "ai";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { safeJsonParse } from "@/lib/utils";
import type {
  RenderedSection,
  SupportedFileType,
  TocItem,
  TocSource,
} from "@/lib/adapters/types";
import {
  persistTocAndSyncChunkHeadings,
  redetectAiToc,
  redetectAlgorithmToc,
} from "./serviceHelpers";

export async function redetectDocumentToc(params: {
  documentId: string;
  mode: "algorithm" | "ai";
  locale?: "vi" | "en";
  modelOverride?: LanguageModel;
  abortSignal?: AbortSignal;
}): Promise<{ toc: TocItem[]; source: TocSource; updatedChunks: number }> {
  const db = getDb();
  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, params.documentId))
    .get();

  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const fileType = doc.fileType as SupportedFileType;
  const totalUnits = Math.max(1, doc.totalUnits);
  const existingSections = safeJsonParse<RenderedSection[]>(doc.renderedJson, []);
  const chunks = db
    .select({
      unitIndex: schema.documentChunks.unitIndex,
      unitLabel: schema.documentChunks.unitLabel,
      heading: schema.documentChunks.heading,
      content: schema.documentChunks.content,
    })
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, doc.id))
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  if (params.mode === "algorithm") {
    return redetectAlgorithmToc({
      doc,
      fileType,
      totalUnits,
      existingSections,
      chunks,
      locale: params.locale,
    });
  }

  return redetectAiToc({
    doc,
    documentId: params.documentId,
    fileType,
    totalUnits,
    existingSections,
    chunks,
    locale: params.locale,
    modelOverride: params.modelOverride,
    abortSignal: params.abortSignal,
  });
}

export function updateDocumentToc(
  documentId: string,
  toc: TocItem[],
  locale?: "vi" | "en"
): { toc: TocItem[]; updatedChunks: number } {
  const db = getDb();
  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, documentId))
    .get();

  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const tagged = toc.map((item, idx) => ({
    ...item,
    id: item.id?.trim() || `manual-toc-${idx + 1}`,
    source: "manual" as TocSource,
  }));

  return persistTocAndSyncChunkHeadings(
    doc.id,
    Math.max(1, doc.totalUnits),
    tagged,
    locale
  );
}
