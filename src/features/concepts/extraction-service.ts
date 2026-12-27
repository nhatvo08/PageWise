import { resolveAiTaskRuntime } from "@/features/settings/server";
import { and, asc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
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
import {
  buildTocFallbackCandidates,
  persistExtractedConceptsAndEdges,
} from "./extraction-serviceHelpers";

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

  const unitScope = opts?.unitIndex
    ? and(
        eq(schema.concepts.documentId, documentId),
        eq(schema.concepts.unitIndex, opts.unitIndex)
      )
    : eq(schema.concepts.documentId, documentId);

  const existing = db.select().from(schema.concepts).where(unitScope).all();
  const existingSlugs = new Set(existing.map((c) => `${c.unitIndex}:${c.slug}`));
  const candidates = buildTocFallbackCandidates(
    documentId,
    doc.title,
    doc.tocJson,
    opts?.unitIndex
  );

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
    .where(unitScope)
    .orderBy(asc(schema.concepts.unitIndex))
    .all();

  return updatedRows.map((r) => serializeConceptRow(r, { documentTitle: doc.title }));
}

function loadUnitConceptsForDoc(documentId: string, docTitle: string, targetUnit: number) {
  const rows = getDb()
    .select()
    .from(schema.concepts)
    .where(
      and(
        eq(schema.concepts.documentId, documentId),
        eq(schema.concepts.unitIndex, targetUnit)
      )
    )
    .all();
  return rows.map((r) => serializeConceptRow(r, { documentTitle: docTitle }));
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

  const providerCfg = resolveAiTaskRuntime("flashcards", {
    documentId: parsed.documentId,
    courseId: parsed.courseId,
    locale: parsed.locale,
    explicitProviderId: parsed.providerId,
  }).config;
  if (!providerCfg) {
    return {
      concepts: ensureTocFallbackConcepts(parsed.documentId, {
        unitIndex: targetUnit,
        courseId: parsed.courseId,
      }),
      source: "toc_fallback",
    };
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
    return {
      concepts: ensureTocFallbackConcepts(parsed.documentId, {
        unitIndex: targetUnit,
        courseId: parsed.courseId,
      }),
      source: "toc_fallback",
    };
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

  persistExtractedConceptsAndEdges({
    documentId: parsed.documentId,
    courseId: parsed.courseId,
    targetUnit,
    unitLabel,
    unitContent,
    extracted,
  });

  const linkedCount = parsed.courseId
    ? linkCourseConcepts(parsed.courseId).linkedCount
    : undefined;

  return {
    concepts: loadUnitConceptsForDoc(parsed.documentId, doc.title, targetUnit),
    source: "lazy_ai",
    linkedCount,
  };
}
