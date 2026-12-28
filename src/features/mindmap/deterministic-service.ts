import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { createId, safeJsonParse } from "@/lib/utils";
import { sanitizeMermaidDiagram } from "@/lib/ai/structured";
import { getChunksForUnit } from "@/lib/ai/retrieval";
import { parseHighlightSemantics } from "@/contracts";
import { resolveSetting } from "@/features/settings/server";
import type { TocItem } from "@/lib/adapters/types";
import type {
  DeterministicSummaryInput,
  UpdateSummaryManualInput,
} from "./schemas";
import {
  buildDeterministicMarkdown,
  buildDeterministicMermaid,
} from "./deterministic-builders";

export function generateDeterministicSummary(input: DeterministicSummaryInput) {
  const db = getDb();
  const doc = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      tocJson: schema.documents.tocJson,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, input.documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const toc = safeJsonParse<TocItem[]>(doc.tocJson, []);
  const unitFilter = input.scope === "unit" ? input.unitIndex : null;
  const scopedToc =
    unitFilter !== null ? toc.filter((t) => t.unitIndex === unitFilter) : toc;

  const allConcepts = db
    .select()
    .from(schema.concepts)
    .where(eq(schema.concepts.documentId, doc.id))
    .orderBy(asc(schema.concepts.unitIndex))
    .all();
  const scopedConcepts =
    unitFilter !== null
      ? allConcepts.filter((c) => c.unitIndex === unitFilter)
      : allConcepts;

  const allHighlights = db
    .select()
    .from(schema.highlights)
    .where(eq(schema.highlights.documentId, doc.id))
    .orderBy(asc(schema.highlights.unitIndex), asc(schema.highlights.createdAt))
    .all();
  const scopedHighlights =
    unitFilter !== null
      ? allHighlights.filter((h) => h.unitIndex === unitFilter)
      : allHighlights;

  const chunkExcerpts =
    unitFilter !== null
      ? getChunksForUnit(doc.id, unitFilter)
          .slice(0, 4)
          .map((c) => ({
            unitIndex: c.unitIndex,
            unitLabel: c.unitLabel,
            content: c.content,
          }))
      : db
          .select({
            unitIndex: schema.documentChunks.unitIndex,
            unitLabel: schema.documentChunks.unitLabel,
            content: schema.documentChunks.content,
          })
          .from(schema.documentChunks)
          .where(eq(schema.documentChunks.documentId, doc.id))
          .orderBy(asc(schema.documentChunks.unitIndex))
          .limit(12)
          .all();

  const rawSemantics = resolveSetting("highlightSemanticsJson", {
    documentId: doc.id,
  }).value;
  const semantics = parseHighlightSemantics(rawSemantics);

  const mermaidCode = buildDeterministicMermaid({
    rootTitle: doc.title,
    toc: scopedToc,
    concepts: scopedConcepts,
    highlights: scopedHighlights,
    locale: input.locale,
  });

  const summaryMarkdown = buildDeterministicMarkdown({
    docTitle: doc.title,
    format: input.format,
    locale: input.locale,
    toc: scopedToc,
    concepts: scopedConcepts,
    highlights: scopedHighlights,
    chunkExcerpts,
    semantics,
  });

  const baseScopeKey =
    input.scope === "book" ? "book" : `unit-${input.unitIndex}`;
  const scopeKey = `${baseScopeKey}:${input.format}:${input.locale}:offline`;
  const unitWord = input.locale === "vi" ? "Mục" : "Unit";
  const scopeLabel =
    input.scope === "book"
      ? `${input.locale === "vi" ? "Toàn tài liệu (0-AI)" : "Whole Document (0-AI)"} · ${input.format}`
      : `${unitWord} ${input.unitIndex} (0-AI) · ${input.format}`;

  const now = Date.now();
  const existing = db
    .select()
    .from(schema.summaries)
    .where(
      and(
        eq(schema.summaries.documentId, doc.id),
        eq(schema.summaries.scopeKey, scopeKey)
      )
    )
    .get();

  if (existing) {
    db.update(schema.summaries)
      .set({
        scopeLabel,
        format: input.format,
        sourceType: "deterministic",
        summaryMarkdown,
        mermaidCode,
        updatedAt: now,
      })
      .where(eq(schema.summaries.id, existing.id))
      .run();
    return {
      status: 200,
      summary: {
        ...existing,
        scopeLabel,
        format: input.format,
        sourceType: "deterministic",
        summaryMarkdown,
        mermaidCode,
        updatedAt: now,
      },
    };
  }

  const record = {
    id: createId("sum"),
    documentId: doc.id,
    scopeKey,
    scopeLabel,
    format: input.format,
    sourceType: "deterministic",
    summaryMarkdown,
    mermaidCode,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(schema.summaries).values(record).run();
  return { status: 201, summary: record };
}

export function updateSummaryManually(input: UpdateSummaryManualInput) {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.summaries)
    .where(eq(schema.summaries.id, input.summaryId))
    .get();
  if (!existing) {
    throw new ApiError(404, "Summary not found");
  }

  const nextMarkdown =
    input.summaryMarkdown !== undefined
      ? input.summaryMarkdown
      : existing.summaryMarkdown;
  const nextMermaid =
    input.mermaidCode !== undefined
      ? sanitizeMermaidDiagram(input.mermaidCode, existing.scopeLabel)
      : existing.mermaidCode;
  const now = Date.now();
  const nextSource =
    existing.sourceType === "ai" || existing.sourceType === "ai_upgraded"
      ? existing.sourceType
      : "manual";

  db.update(schema.summaries)
    .set({
      summaryMarkdown: nextMarkdown,
      mermaidCode: nextMermaid,
      sourceType: nextSource,
      updatedAt: now,
    })
    .where(eq(schema.summaries.id, existing.id))
    .run();

  return {
    ...existing,
    summaryMarkdown: nextMarkdown,
    mermaidCode: nextMermaid,
    sourceType: nextSource,
    updatedAt: now,
  };
}
