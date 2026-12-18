import { generateText, type LanguageModel } from "ai";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import type { RetrievedChunk } from "./types";

const TEXT_CHUNK_COLUMNS = {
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

/**
 * Truncates text cleanly on paragraph or sentence boundaries so math/LaTeX
 * formulas, code fences, and [[unit:...]] citation tags are not severed mid-token.
 */
export function truncateByBudget(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const slice = text.slice(0, maxChars);
  const lastParagraph = slice.lastIndexOf("\n\n");
  if (lastParagraph > maxChars * 0.72) {
    return slice.slice(0, lastParagraph).trimEnd();
  }
  const lastLine = slice.lastIndexOf("\n");
  if (lastLine > maxChars * 0.8) {
    return slice.slice(0, lastLine).trimEnd();
  }
  const lastSentence = Math.max(
    slice.lastIndexOf(". "),
    slice.lastIndexOf("! "),
    slice.lastIndexOf("? ")
  );
  if (lastSentence > maxChars * 0.78) {
    return slice.slice(0, lastSentence + 1).trimEnd();
  }
  return slice.trimEnd();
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

export function formatTocOutline(
  tocJson: string,
  maxItems = 24,
  locale: "vi" | "en" = "vi"
): string {
  const items = safeJsonParse<
    Array<{ title?: string; unitIndex?: number; level?: number }>
  >(tocJson, []);
  if (!Array.isArray(items) || items.length === 0) return "";
  const sampled = sampleEvenly(
    items.filter((it) => it && it.title),
    maxItems
  );
  const unitWord = locale === "en" ? "Unit" : "Mục";
  return sampled
    .map((it) => {
      const indent =
        it.level && it.level > 1
          ? "  ".repeat(Math.min(2, it.level - 1))
          : "";
      return `${indent}- [${unitWord} ${it.unitIndex ?? 1}] ${String(it.title).trim().slice(0, 90)}`;
    })
    .join("\n");
}

export interface TocGuidedCluster<T extends { unitIndex: number }> {
  label: string;
  chunks: T[];
}

/**
 * Groups ordered document chunks along top-level TOC boundaries (chapters/sections),
 * then balances them into at most `maxClusters` coherent clusters so long books
 * preserve chapter structure instead of blind flat slicing.
 */
export function buildTocGuidedClusters<
  T extends { unitIndex: number; unitLabel: string },
>(
  all: T[],
  tocJson: string | null | undefined,
  maxClusters = 6
): TocGuidedCluster<T>[] {
  if (all.length === 0) return [];

  const rawToc = safeJsonParse<
    Array<{ title?: string; unitIndex?: number; level?: number }>
  >(tocJson || "[]", []);

  const topEntries = (Array.isArray(rawToc) ? rawToc : [])
    .filter((it) => it && it.title && typeof it.unitIndex === "number")
    .filter((it) => (it.level ?? 1) <= 2)
    .sort((a, b) => (a.unitIndex ?? 1) - (b.unitIndex ?? 1));

  // Deduplicate anchors starting on the same unitIndex (keep highest-level/first title)
  const anchors: Array<{ title: string; unitIndex: number }> = [];
  for (const item of topEntries) {
    const u = Math.max(1, Math.floor(item.unitIndex!));
    if (anchors.length === 0 || anchors[anchors.length - 1].unitIndex < u) {
      anchors.push({ title: String(item.title).trim().slice(0, 80), unitIndex: u });
    }
  }

  // Fallback to even clustering if TOC has fewer than 2 distinct section anchors
  if (anchors.length < 2) {
    const clusterCount = Math.min(
      maxClusters,
      Math.max(3, Math.ceil(all.length / 18))
    );
    const perCluster = Math.ceil(all.length / clusterCount);
    const out: TocGuidedCluster<T>[] = [];
    for (let i = 0; i < all.length; i += perCluster) {
      const slice = all.slice(i, i + perCluster);
      if (slice.length === 0) continue;
      out.push({
        label: `${slice[0].unitLabel} → ${slice[slice.length - 1].unitLabel}`,
        chunks: slice,
      });
    }
    return out;
  }

  // Partition chunks by TOC anchor unit boundaries
  const sectionBuckets: TocGuidedCluster<T>[] = [];
  for (let i = 0; i < anchors.length; i++) {
    const startUnit = i === 0 ? 1 : anchors[i].unitIndex;
    const endUnit =
      i + 1 < anchors.length ? anchors[i + 1].unitIndex - 1 : Number.MAX_SAFE_INTEGER;
    const bucketChunks = all.filter(
      (c) => c.unitIndex >= startUnit && c.unitIndex <= endUnit
    );
    if (bucketChunks.length > 0) {
      sectionBuckets.push({
        label: anchors[i].title,
        chunks: bucketChunks,
      });
    }
  }

  if (sectionBuckets.length === 0) {
    return [
      {
        label: `${all[0].unitLabel} → ${all[all.length - 1].unitLabel}`,
        chunks: all,
      },
    ];
  }

  if (sectionBuckets.length <= maxClusters) {
    return sectionBuckets;
  }

  // Merge adjacent TOC buckets evenly into `maxClusters` balanced chapter groups
  const merged: TocGuidedCluster<T>[] = [];
  const totalChunks = all.length;
  const targetSize = Math.max(1, Math.ceil(totalChunks / maxClusters));
  let curLabels: string[] = [];
  let curChunks: T[] = [];

  for (let i = 0; i < sectionBuckets.length; i++) {
    const b = sectionBuckets[i];
    const remainingBuckets = sectionBuckets.length - i;
    const slotsLeft = maxClusters - merged.length;
    if (
      curChunks.length > 0 &&
      (curChunks.length + b.chunks.length > targetSize * 1.25 ||
        remainingBuckets === slotsLeft - 1) &&
      merged.length < maxClusters - 1
    ) {
      merged.push({
        label:
          curLabels.length === 1
            ? curLabels[0]
            : `${curLabels[0]} … ${curLabels[curLabels.length - 1]}`,
        chunks: curChunks,
      });
      curLabels = [];
      curChunks = [];
    }
    curLabels.push(b.label);
    curChunks.push(...b.chunks);
  }

  if (curChunks.length > 0) {
    merged.push({
      label:
        curLabels.length === 1
          ? curLabels[0]
          : `${curLabels[0]} … ${curLabels[curLabels.length - 1]}`,
      chunks: curChunks,
    });
  }

  return merged;
}

export async function buildWholeDocumentContext(opts: {
  documentId: string;
  documentTitle: string;
  mapModel?: LanguageModel;
  locale: "vi" | "en";
}): Promise<{ contextText: string; usedMapReduce: boolean; chunkCount: number }> {
  const db = getDb();
  const docRow = db
    .select({ tocJson: schema.documents.tocJson })
    .from(schema.documents)
    .where(eq(schema.documents.id, opts.documentId))
    .get();

  const all = db
    .select(TEXT_CHUNK_COLUMNS)
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, opts.documentId))
    .orderBy(asc(schema.documentChunks.chunkIndex))
    .all();

  if (all.length === 0) {
    return { contextText: "", usedMapReduce: false, chunkCount: 0 };
  }

  const totalChars = all.reduce((sum, c) => sum + c.content.length, 0);
  const clusters = buildTocGuidedClusters(all, docRow?.tocJson, 6);

  const sampleHierarchical = (maxTotal: number) => {
    if (all.length <= maxTotal && totalChars <= 16500) return all;
    const perCluster = Math.max(2, Math.floor(maxTotal / Math.max(1, clusters.length)));
    const picked: typeof all = [];
    const seen = new Set<number>();
    for (const cl of clusters) {
      for (const ch of sampleEvenly(cl.chunks, perCluster)) {
        if (!seen.has(ch.id)) {
          seen.add(ch.id);
          picked.push(ch);
        }
      }
    }
    return picked
      .sort((a, b) => a.chunkIndex - b.chunkIndex)
      .slice(0, maxTotal);
  };

  if (totalChars <= 16500 || !opts.mapModel || all.length <= 14) {
    const sampled = sampleHierarchical(Math.min(all.length, 24));
    const joined = sampled
      .map(
        (c) =>
          `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
      )
      .join("\n\n");
    return {
      contextText: truncateByBudget(joined, 16500),
      usedMapReduce: false,
      chunkCount: sampled.length,
    };
  }

  const lang = opts.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";

  const settled = await Promise.allSettled(
    clusters.map(async (cluster, idx) => {
      const sampled = sampleEvenly(cluster.chunks, Math.min(cluster.chunks.length, 10));
      const excerpt = truncateByBudget(
        sampled
          .map(
            (c) =>
              `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
          )
          .join("\n\n"),
        9500
      );

      const startLabel = cluster.chunks[0].unitLabel;
      const endLabel = cluster.chunks[cluster.chunks.length - 1].unitLabel;
      const res = await generateText({
        model: opts.mapModel!,
        temperature: 0.2,
        maxOutputTokens: 700,
        abortSignal: AbortSignal.timeout(35_000),
        prompt: `Compress section group "${cluster.label}" (${startLabel} – ${endLabel}) of "${opts.documentTitle}" in ${lang} into dense, high-signal study bullet points preserving key concepts, definitions, arguments, formulas, and exact [[unit:NUMBER|LABEL]] tags for each point.

EXCERPTS:
${excerpt}`,
      });
      return `=== PART ${idx + 1}: ${cluster.label} (${startLabel} → ${endLabel}) ===\n${res.text.trim()}`;
    })
  );

  const succeeded = settled
    .filter((r): r is PromiseFulfilledResult<string> => r.status === "fulfilled")
    .map((r) => r.value);

  if (succeeded.length > 0) {
    return {
      contextText: truncateByBudget(succeeded.join("\n\n"), 16500),
      usedMapReduce: true,
      chunkCount: all.length,
    };
  }

  const sampled = sampleHierarchical(24);
  const fallback = sampled
    .map(
      (c) =>
        `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
    )
    .join("\n\n");
  return {
    contextText: truncateByBudget(fallback, 16500),
    usedMapReduce: false,
    chunkCount: sampled.length,
  };
}
