import {
  extractBestMatchingSnippet,
  fuseWithRrf,
  lexicalRerankFallback,
  searchChunksByVectorBuffer,
  searchChunksFts,
  type RetrievedChunk,
} from "@/lib/ai/retrieval";

export interface RagEvalCase {
  id: string;
  documentId: string;
  query: string;
  queryVec?: Float32Array;
  expectedUnitIndexes: number[];
  expectedSubstring?: string;
}

export interface RagEvalSummary {
  totalCases: number;
  recallAt5: number;
  mrr: number;
  citationAnchorHitRate: number;
  perCase: Array<{
    id: string;
    topUnits: number[];
    hitRecall5: boolean;
    reciprocalRank: number;
    anchorHit: boolean;
  }>;
}

function normalizeForMatch(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Deterministic RAG evaluation harness measuring Recall@5, MRR, and Citation Anchor Hit Rate
 * across the FTS5 + sqlite-vec/BLOB + RRF + Reranker pipeline without external API calls.
 */
export function evaluateRagCases(cases: RagEvalCase[]): RagEvalSummary {
  if (cases.length === 0) {
    return {
      totalCases: 0,
      recallAt5: 0,
      mrr: 0,
      citationAnchorHitRate: 0,
      perCase: [],
    };
  }

  let recallHits = 0;
  let mrrSum = 0;
  let anchorHits = 0;
  const perCase: RagEvalSummary["perCase"] = [];

  for (const item of cases) {
    const fts = searchChunksFts(item.documentId, item.query, 12);
    const vec: RetrievedChunk[] = item.queryVec
      ? searchChunksByVectorBuffer([item.documentId], item.queryVec, 12)
      : [];
    const fused = fuseWithRrf(fts, vec, 10);
    const top5 = lexicalRerankFallback(item.query, fused, 5);

    const expectedSet = new Set(item.expectedUnitIndexes);
    const topUnits = top5.map((c) => c.unitIndex);
    const firstRankIdx = top5.findIndex((c) => expectedSet.has(c.unitIndex));

    const hitRecall5 = firstRankIdx !== -1;
    const reciprocalRank = hitRecall5 ? 1 / (firstRankIdx + 1) : 0;

    let anchorHit = false;
    const targetChunk = hitRecall5 ? top5[firstRankIdx] : top5[0];
    if (targetChunk) {
      const snippet =
        targetChunk.anchorSnippet ||
        extractBestMatchingSnippet(targetChunk.content, item.query, 150);
      const normContent = normalizeForMatch(targetChunk.content);
      const normSnippet = normalizeForMatch(snippet);
      const verbatimInChunk =
        normSnippet.length >= 16 && normContent.includes(normSnippet);
      const matchesExpectedSub = item.expectedSubstring
        ? normSnippet.includes(normalizeForMatch(item.expectedSubstring)) ||
          normContent.includes(normalizeForMatch(item.expectedSubstring))
        : true;
      anchorHit = verbatimInChunk && matchesExpectedSub;
    }

    if (hitRecall5) recallHits += 1;
    mrrSum += reciprocalRank;
    if (anchorHit) anchorHits += 1;

    perCase.push({
      id: item.id,
      topUnits,
      hitRecall5,
      reciprocalRank,
      anchorHit,
    });
  }

  return {
    totalCases: cases.length,
    recallAt5: Number((recallHits / cases.length).toFixed(4)),
    mrr: Number((mrrSum / cases.length).toFixed(4)),
    citationAnchorHitRate: Number((anchorHits / cases.length).toFixed(4)),
    perCase,
  };
}
