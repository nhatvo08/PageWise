import { generateText, type LanguageModel } from "ai";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import type { RetrievedChunk } from "./types";

export function sampleEvenly<T>(items: T[], count: number): T[] {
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
    .select()
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, documentId))
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all()
    .filter((c) => c.unitIndex >= lo && c.unitIndex <= hi);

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
    .select()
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

export function getStratifiedDocumentChunks(
  documentId: string,
  maxChunks = 16
): RetrievedChunk[] {
  const db = getDb();
  const all = db
    .select()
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
  const all = db
    .select({
      id: schema.documentChunks.id,
      chunkIndex: schema.documentChunks.chunkIndex,
      unitIndex: schema.documentChunks.unitIndex,
      unitLabel: schema.documentChunks.unitLabel,
      heading: schema.documentChunks.heading,
      content: schema.documentChunks.content,
    })
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, documentId))
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  const byChunkIndex = new Map(all.map((r) => [r.chunkIndex, r]));
  const resultMap = new Map<number, RetrievedChunk>();

  for (const c of chunks) {
    resultMap.set(c.id, c);
  }

  for (const seed of chunks.slice(0, 3)) {
    if (resultMap.size >= maxTotal) break;
    const baseIdx =
      seed.chunkIndex ?? all.find((r) => r.id === seed.id)?.chunkIndex;
    if (baseIdx === undefined) continue;

    for (const delta of [-1, 1]) {
      if (resultMap.size >= maxTotal) break;
      const neighbor = byChunkIndex.get(baseIdx + delta);
      if (
        neighbor &&
        neighbor.unitIndex === seed.unitIndex &&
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

export function formatTocOutline(tocJson: string, maxItems = 24): string {
  const items = safeJsonParse<
    Array<{ title?: string; unitIndex?: number; level?: number }>
  >(tocJson, []);
  if (!Array.isArray(items) || items.length === 0) return "";
  const sampled = sampleEvenly(
    items.filter((it) => it && it.title),
    maxItems
  );
  return sampled
    .map((it) => {
      const indent =
        it.level && it.level > 1
          ? "  ".repeat(Math.min(2, it.level - 1))
          : "";
      return `${indent}- [Mục ${it.unitIndex ?? 1}] ${String(it.title).trim().slice(0, 90)}`;
    })
    .join("\n");
}

export async function buildWholeDocumentContext(opts: {
  documentId: string;
  documentTitle: string;
  mapModel?: LanguageModel;
  locale: "vi" | "en";
}): Promise<{ contextText: string; usedMapReduce: boolean; chunkCount: number }> {
  const db = getDb();
  const all = db
    .select()
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, opts.documentId))
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  if (all.length === 0) {
    return { contextText: "", usedMapReduce: false, chunkCount: 0 };
  }

  const totalChars = all.reduce((sum, c) => sum + c.content.length, 0);

  if (totalChars <= 22000 || !opts.mapModel || all.length <= 16) {
    const sampled = sampleEvenly(all, Math.min(all.length, 18));
    const contextText = sampled
      .map(
        (c) =>
          `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
      )
      .join("\n\n")
      .slice(0, 16500);
    return {
      contextText,
      usedMapReduce: false,
      chunkCount: sampled.length,
    };
  }

  const clusterCount = Math.min(4, Math.max(3, Math.ceil(all.length / 18)));
  const clusters: Array<typeof all> = [];
  const perCluster = Math.ceil(all.length / clusterCount);
  for (let i = 0; i < all.length; i += perCluster) {
    clusters.push(all.slice(i, i + perCluster));
  }

  const lang = opts.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";

  try {
    const clusterSummaries = await Promise.all(
      clusters.map(async (cluster, idx) => {
        const sampled = sampleEvenly(cluster, Math.min(cluster.length, 8));
        const excerpt = sampled
          .map(
            (c) =>
              `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
          )
          .join("\n\n")
          .slice(0, 9000);

        const startLabel = cluster[0].unitLabel;
        const endLabel = cluster[cluster.length - 1].unitLabel;
        const res = await generateText({
          model: opts.mapModel!,
          temperature: 0.2,
          maxOutputTokens: 700,
          prompt: `Compress this section range (${startLabel} – ${endLabel}) of "${opts.documentTitle}" in ${lang} into dense, high-signal study bullet points preserving key concepts, definitions, arguments, formulas, and exact [[unit:NUMBER|LABEL]] tags for each point.

EXCERPTS:
${excerpt}`,
        });
        return `=== PART ${idx + 1}: ${startLabel} → ${endLabel} ===\n${res.text.trim()}`;
      })
    );

    return {
      contextText: clusterSummaries.join("\n\n").slice(0, 16500),
      usedMapReduce: true,
      chunkCount: all.length,
    };
  } catch {
    const sampled = sampleEvenly(all, 18);
    const contextText = sampled
      .map(
        (c) =>
          `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
      )
      .join("\n\n")
      .slice(0, 16500);
    return {
      contextText,
      usedMapReduce: false,
      chunkCount: sampled.length,
    };
  }
}
