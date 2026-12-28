import { and, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { createId, safeJsonParse } from "@/lib/utils";
import { extractTermAndDefinition } from "@/lib/learning/highlight-to-card";
import type { TocItem } from "@/lib/adapters/types";

export const CONCEPT_RELATION_TYPES = [
  "prerequisite",
  "confusable",
  "part_of",
  "transfers_to",
] as const;

export const createConceptEdgeSchema = z.object({
  sourceConceptId: z.string().min(1),
  targetConceptId: z.string().min(1),
  relationType: z.enum(CONCEPT_RELATION_TYPES),
  weight: z.number().min(0.1).max(3).optional().default(1.0),
  rationale: z.string().max(500).optional().default(""),
});

export type CreateConceptEdgeInput = z.input<typeof createConceptEdgeSchema>;

export interface DeterministicConceptCandidate {
  title: string;
  shortDefinition: string;
  unitIndex: number;
  unitLabel: string;
  sourceQuote: string;
  sourceKind: "highlight_definition" | "bold_term" | "toc_heading";
}

export function createConceptEdge(input: CreateConceptEdgeInput) {
  if (input.sourceConceptId === input.targetConceptId) {
    throw new ApiError(400, "A concept cannot link to itself");
  }

  const db = getDb();
  const [src, tgt] = [
    db
      .select({ id: schema.concepts.id })
      .from(schema.concepts)
      .where(eq(schema.concepts.id, input.sourceConceptId))
      .get(),
    db
      .select({ id: schema.concepts.id })
      .from(schema.concepts)
      .where(eq(schema.concepts.id, input.targetConceptId))
      .get(),
  ];

  if (!src || !tgt) {
    throw new ApiError(404, "Source or target concept not found");
  }

  const existing = db
    .select()
    .from(schema.conceptEdges)
    .where(
      and(
        eq(schema.conceptEdges.sourceConceptId, input.sourceConceptId),
        eq(schema.conceptEdges.targetConceptId, input.targetConceptId),
        eq(schema.conceptEdges.relationType, input.relationType)
      )
    )
    .get();

  if (existing) {
    const nextWeight = input.weight ?? existing.weight;
    const nextRationale = input.rationale ?? existing.rationale;
    if (nextRationale !== existing.rationale || nextWeight !== existing.weight) {
      db.update(schema.conceptEdges)
        .set({ rationale: nextRationale, weight: nextWeight })
        .where(eq(schema.conceptEdges.id, existing.id))
        .run();
      return { ...existing, rationale: nextRationale, weight: nextWeight };
    }
    return existing;
  }

  const edge = {
    id: createId("cedge"),
    sourceConceptId: input.sourceConceptId,
    targetConceptId: input.targetConceptId,
    relationType: input.relationType,
    weight: input.weight ?? 1.0,
    rationale: (input.rationale ?? "").trim(),
    createdAt: Date.now(),
  };

  db.insert(schema.conceptEdges).values(edge).run();
  return edge;
}

export function deleteConceptEdge(edgeId: string) {
  const db = getDb();
  const res = db
    .delete(schema.conceptEdges)
    .where(eq(schema.conceptEdges.id, edgeId))
    .run();
  if (!res.changes) {
    throw new ApiError(404, "Concept edge not found");
  }
  return { ok: true };
}

export function listConceptEdgesForDocument(documentId: string) {
  const db = getDb();
  const conceptRows = db
    .select({ id: schema.concepts.id, title: schema.concepts.title })
    .from(schema.concepts)
    .where(eq(schema.concepts.documentId, documentId))
    .all();

  if (conceptRows.length === 0) return [];
  const ids = conceptRows.map((c) => c.id);
  const titleById = new Map(conceptRows.map((c) => [c.id, c.title]));

  const edges = db
    .select()
    .from(schema.conceptEdges)
    .where(
      or(
        inArray(schema.conceptEdges.sourceConceptId, ids),
        inArray(schema.conceptEdges.targetConceptId, ids)
      )
    )
    .all();

  return edges.map((e) => ({
    ...e,
    sourceTitle: titleById.get(e.sourceConceptId) || e.sourceConceptId,
    targetTitle: titleById.get(e.targetConceptId) || e.targetConceptId,
  }));
}

/**
 * Deterministically scans blue highlights, definition patterns, repeated bold phrases,
 * and TOC headings to suggest concepts without calling any LLM.
 */
export function extractDeterministicConceptCandidates(
  documentId: string
): DeterministicConceptCandidate[] {
  const db = getDb();
  const doc = db
    .select({
      id: schema.documents.id,
      tocJson: schema.documents.tocJson,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const existingTitles = new Set(
    db
      .select({ title: schema.concepts.title })
      .from(schema.concepts)
      .where(eq(schema.concepts.documentId, documentId))
      .all()
      .map((c) => c.title.trim().toLowerCase())
  );

  const candidates: DeterministicConceptCandidate[] = [];
  const seen = new Set<string>(existingTitles);

  const pushCandidate = (cand: DeterministicConceptCandidate) => {
    const key = cand.title.trim().toLowerCase();
    if (!key || key.length < 2 || key.length > 80 || seen.has(key)) return;
    seen.add(key);
    candidates.push(cand);
  };

  // 1. Blue (definition) & purple (exam_focus) highlights
  const highlights = db
    .select()
    .from(schema.highlights)
    .where(eq(schema.highlights.documentId, documentId))
    .all();
  for (const h of highlights) {
    const ext = extractTermAndDefinition(h.selectedText, h.note);
    if (h.color === "blue" || ext.matchedPattern) {
      pushCandidate({
        title: ext.term,
        shortDefinition: ext.definition.slice(0, 320),
        unitIndex: h.unitIndex || 1,
        unitLabel: h.unitLabel || `Unit ${h.unitIndex || 1}`,
        sourceQuote: h.selectedText.slice(0, 300),
        sourceKind: "highlight_definition",
      });
    }
  }

  // 2. Repeated bold terms in document chunks
  const chunks = db
    .select({
      unitIndex: schema.documentChunks.unitIndex,
      unitLabel: schema.documentChunks.unitLabel,
      content: schema.documentChunks.content,
    })
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, documentId))
    .limit(40)
    .all();

  const boldCounts = new Map<
    string,
    { raw: string; count: number; unitIndex: number; unitLabel: string; snippet: string }
  >();
  const boldRe = /\*\*([^*]{3,56})\*\*/g;
  for (const ch of chunks) {
    let m: RegExpExecArray | null;
    while ((m = boldRe.exec(ch.content)) !== null) {
      const raw = m[1].trim();
      const key = raw.toLowerCase();
      const prev = boldCounts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        const start = Math.max(0, m.index - 40);
        const snippet = ch.content.slice(start, start + 220).replace(/\s+/g, " ").trim();
        boldCounts.set(key, {
          raw,
          count: 1,
          unitIndex: ch.unitIndex || 1,
          unitLabel: ch.unitLabel || `Unit ${ch.unitIndex || 1}`,
          snippet,
        });
      }
    }
  }

  const topBold = [...boldCounts.values()]
    .filter((b) => b.count >= 2 || b.raw.split(/\s+/).length <= 5)
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);
  for (const b of topBold) {
    pushCandidate({
      title: b.raw,
      shortDefinition: b.snippet,
      unitIndex: b.unitIndex,
      unitLabel: b.unitLabel,
      sourceQuote: b.snippet,
      sourceKind: "bold_term",
    });
  }

  // 3. TOC headings
  const toc = safeJsonParse<TocItem[]>(doc.tocJson, []);
  for (const item of toc.slice(0, 14)) {
    const cleanTitle = item.title.replace(/^\d+(\.\d+)*\.?\s+/, "").trim();
    if (cleanTitle.length < 3) continue;
    pushCandidate({
      title: cleanTitle,
      shortDefinition: "",
      unitIndex: item.unitIndex || 1,
      unitLabel: `Unit ${item.unitIndex || 1}`,
      sourceQuote: item.title,
      sourceKind: "toc_heading",
    });
  }

  return candidates.slice(0, 25);
}
