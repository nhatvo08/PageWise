import { eq, ne, inArray } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { extractBestMatchingSnippet, hybridRetrieveAcrossDocs } from "@/lib/ai/retrieval";
import type { RelatedConceptHit } from "./schemas";
/**
 * Discovers related passages, notes, and flashcards in OTHER documents across the user's library,
 * prioritizing sibling documents that belong to the same Course(s).
 */
export async function findRelatedConceptsAcrossDocs(opts: {
  documentId: string;
  query: string;
  limit?: number;
}): Promise<RelatedConceptHit[]> {
  const { documentId, query, limit = 6 } = opts;
  if (!query.trim()) return [];

  const db = getDb();
  const sqlite = getSqlite();

  // 1. Identify peer documents in the same course(s)
  const myCourses = db
    .select({ courseId: schema.courseDocuments.courseId })
    .from(schema.courseDocuments)
    .where(eq(schema.courseDocuments.documentId, documentId))
    .all()
    .map((r) => r.courseId);

  const sameCourseDocSet = new Set<string>();
  if (myCourses.length > 0) {
    const peerRows = db
      .select({ documentId: schema.courseDocuments.documentId })
      .from(schema.courseDocuments)
      .where(inArray(schema.courseDocuments.courseId, myCourses))
      .all();
    for (const r of peerRows) {
      if (r.documentId !== documentId) sameCourseDocSet.add(r.documentId);
    }
  }

  // 2. Gather all other documents in library
  const otherDocs = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .where(ne(schema.documents.id, documentId))
    .all();
  if (otherDocs.length === 0) return [];

  const titleMap = new Map(otherDocs.map((d) => [d.id, d.title]));
  const otherIds = otherDocs.map((d) => d.id);

  const chunks = await hybridRetrieveAcrossDocs(otherIds, query, limit * 2, {
    enableRerank: false,
    maxPerDocument: 2,
  });
  if (chunks.length === 0) return [];

  // Boost peer documents from the same course slightly
  const scored = chunks
    .map((c) => {
      const docId = c.documentId || "";
      const inSameCourse = sameCourseDocSet.has(docId);
      const boosted = c.score + (inSameCourse ? 0.15 : 0);
      return { chunk: c, docId, inSameCourse, boosted };
    })
    .filter((x) => x.docId && titleMap.has(x.docId))
    .sort((a, b) => b.boosted - a.boosted)
    .slice(0, limit);

  const hitDocIds = Array.from(new Set(scored.map((s) => s.docId)));
  const noteCountMap = new Map<string, number>();
  const cardCountMap = new Map<string, number>();

  if (hitDocIds.length > 0) {
    const ph = hitDocIds.map(() => "?").join(", ");
    const nRows = sqlite
      .prepare(
        `SELECT document_id AS docId, COALESCE(unit_index, 0) AS unitIdx, COUNT(*) AS cnt
         FROM notes
         WHERE document_id IN (${ph})
         GROUP BY document_id, COALESCE(unit_index, 0)`,
      )
      .all(...hitDocIds) as Array<{ docId: string; unitIdx: number; cnt: number }>;
    for (const r of nRows) {
      noteCountMap.set(`${r.docId}:${r.unitIdx}`, r.cnt);
    }

    const cRows = sqlite
      .prepare(
        `SELECT document_id AS docId, unit_index AS unitIdx, COUNT(*) AS cnt
         FROM flashcards
         WHERE document_id IN (${ph})
         GROUP BY document_id, unit_index`,
      )
      .all(...hitDocIds) as Array<{ docId: string; unitIdx: number; cnt: number }>;
    for (const r of cRows) {
      cardCountMap.set(`${r.docId}:${r.unitIdx}`, r.cnt);
    }
  }

  return scored.map(({ chunk, docId, inSameCourse }) => ({
    documentId: docId,
    documentTitle: titleMap.get(docId) || "Document",
    inSameCourse,
    unitIndex: chunk.unitIndex,
    unitLabel: chunk.unitLabel,
    heading: chunk.heading,
    snippet: chunk.anchorSnippet || extractBestMatchingSnippet(chunk.content, query, 140),
    score: Number(chunk.score.toFixed(4)),
    notesCount: noteCountMap.get(`${docId}:${chunk.unitIndex}`) || 0,
    flashcardsCount: cardCountMap.get(`${docId}:${chunk.unitIndex}`) || 0,
  }));
}
