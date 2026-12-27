import { and, asc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import type { TocItem } from "@/lib/adapters/types";
import { slugifyConcept } from "./learner-model";
import type { extractedUnitConceptsAiSchema } from "./schemas";
import type { z } from "zod";

type ExtractedAiPayload = z.infer<typeof extractedUnitConceptsAiSchema>;

interface TocCandidate {
  title: string;
  unitIndex: number;
  unitLabel: string;
  quote: string;
}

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

export function buildTocFallbackCandidates(
  documentId: string,
  docTitle: string,
  tocJson: string | null,
  unitIndex?: number
): TocCandidate[] {
  const db = getDb();
  const tocItems = flattenToc(safeJsonParse<TocItem[]>(tocJson, []));
  const chunks = db
    .select({
      unitIndex: schema.documentChunks.unitIndex,
      unitLabel: schema.documentChunks.unitLabel,
      heading: schema.documentChunks.heading,
      content: schema.documentChunks.content,
    })
    .from(schema.documentChunks)
    .where(
      unitIndex
        ? and(
            eq(schema.documentChunks.documentId, documentId),
            eq(schema.documentChunks.unitIndex, unitIndex)
          )
        : eq(schema.documentChunks.documentId, documentId)
    )
    .orderBy(asc(schema.documentChunks.unitIndex), asc(schema.documentChunks.chunkIndex))
    .all();

  const firstChunkByUnit = new Map<
    number,
    { unitLabel: string; heading: string; content: string }
  >();
  for (const ch of chunks) {
    if (!firstChunkByUnit.has(ch.unitIndex)) {
      firstChunkByUnit.set(ch.unitIndex, {
        unitLabel: ch.unitLabel,
        heading: ch.heading,
        content: ch.content,
      });
    }
  }

  const candidates: TocCandidate[] = [];
  for (const item of tocItems) {
    if (unitIndex && item.unitIndex !== unitIndex) continue;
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
      const heading =
        (ch.heading || "").trim() || `${docTitle} (${ch.unitLabel || `#${uIdx}`})`;
      candidates.push({
        title: heading.slice(0, 140),
        unitIndex: uIdx,
        unitLabel: ch.unitLabel || `#${uIdx}`,
        quote: ch.content.trim().slice(0, 220),
      });
    }
  }

  if (candidates.length === 0) {
    const target = unitIndex ?? 1;
    candidates.push({
      title: docTitle.slice(0, 140),
      unitIndex: target,
      unitLabel: `#${target}`,
      quote: "",
    });
  }

  return candidates;
}

function verifyQuoteAgainstContent(
  rawQuote: string | undefined,
  unitContent: string,
  normalizedContent: string
): string {
  const trimmed = (rawQuote || "").trim();
  const fragment = trimmed.slice(0, Math.min(24, trimmed.length)).toLowerCase();
  if (trimmed.length >= 8 && normalizedContent.includes(fragment)) {
    return trimmed;
  }
  return unitContent.slice(0, 180);
}

export function persistExtractedConceptsAndEdges(opts: {
  documentId: string;
  courseId?: string;
  targetUnit: number;
  unitLabel: string;
  unitContent: string;
  extracted: ExtractedAiPayload;
}): void {
  const db = getDb();
  const sqlite = getSqlite();
  const now = Date.now();
  const normalizedContent = opts.unitContent.toLowerCase();

  const existingForUnit = db
    .select()
    .from(schema.concepts)
    .where(
      and(
        eq(schema.concepts.documentId, opts.documentId),
        eq(schema.concepts.unitIndex, opts.targetUnit)
      )
    )
    .all();
  const existingBySlug = new Map(existingForUnit.map((c) => [c.slug, c]));
  const createdIdsByTitle = new Map<string, string>();

  const tx = sqlite.transaction(() => {
    for (const item of opts.extracted.concepts) {
      const slug = slugifyConcept(item.title) || createId("slug");
      const verifiedQuote = verifyQuoteAgainstContent(
        item.sourceQuote,
        opts.unitContent,
        normalizedContent
      );
      const existingRow = existingBySlug.get(slug);
      if (existingRow) {
        db.update(schema.concepts)
          .set({
            title: item.title,
            shortDefinition: item.shortDefinition,
            sourceQuote: verifiedQuote,
            extractionSource: "lazy_ai",
            importanceWeight: item.importanceWeight,
            courseId: opts.courseId ?? existingRow.courseId,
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
            documentId: opts.documentId,
            courseId: opts.courseId ?? null,
            slug,
            title: item.title,
            shortDefinition: item.shortDefinition,
            unitIndex: opts.targetUnit,
            unitLabel: opts.unitLabel,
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

    for (const edge of opts.extracted.edges) {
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
}
