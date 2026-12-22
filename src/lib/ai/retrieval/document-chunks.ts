import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { RetrievedChunk } from "./types";

export const TEXT_CHUNK_COLUMNS = {
  id: schema.documentChunks.id,
  chunkIndex: schema.documentChunks.chunkIndex,
  unitIndex: schema.documentChunks.unitIndex,
  unitLabel: schema.documentChunks.unitLabel,
  heading: schema.documentChunks.heading,
  content: schema.documentChunks.content,
};

export function sampleEvenly<T>(items: T[], count: number): T[] {
  if (count <= 0) return [];
  if (items.length <= count) return items;
  if (count <= 1) return [items[0]];
  const result: T[] = [];
  const step = (items.length - 1) / (count - 1);
  const used = new Set<number>();
  for (let i = 0; i < count; i++) {
    const idx = Math.round(i * step);
    if (!used.has(idx) && items[idx] !== undefined) {
      used.add(idx);
      result.push(items[idx]);
    }
  }
  return result;
}

export function getChunksForUnitRange(
  documentId: string,
  startUnit: number,
  endUnit: number,
  maxChunks = 14
): RetrievedChunk[] {
  const db = getDb();
  const lo = Math.min(startUnit, endUnit);
  const hi = Math.max(startUnit, endUnit);
  const filtered = db
    .select(TEXT_CHUNK_COLUMNS)
    .from(schema.documentChunks)
    .where(
      and(
        eq(schema.documentChunks.documentId, documentId),
        gte(schema.documentChunks.unitIndex, lo),
        lte(schema.documentChunks.unitIndex, hi)
      )
    )
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  const rows =
    filtered.length <= maxChunks
      ? filtered
      : sampleEvenly(filtered, maxChunks);

  return rows.map((r) => ({
    id: r.id,
    chunkIndex: r.chunkIndex,
    unitIndex: r.unitIndex,
    unitLabel: r.unitLabel,
    heading: r.heading,
    content: r.content,
    score: 1,
    source: "unit",
  }));
}

export function getChunksForUnit(
  documentId: string,
  unitIndex: number
): RetrievedChunk[] {
  const db = getDb();
  const rows = db
    .select(TEXT_CHUNK_COLUMNS)
    .from(schema.documentChunks)
    .where(
      and(
        eq(schema.documentChunks.documentId, documentId),
        eq(schema.documentChunks.unitIndex, unitIndex)
      )
    )
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  return rows.map((r) => ({
    id: r.id,
    chunkIndex: r.chunkIndex,
    unitIndex: r.unitIndex,
    unitLabel: r.unitLabel,
    heading: r.heading,
    content: r.content,
    score: 1,
    source: "unit",
  }));
}

/**
 * Locates the exact chunk(s) inside `unitIndex` that contain or best overlap
 * `selectedText`, plus immediate neighbors — fixing long-chapter selection context.
 */
export function getChunksMatchingSelection(
  documentId: string,
  unitIndex: number,
  selectedText: string,
  maxChunks = 3
): RetrievedChunk[] {
  const unitChunks = getChunksForUnit(documentId, unitIndex);
  if (unitChunks.length <= maxChunks || !selectedText.trim()) {
    return unitChunks.slice(0, maxChunks);
  }

  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();

  const needle = normalize(selectedText);
  const probe = needle.slice(0, 80);
  const needleTokens = new Set(
    needle.split(" ").filter((t) => t.length >= 2)
  );

  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < unitChunks.length; i++) {
    const hay = normalize(unitChunks[i].content);
    if (probe.length >= 12 && hay.includes(probe)) {
      bestIdx = i;
      bestScore = 1000;
      break;
    }
    let overlap = 0;
    for (const tok of needleTokens) {
      if (hay.includes(tok)) overlap++;
    }
    const score = needleTokens.size > 0 ? overlap / needleTokens.size : 0;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  const start = Math.max(0, bestIdx - Math.floor((maxChunks - 1) / 2));
  const end = Math.min(unitChunks.length, start + maxChunks);
  const adjustedStart = Math.max(0, end - maxChunks);
  return unitChunks.slice(adjustedStart, end);
}

export function getStratifiedDocumentChunks(
  documentId: string,
  maxChunks = 16
): RetrievedChunk[] {
  const db = getDb();
  const all = db
    .select(TEXT_CHUNK_COLUMNS)
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, documentId))
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  if (all.length === 0) return [];
  const sampled = sampleEvenly(all, maxChunks);

  return sampled.map((r) => ({
    id: r.id,
    chunkIndex: r.chunkIndex,
    unitIndex: r.unitIndex,
    unitLabel: r.unitLabel,
    heading: r.heading,
    content: r.content,
    score: 0.9,
    source: "unit",
  }));
}

export function expandWithNeighborChunks(
  documentId: string,
  chunks: RetrievedChunk[],
  maxTotal = 10
): RetrievedChunk[] {
  if (chunks.length === 0) return [];
  const db = getDb();

  const seeds = chunks.slice(0, 4);
  const neighborIndexes = new Set<number>();
  for (const seed of seeds) {
    if (seed.chunkIndex !== undefined) {
      if (seed.chunkIndex - 1 >= 0) neighborIndexes.add(seed.chunkIndex - 1);
      neighborIndexes.add(seed.chunkIndex + 1);
    }
  }

  const neighbors =
    neighborIndexes.size > 0
      ? db
          .select(TEXT_CHUNK_COLUMNS)
          .from(schema.documentChunks)
          .where(
            and(
              eq(schema.documentChunks.documentId, documentId),
              inArray(
                schema.documentChunks.chunkIndex,
                Array.from(neighborIndexes)
              )
            )
          )
          .all()
      : [];

  const byChunkIndex = new Map(neighbors.map((r) => [r.chunkIndex, r]));
  const resultMap = new Map<number, RetrievedChunk>();

  for (const c of chunks) {
    resultMap.set(c.id, c);
  }

  for (const seed of seeds) {
    if (resultMap.size >= maxTotal) break;
    if (seed.chunkIndex === undefined) continue;

    for (const delta of [-1, 1]) {
      if (resultMap.size >= maxTotal) break;
      const neighbor = byChunkIndex.get(seed.chunkIndex + delta);
      // Allow ±1 cross-page/slide boundary expansion so split paragraphs stay coherent
      if (
        neighbor &&
        Math.abs(neighbor.unitIndex - seed.unitIndex) <= 1 &&
        !resultMap.has(neighbor.id)
      ) {
        resultMap.set(neighbor.id, {
          id: neighbor.id,
          chunkIndex: neighbor.chunkIndex,
          unitIndex: neighbor.unitIndex,
          unitLabel: neighbor.unitLabel,
          heading: neighbor.heading,
          content: neighbor.content,
          score: seed.score * 0.75,
          source: "neighbor",
        });
      }
    }
  }

  return Array.from(resultMap.values())
    .sort((a, b) => (a.chunkIndex ?? a.id) - (b.chunkIndex ?? b.id))
    .slice(0, maxTotal);
}
