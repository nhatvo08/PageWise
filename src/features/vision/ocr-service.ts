import { resolveAiTaskRuntime } from "@/features/settings/server";
import { parseRagSettings, resolveSetting } from "@/features/settings/server";
import { generateText } from "ai";
import { and, asc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { deleteVecChunksByIds } from "@/db/vec";
import { chunkSections, normalizeWhitespace } from "@/lib/adapters/types";
import {
  applyModelSystemPrefix,
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
  getEffectiveTimeoutMs,
  supportsVisionModel,
} from "@/lib/ai/provider-factory";
import { reindexDocumentEmbeddings } from "@/lib/ai/retrieval";
import { stripReasoningAndOuterFence } from "@/lib/ai/structured";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import { combineAbortSignals } from "@/lib/ai/abort";
import { safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type { PdfPageOcrRequestInput } from "./schemas";

export interface OcrPersistResult {
  unitIndex: number;
  extractedChars: number;
  chunksCreated: number;
  ocrStatus: "none" | "needed" | "done";
  remainingScannedPages: number[];
}

/**
 * Replaces the indexed chunks for a single document unit/page with OCR-extracted text,
 * keeping FTS5 triggers, vector index cleanup, and `scanned_pages_json` fully synchronized.
 */
export function persistOcrPageText(params: {
  documentId: string;
  unitIndex: number;
  unitLabel?: string;
  extractedText: string;
  locale?: "vi" | "en";
}): OcrPersistResult {
  const db = getDb();
  const sqlite = getSqlite();

  const doc = db
    .select({
      id: schema.documents.id,
      totalUnits: schema.documents.totalUnits,
      scannedPagesJson: schema.documents.scannedPagesJson,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, params.documentId))
    .get();

  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  if (
    !Number.isInteger(params.unitIndex) ||
    params.unitIndex < 1 ||
    params.unitIndex > doc.totalUnits
  ) {
    throw new ApiError(400, "Page index out of range");
  }

  const unitIndex = params.unitIndex;
  const unitLabel =
    params.unitLabel?.trim() ||
    (params.locale === "en" ? `Page ${unitIndex}` : `Trang ${unitIndex}`);
  const normalizedText = normalizeWhitespace(
    stripReasoningAndOuterFence(params.extractedText || "")
  );
  if (!normalizedText) {
    throw new ApiError(
      422,
      params.locale === "en"
        ? "OCR returned no readable text for this page."
        : "OCR không trích xuất được văn bản nào từ trang này."
    );
  }
  const firstLine = normalizedText.split("\n")[0]?.slice(0, 80) || "";

  const newChunks = chunkSections([
    {
      unitIndex,
      unitLabel,
      heading: firstLine,
      content: "",
      plainText: normalizedText,
    },
  ]);

  const existingScanned = safeJsonParse<number[]>(doc.scannedPagesJson, []);
  const remainingScannedPages = existingScanned.filter((p) => p !== unitIndex);
  const nextOcrStatus: "none" | "needed" | "done" =
    remainingScannedPages.length > 0 ? "needed" : "done";

  const tx = sqlite.transaction(() => {
    const oldRows = db
      .select({ id: schema.documentChunks.id })
      .from(schema.documentChunks)
      .where(
        and(
          eq(schema.documentChunks.documentId, doc.id),
          eq(schema.documentChunks.unitIndex, unitIndex)
        )
      )
      .all();

    if (oldRows.length > 0) {
      db.delete(schema.documentChunks)
        .where(
          and(
            eq(schema.documentChunks.documentId, doc.id),
            eq(schema.documentChunks.unitIndex, unitIndex)
          )
        )
        .run();
      deleteVecChunksByIds(
        sqlite,
        oldRows.map((r) => r.id)
      );
    }

    const maxIdxRow = sqlite
      .prepare(
        "SELECT COALESCE(MAX(chunk_index), -1) AS maxIdx FROM document_chunks WHERE document_id = ?"
      )
      .get(doc.id) as { maxIdx: number } | undefined;
    let nextChunkIdx = (maxIdxRow?.maxIdx ?? -1) + 1;

    for (const chunk of newChunks) {
      db.insert(schema.documentChunks)
        .values({
          documentId: doc.id,
          chunkIndex: nextChunkIdx++,
          unitIndex: chunk.unitIndex,
          unitLabel: chunk.unitLabel,
          heading: chunk.heading,
          content: chunk.content,
          embeddingStale: 1,
        })
        .run();
    }

    // OCR can fill a page after later pages already exist. Re-number chunk_index
    // by unit order so page 1's chunks do not appear after page 10 in retrieval,
    // TOC mapping, and neighbor expansion.
    const allChunks = db
      .select({
        id: schema.documentChunks.id,
        chunkIndex: schema.documentChunks.chunkIndex,
      })
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, doc.id))
      .orderBy(
        asc(schema.documentChunks.unitIndex),
        asc(schema.documentChunks.chunkIndex)
      )
      .all();
    const updateChunkIndex = sqlite.prepare(
      "UPDATE document_chunks SET chunk_index = ? WHERE id = ?"
    );
    for (let i = 0; i < allChunks.length; i++) {
      if (allChunks[i].chunkIndex !== i) {
        updateChunkIndex.run(i, allChunks[i].id);
      }
    }

    db.update(schema.documents)
      .set({
        ocrStatus: nextOcrStatus,
        scannedPagesJson: JSON.stringify(remainingScannedPages),
      })
      .where(eq(schema.documents.id, doc.id))
      .run();
  });

  tx();

  return {
    unitIndex,
    extractedChars: normalizedText.length,
    chunksCreated: newChunks.length,
    ocrStatus: nextOcrStatus,
    remainingScannedPages,
  };
}

/**
 * Runs on-demand OCR for a scanned PDF page using the user's configured Vision LLM.
 * No external OCR binaries or third-party servers required.
 */
export async function ocrPdfPageWithVision(
  documentId: string,
  parsed: PdfPageOcrRequestInput,
  abortSignal?: AbortSignal
): Promise<OcrPersistResult & { providerName: string; model: string }> {
  const image = parseAndValidateImageDataUrl(parsed.imageDataUrl, parsed.locale);

  const aiTask = resolveAiTaskRuntime("ocr", { documentId, locale: parsed.locale, explicitProviderId: parsed.providerId });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  if (
    !supportsVisionModel(providerCfg.providerType, providerCfg.model, providerCfg)
  ) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? `Model hiện tại (${providerCfg.name}: ${providerCfg.model}) chưa hỗ trợ Vision để OCR trang PDF. Hãy chọn model hỗ trợ Vision (Gemini 2.5, GPT-4o, Claude 3.5/4) trong Cài đặt.`
        : `Current model (${providerCfg.name}: ${providerCfg.model}) does not support Vision OCR. Please select a Vision-capable model (Gemini 2.5, GPT-4o, Claude 3.5/4) in Settings.`
    );
  }

  const db = getDb();
  const doc = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      totalUnits: schema.documents.totalUnits,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }
  if (
    !Number.isInteger(parsed.unitIndex) ||
    parsed.unitIndex < 1 ||
    parsed.unitIndex > doc.totalUnits
  ) {
    throw new ApiError(400, "Page index out of range");
  }

  const { ocrLanguage } = parseRagSettings(resolveSetting("ragSettings", { documentId }).value);
  const language = { auto: "", vi: "Vietnamese", en: "English", "vi+en": "Vietnamese and English" }[ocrLanguage];
  const prompt = `${language ? "Expected source language: " + language + ". " : ""}Transcribe ALL readable text from this PDF page image accurately into clean Markdown.
Rules:
- Preserve exact headings, bullet lists, paragraphs, and reading order (handle multi-column layouts column-by-column).
- Represent tables as Markdown tables.
- ${aiTask.taskParams.ocrPreserveLatex?"Represent mathematical/chemical formulas using LaTeX ($...$ or $$...$$).":"Transcribe formulas as plain text without LaTeX."}
- Preserve the original language of the page verbatim. Do NOT translate, summarize, or add commentary.
- If a page contains only a figure/diagram with minimal text, transcribe any labels/captions concisely.`;

  const model = createLanguageModelFromConfig(providerCfg);
  const ocrCallParams = buildGenerationCallParams(providerCfg, {
    temperature: 0.05,
  });
  const res = await generateText({
    maxRetries: 0,
    model,
    system: applyModelSystemPrefix(undefined, providerCfg),
    ...ocrCallParams,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 3072),
    abortSignal: combineAbortSignals(
      abortSignal,
      getEffectiveTimeoutMs(providerCfg, 45_000)
    ),
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image", image: image.buffer, mediaType: image.mediaType },
        ],
      },
    ],
  });

  const extractedText = stripReasoningAndOuterFence(res.text).trim();
  const persisted = persistOcrPageText({
    documentId: doc.id,
    unitIndex: parsed.unitIndex,
    unitLabel: parsed.unitLabel,
    extractedText,
    locale: parsed.locale,
  });

  // Trigger background embedding update for the newly OCR'd chunks if an embedding provider is active
  if (persisted.chunksCreated > 0 && resolveAiTaskRuntime("embedding", { documentId }).config) {
    await reindexDocumentEmbeddings(doc.id, { missingOnly: true }).catch((err) => {
      console.warn(
        "[PageWise OCR Re-embed]",
        err instanceof Error ? err.message : err
      );
    });
  }

  return {
    ...persisted,
    providerName: providerCfg.name,
    model: providerCfg.model,
  };
}
