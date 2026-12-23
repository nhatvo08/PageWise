import { resolveAiTaskRuntime } from "@/features/settings/server";
import fs from "fs";
import type { LanguageModel } from "ai";
import { asc, eq } from "drizzle-orm";
import { getDb, getSqlite, resolveUploadFilePath, schema } from "@/db";
import { deleteVecChunksByIds } from "@/db/vec";
import { ApiError } from "@/shared/api/route-handler";
import { safeJsonParse } from "@/lib/utils";
import { parseDocumentBuffer } from "@/lib/adapters";
import {
  buildActiveHeadingPaths,
  cleanHeadingTitle,
  matchHeadingPattern,
  normalizeTocLevels,
} from "@/lib/adapters/section-detector";
import type {
  RenderedSection,
  SupportedFileType,
  TocItem,
  TocSource,
} from "@/lib/adapters/types";
import {
  createLanguageModelFromConfig,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  buildAiTocPrompts,
  buildDocumentOutlineDigest,
  type UnitDigestEntry,
} from "./prompts";
import { aiTocResponseSchema } from "./schemas";

function normalizeMatchKey(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Safely maps newly detected TOC entries onto existing document units (1..existingTotalUnits)
 * so re-detection NEVER shifts unitIndex of saved highlights, notes, or flashcards.
 */
function remapTocToExistingUnits(
  detectedToc: TocItem[],
  existingTotalUnits: number,
  existingSections: RenderedSection[],
  chunkTextByUnit: Map<number, string>
): TocItem[] {
  if (detectedToc.length === 0) return [];

  const unitHaystacks = new Map<number, string>();
  for (let u = 1; u <= existingTotalUnits; u++) {
    const sec = existingSections.find((s) => s.unitIndex === u);
    const raw = [
      sec?.heading || "",
      sec?.plainText || "",
      (sec?.content || "").replace(/<[^>]+>/g, " "),
      chunkTextByUnit.get(u) || "",
    ].join(" ");
    unitHaystacks.set(u, normalizeMatchKey(raw));
  }

  let lastMappedUnit = 1;
  const remapped: TocItem[] = [];

  for (const item of detectedToc) {
    const needle = normalizeMatchKey(item.anchor || item.title);
    let targetUnit = Math.min(existingTotalUnits, Math.max(1, item.unitIndex));

    if (needle.length >= 3) {
      // Search forward from lastMappedUnit first (respects document order), then full scan
      let foundUnit = -1;
      for (let u = lastMappedUnit; u <= existingTotalUnits; u++) {
        if (unitHaystacks.get(u)?.includes(needle)) {
          foundUnit = u;
          break;
        }
      }
      if (foundUnit === -1) {
        const shortNeedle = needle.split(" ").slice(0, 5).join(" ");
        if (shortNeedle.length >= 4) {
          for (let u = 1; u <= existingTotalUnits; u++) {
            if (unitHaystacks.get(u)?.includes(shortNeedle)) {
              foundUnit = u;
              break;
            }
          }
        }
      }
      if (foundUnit !== -1) {
        targetUnit = foundUnit;
        lastMappedUnit = foundUnit;
      }
    }

    remapped.push({
      ...item,
      id: `toc-${remapped.length + 1}`,
      unitIndex: targetUnit,
      anchor: item.anchor || item.title.slice(0, 100),
    });
  }

  return normalizeTocLevels(remapped);
}

/**
 * Persists normalized TOC to `documents.tocJson` and refreshes `document_chunks.heading`
 * with hierarchical active heading paths for improved FTS5/Vector search & AI Studio context.
 */
function persistTocAndSyncChunkHeadings(
  documentId: string,
  totalUnits: number,
  toc: TocItem[],
  locale?: "vi" | "en"
): { toc: TocItem[]; updatedChunks: number } {
  const db = getDb();
  const sqlite = getSqlite();
  const seenIds = new Set<string>();
  const fallbackPrefix = locale === "en" ? "Section" : "Mục";
  const normalized = normalizeTocLevels(
    toc.map((item, idx) => {
      const baseId = item.id?.trim() || `toc-${idx + 1}`;
      let uniqueId = baseId;
      let suffix = 2;
      while (seenIds.has(uniqueId)) {
        uniqueId = `${baseId}-${suffix++}`;
      }
      seenIds.add(uniqueId);
      const clampedUnit = Math.min(
        Math.max(1, totalUnits),
        Math.max(1, item.unitIndex)
      );
      return {
        id: uniqueId,
        title:
          cleanHeadingTitle(item.title).slice(0, 180) ||
          `${fallbackPrefix} ${clampedUnit}`,
        unitIndex: clampedUnit,
        level: Math.min(4, Math.max(1, item.level)),
        source: item.source,
        ...(item.anchor ? { anchor: item.anchor.slice(0, 140) } : {}),
      };
    })
  );

  const headingPaths = buildActiveHeadingPaths(totalUnits, normalized);
  let updatedChunks = 0;

  const syncTx = sqlite.transaction(() => {
    db.update(schema.documents)
      .set({ tocJson: JSON.stringify(normalized) })
      .where(eq(schema.documents.id, documentId))
      .run();

    const chunks = db
      .select({
        id: schema.documentChunks.id,
        unitIndex: schema.documentChunks.unitIndex,
        heading: schema.documentChunks.heading,
      })
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, documentId))
      .all();

    const staleChunkIds: number[] = [];
    for (const ch of chunks) {
      const nextHeading = headingPaths.get(ch.unitIndex) ?? "";
      if (nextHeading !== ch.heading) {
        db.update(schema.documentChunks)
          .set({ heading: nextHeading, embeddingStale: 1 })
          .where(eq(schema.documentChunks.id, ch.id))
          .run();
        staleChunkIds.push(ch.id);
        updatedChunks++;
      }
    }

    if (staleChunkIds.length > 0) {
      deleteVecChunksByIds(sqlite, staleChunkIds);
    }
  });

  syncTx();
  return { toc: normalized, updatedChunks };
}

function collectDigestEntries(
  totalUnits: number,
  sections: RenderedSection[],
  chunks: Array<{ unitIndex: number; unitLabel: string; heading: string; content: string }>
): UnitDigestEntry[] {
  const sectionByUnit = new Map(sections.map((s) => [s.unitIndex, s]));
  const chunksByUnit = new Map<
    number,
    Array<{ unitLabel: string; heading: string; content: string }>
  >();

  for (const c of chunks) {
    const list = chunksByUnit.get(c.unitIndex);
    if (list) list.push(c);
    else chunksByUnit.set(c.unitIndex, [c]);
  }

  const entries: UnitDigestEntry[] = [];
  for (let u = 1; u <= totalUnits; u++) {
    const sec = sectionByUnit.get(u);
    const unitChunks = chunksByUnit.get(u) || [];
    const unitLabel = sec?.unitLabel || unitChunks[0]?.unitLabel || `#${u}`;
    const heading = sec?.heading || unitChunks[0]?.heading || "";

    const rawText =
      unitChunks.map((c) => c.content).join("\n") ||
      (sec?.content || "").replace(/<[^>]+>/g, "\n");
    const rawLines = rawText
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length >= 2);

    // Prioritize first 4 lines + any lines matching heading patterns or short standalone lines
    const picked: string[] = [];
    const seen = new Set<string>();
    const addLine = (l: string) => {
      const key = l.toLowerCase();
      if (!seen.has(key) && picked.length < 10) {
        seen.add(key);
        picked.push(l.slice(0, 120));
      }
    };

    if (heading) addLine(heading);
    for (const l of rawLines.slice(0, 4)) addLine(l);
    for (const l of rawLines.slice(4)) {
      if (picked.length >= 10) break;
      if (l.length <= 105 && matchHeadingPattern(l, { allowAllCaps: true }).matched) {
        addLine(l);
      }
    }

    entries.push({
      unitIndex: u,
      unitLabel,
      heading,
      sampleLines: picked,
    });
  }

  return entries;
}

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
    const filePath = resolveUploadFilePath(doc.filePath);
    if (!filePath || !fs.existsSync(filePath)) {
      throw new ApiError(404, "Original document file is no longer available on disk");
    }

    const buffer = fs.readFileSync(filePath);
    const parsed = await parseDocumentBuffer(
      buffer,
      doc.fileName,
      fileType,
      doc.sourceUrl || undefined
    );

    const chunkTextByUnit = new Map<number, string>();
    for (const c of chunks) {
      chunkTextByUnit.set(
        c.unitIndex,
        `${chunkTextByUnit.get(c.unitIndex) || ""} ${c.content}`
      );
    }

    const preserveDirectUnits =
      fileType === "pdf" ||
      fileType === "pptx" ||
      parsed.totalUnits === totalUnits;

    const safeToc = preserveDirectUnits
      ? parsed.toc
      : remapTocToExistingUnits(
          parsed.toc,
          totalUnits,
          existingSections,
          chunkTextByUnit
        );

    const result = persistTocAndSyncChunkHeadings(
      doc.id,
      totalUnits,
      safeToc,
      params.locale
    );
    const primarySource: TocSource = result.toc[0]?.source || "structure";
    return { ...result, source: primarySource };
  }

  // Layer 2: On-Demand AI Section Detection
  let model = params.modelOverride;
  let maxDepth=4;
  let repairModel: LanguageModel | undefined = params.modelOverride;
  let chatCfg: ResolvedProviderConfig | undefined;
  let chatProviderType:
    | "openai-compatible"
    | "openai"
    | "google"
    | "anthropic"
    | undefined;

  if (!model) {
    const aiTask = resolveAiTaskRuntime("tocExtraction", { documentId: params.documentId, locale: params.locale });
    const resolvedChatCfg = aiTask.config;
    maxDepth=Number(aiTask.taskParams.tocMaxDepth);
    if (!resolvedChatCfg) {
      throw new ApiError(
        400,
        params.locale === "en"
          ? "No AI provider configured. Please add one in Settings first."
          : "Chưa cấu hình nhà cung cấp AI. Vui lòng thiết lập trong Cài đặt trước.",
        "NO_AI_PROVIDER"
      );
    }
    chatCfg = resolvedChatCfg;
    chatProviderType = chatCfg.providerType;
    model = createLanguageModelFromConfig(chatCfg);
    const fastCfg = aiTask.repairConfig;
    repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;
  }

  const digestEntries = collectDigestEntries(totalUnits, existingSections, chunks);
  const digest = buildDocumentOutlineDigest(digestEntries);

  if (!digest.trim()) {
    throw new ApiError(
      400,
      params.locale === "en"
        ? "Document has no extractable text for AI outline analysis."
        : "Tài liệu không có nội dung văn bản để AI phân tích mục lục."
    );
  }

  const { system, prompt } = buildAiTocPrompts({
    title: doc.title,
    fileType,
    totalUnits,
    digest,
    locale: params.locale,
  });

  const aiResult = await generateStructuredJson({
    model,
    repairModel,
    providerType: chatProviderType,
    providerConfig: chatCfg,
    abortSignal: params.abortSignal,
    system,
    prompt,
    schema: aiTocResponseSchema,
    expectedType: "object",
    temperature: 0.2,
    maxOutputTokens: 2800,
  });

  const aiToc: TocItem[] = aiResult.data.items.map((item, idx) => ({
    id: `ai-toc-${idx + 1}`,
    title: cleanHeadingTitle(item.title),
    unitIndex: Math.min(totalUnits, Math.max(1, item.unitIndex)),
    level: Math.min(maxDepth, Math.max(1, item.level)),
    source: "ai",
    ...(fileType !== "pdf" && fileType !== "pptx"
      ? { anchor: cleanHeadingTitle(item.title).slice(0, 100) }
      : {}),
  }));

  if (aiToc.length === 0) {
    throw new ApiError(
      422,
      params.locale === "en"
        ? "AI could not identify any sections in this document."
        : "AI không nhận diện được mục nào trong tài liệu này."
    );
  }

  const persisted = persistTocAndSyncChunkHeadings(
    doc.id,
    totalUnits,
    aiToc,
    params.locale
  );
  return { ...persisted, source: "ai" };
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
