import { resolveAiTaskRuntime } from "@/features/settings/server";
import { and, asc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import type { TocItem } from "@/lib/adapters/types";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import { ApiError } from "@/shared/api/route-handler";
import { slugifyConcept } from "./learner-model";
import { buildConceptExtractionPrompts } from "./prompts";
import {
  extractedUnitConceptsAiSchema,
  extractConceptsRequestSchema,
  type ConceptItem,
  type ExtractConceptsRequest,
} from "./schemas";
import { linkCourseConcepts, serializeConceptRow } from "./graph-service";

function flattenToc(items: TocItem[]) {
  const out: Array<{ title: string; unitIndex: number }> = [];
  for (const item of items) {
    const clean = (item.title || "").trim();
    if (clean.length >= 2) {
      out.push({ title: clean, unitIndex: Math.max(1, item.unitIndex || 1) });
    }
  }
  return out;
}

/**
 * Layer 0 (Instant, 0 tokens, Offline-first):
 * Seeds concept nodes from document TOC or chunk headings so learners can track
 * mastery and build study sessions even without configuring an AI provider.
 */
export function ensureTocFallbackConcepts(
  documentId: string,
  opts?: { unitIndex?: number; courseId?: string }
): ConceptItem[] {
  const db = getDb();
  const sqlite = getSqlite();

  const doc = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      totalUnits: schema.documents.totalUnits,
      tocJson: schema.documents.tocJson,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, documentId))
    .get();
  if (!doc) throw new ApiError(404, "Document not found");

  const existing = db
    .select()
    .from(schema.concepts)
    .where(
      opts?.unitIndex
        ? and(
            eq(schema.concepts.documentId, documentId),
            eq(schema.concepts.unitIndex, opts.unitIndex)
          )
        : eq(schema.concepts.documentId, documentId)
    )
    .all();

  const existingSlugs = new Set(existing.map((c) => `${c.unitIndex}:${c.slug}`));

  const tocItems = flattenToc(safeJsonParse<TocItem[]>(doc.tocJson, []));
  const chunks = db
    .select({
      unitIndex: schema.documentChunks.unitIndex,
      unitLabel: schema.documentChunks.unitLabel,
      heading: schema.documentChunks.heading,
      content: schema.documentChunks.content,
    })
    .from(schema.documentChunks)
    .where(
      opts?.unitIndex
        ? and(
            eq(schema.documentChunks.documentId, documentId),
            eq(schema.documentChunks.unitIndex, opts.unitIndex)
          )
        : eq(schema.documentChunks.documentId, documentId)
    )
    .orderBy(asc(schema.documentChunks.unitIndex), asc(schema.documentChunks.chunkIndex))
    .all();

  const firstChunkByUnit = new Map<number, { unitLabel: string; heading: string; content: string }>();
  for (const ch of chunks) {
    if (!firstChunkByUnit.has(ch.unitIndex)) {
      firstChunkByUnit.set(ch.unitIndex, {
        unitLabel: ch.unitLabel,
        heading: ch.heading,
        content: ch.content,
      });
    }
  }

  const candidates: Array<{
    title: string;
    unitIndex: number;
    unitLabel: string;
    quote: string;
  }> = [];

  for (const item of tocItems) {
    if (opts?.unitIndex && item.unitIndex !== opts.unitIndex) continue;
    const ch = firstChunkByUnit.get(item.unitIndex);
    candidates.push({
      title: item.title.slice(0, 140),
      unitIndex: item.unitIndex,
      unitLabel: ch?.unitLabel || `#${item.unitIndex}`,
      quote: (ch?.content || "").trim().slice(0, 220),
    });
  }

  if (candidates.length === 0) {
    for (const [uIdx, ch] of firstChunkByUnit.entries()) {
      const heading = (ch.heading || "").trim() || `${doc.title} (${ch.unitLabel || `#${uIdx}`})`;
      candidates.push({
        title: heading.slice(0, 140),
        unitIndex: uIdx,
        unitLabel: ch.unitLabel || `#${uIdx}`,
        quote: ch.content.trim().slice(0, 220),
      });
    }
  }

  if (candidates.length === 0) {
    const unitIndex = opts?.unitIndex ?? 1;
    candidates.push({
      title: doc.title.slice(0, 140),
      unitIndex,
      unitLabel: `#${unitIndex}`,
      quote: "",
    });
  }

  const now = Date.now();
  const tx = sqlite.transaction(() => {
    for (const c of candidates.slice(0, 30)) {
      const slug = slugifyConcept(c.title) || createId("slug");
      const key = `${c.unitIndex}:${slug}`;
      if (existingSlugs.has(key)) continue;
      existingSlugs.add(key);
      db.insert(schema.concepts)
        .values({
          id: createId("cnc"),
          documentId,
          courseId: opts?.courseId ?? null,
          slug,
          title: c.title,
          shortDefinition: "",
          unitIndex: c.unitIndex,
          unitLabel: c.unitLabel,
          sourceQuote: c.quote,
          extractionSource: "toc_fallback",
          createdAt: now,
          updatedAt: now,
        })
        .run();
    }
  });
  tx();

  const updatedRows = db
    .select()
    .from(schema.concepts)
    .where(
      opts?.unitIndex
        ? and(
            eq(schema.concepts.documentId, documentId),
            eq(schema.concepts.unitIndex, opts.unitIndex)
          )
        : eq(schema.concepts.documentId, documentId)
    )
    .orderBy(asc(schema.concepts.unitIndex))
    .all();

  return updatedRows.map((r) => serializeConceptRow(r, { documentTitle: doc.title }));
}

/**
 * Layer 1 (Lazy Unit-Level AI Extraction with Permanent Cache + Offline Fallback):
 * - If `lazy_ai` concepts already exist for `(documentId, unitIndex)` and `!force`, returns cached concepts (0 tokens).
 * - If `mode === "toc_fallback"` or no AI provider is configured, falls back cleanly to `ensureTocFallbackConcepts`.
 */
export async function extractUnitConcepts(raw: ExtractConceptsRequest): Promise<{
  concepts: ConceptItem[];
  source: "cache" | "lazy_ai" | "toc_fallback";
  linkedCount?: number;
}> {
  const parsed = extractConceptsRequestSchema.parse(raw);
  const db = getDb();
  const sqlite = getSqlite();

  const doc = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      totalUnits: schema.documents.totalUnits,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();
  if (!doc) throw new ApiError(404, "Document not found");

  const unitIndex = parsed.unitIndex
    ? Math.min(Math.max(1, parsed.unitIndex), Math.max(1, doc.totalUnits))
    : undefined;

  if (parsed.mode === "toc_fallback") {
    const concepts = ensureTocFallbackConcepts(parsed.documentId, {
      unitIndex,
      courseId: parsed.courseId,
    });
    const linkedCount = parsed.courseId
      ? linkCourseConcepts(parsed.courseId).linkedCount
      : undefined;
    return { concepts, source: "toc_fallback", linkedCount };
  }

  const targetUnit = unitIndex ?? 1;
  const cachedAiRows = db
    .select()
    .from(schema.concepts)
    .where(
      and(
        eq(schema.concepts.documentId, parsed.documentId),
        eq(schema.concepts.unitIndex, targetUnit),
        eq(schema.concepts.extractionSource, "lazy_ai")
      )
    )
    .all();

  if (cachedAiRows.length > 0 && !parsed.force) {
    return {
      concepts: cachedAiRows.map((r) => serializeConceptRow(r, { documentTitle: doc.title })),
      source: "cache",
    };
  }

  const aiTask = resolveAiTaskRuntime("flashcards", {
    documentId: parsed.documentId,
    courseId: parsed.courseId,
    locale: parsed.locale,
    explicitProviderId: parsed.providerId,
  });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    const concepts = ensureTocFallbackConcepts(parsed.documentId, {
      unitIndex: targetUnit,
      courseId: parsed.courseId,
    });
    return { concepts, source: "toc_fallback" };
  }

  const unitChunks = db
    .select({
      unitLabel: schema.documentChunks.unitLabel,
      content: schema.documentChunks.content,
    })
    .from(schema.documentChunks)
    .where(
      and(
        eq(schema.documentChunks.documentId, parsed.documentId),
        eq(schema.documentChunks.unitIndex, targetUnit)
      )
    )
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  const unitContent = unitChunks.map((c) => c.content).join("\n\n").trim();
  if (unitContent.length < 30) {
    const concepts = ensureTocFallbackConcepts(parsed.documentId, {
      unitIndex: targetUnit,
      courseId: parsed.courseId,
    });
    return { concepts, source: "toc_fallback" };
  }

  const unitLabel = unitChunks[0]?.unitLabel || `#${targetUnit}`;
  const { system, prompt } = buildConceptExtractionPrompts({
    locale: parsed.locale,
    docTitle: doc.title,
    unitIndex: targetUnit,
    unitLabel,
    unitContent,
  });

  const model = createLanguageModelFromConfig(providerCfg);
  const { data: extracted } = await generateStructuredJson({
    model,
    providerType: providerCfg.providerType,
    providerConfig: providerCfg,
    system,
    prompt,
    schema: extractedUnitConceptsAiSchema,
    temperature: 0.2,
    maxOutputTokens: 1600,
  });

  const now = Date.now();
  const normalizedContent = unitContent.toLowerCase();
  const existingForUnit = db
    .select()
    .from(schema.concepts)
    .where(
      and(
        eq(schema.concepts.documentId, parsed.documentId),
        eq(schema.concepts.unitIndex, targetUnit)
      )
    )
    .all();
  const existingBySlug = new Map(existingForUnit.map((c) => [c.slug, c]));

  const createdIdsByTitle = new Map<string, string>();

  const tx = sqlite.transaction(() => {
    for (const item of extracted.concepts) {
      const slug = slugifyConcept(item.title) || createId("slug");
      const rawQuote = (item.sourceQuote || "").trim();
      // Keep sourceQuote only if at least a 12-char fragment appears in unitContent (anti-hallucination)
      const verifiedQuote =
        rawQuote.length >= 8 &&
        normalizedContent.includes(rawQuote.slice(0, Math.min(24, rawQuote.length)).toLowerCase())
          ? rawQuote
          : unitContent.slice(0, 180);

      const existingRow = existingBySlug.get(slug);
      if (existingRow) {
        db.update(schema.concepts)
          .set({
            title: item.title,
            shortDefinition: item.shortDefinition,
            sourceQuote: verifiedQuote,
            extractionSource: "lazy_ai",
            importanceWeight: item.importanceWeight,
            courseId: parsed.courseId ?? existingRow.courseId,
            updatedAt: now,
          })
          .where(eq(schema.concepts.id, existingRow.id))
          .run();
        createdIdsByTitle.set(slug, existingRow.id);
      } else {
        const id = createId("cnc");
        db.insert(schema.concepts)
          .values({
            id,
            documentId: parsed.documentId,
            courseId: parsed.courseId ?? null,
            slug,
            title: item.title,
            shortDefinition: item.shortDefinition,
            unitIndex: targetUnit,
            unitLabel,
            sourceQuote: verifiedQuote,
            extractionSource: "lazy_ai",
            importanceWeight: item.importanceWeight,
            createdAt: now,
            updatedAt: now,
          })
          .run();
        createdIdsByTitle.set(slug, id);
      }
    }

    for (const edge of extracted.edges) {
      const srcId = createdIdsByTitle.get(slugifyConcept(edge.sourceTitle));
      const dstId = createdIdsByTitle.get(slugifyConcept(edge.targetTitle));
      if (!srcId || !dstId || srcId === dstId) continue;
      const dup = db
        .select({ id: schema.conceptEdges.id })
        .from(schema.conceptEdges)
        .where(
          and(
            eq(schema.conceptEdges.sourceConceptId, srcId),
            eq(schema.conceptEdges.targetConceptId, dstId),
            eq(schema.conceptEdges.relationType, edge.relationType)
          )
        )
        .get();
      if (dup) continue;
      db.insert(schema.conceptEdges)
        .values({
          id: createId("cedge"),
          sourceConceptId: srcId,
          targetConceptId: dstId,
          relationType: edge.relationType,
          rationale: edge.rationale,
          createdAt: now,
        })
        .run();
    }
  });
  tx();

  const linkedCount = parsed.courseId
    ? linkCourseConcepts(parsed.courseId).linkedCount
    : undefined;

  const finalRows = db
    .select()
    .from(schema.concepts)
    .where(
      and(
        eq(schema.concepts.documentId, parsed.documentId),
        eq(schema.concepts.unitIndex, targetUnit)
      )
    )
    .all();

  return {
    concepts: finalRows.map((r) => serializeConceptRow(r, { documentTitle: doc.title })),
    source: "lazy_ai",
    linkedCount,
  };
}
