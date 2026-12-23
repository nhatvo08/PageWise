import { resolveAiTaskRuntime } from "@/features/settings/server";
import { generateText } from "ai";
import {
  createLanguageModelFromConfig,
  } from "../provider-factory";
import { searchChunksFts, searchChunksFtsAcrossDocs } from "./fts";
import { searchChunksVector, searchChunksVectorAcrossDocs } from "./vector";
import {
  expandWithNeighborChunks,
  getStratifiedDocumentChunks,
} from "./context";
import { extractBestMatchingSnippet, rerankChunks } from "./rerank";
import type { RetrievedChunk } from "./types";

const FOLLOW_UP_PHRASES = [
  "nó", "cái đó", "cái này", "ý trên", "ví dụ đó", "đoạn đó", "phần đó",
  "kỹ hơn", "rõ hơn", "tiếp", "tại sao vậy", "vì sao vậy", "cụ thể hơn",
  "it", "that", "this", "above", "more", "why", "how so", "elaborate",
  "clarify", "explain further",
];

function looksLikeFollowUp(message: string): boolean {
  if (message.length < 130) return true;
  const normalized = ` ${message.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, " ")} `;
  return FOLLOW_UP_PHRASES.some((phrase) => normalized.includes(` ${phrase} `));
}

export async function rewriteQueryWithHistory(opts: {
  message: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  documentTitle: string;
  locale: "vi" | "en";
  documentId?:string;
  courseId?:string;
  providerId?: string;
}): Promise<string> {
  const { message, history, documentTitle } = opts;
  if (history.length < 2) return message;
  if (!looksLikeFollowUp(message)) return message;

  const aiTask = resolveAiTaskRuntime("queryRewrite", { documentId: opts.documentId, courseId: opts.courseId, locale: opts.locale });
  const fastCfg = aiTask.config;
  if (!fastCfg) return message;

  try {
    const model = createLanguageModelFromConfig(fastCfg);
    const recent = history
      .slice(-4)
      .map(
        (m) =>
          `${m.role === "user" ? "User" : "Tutor"}: ${m.content.slice(0, 350)}`
      )
      .join("\n");

    const res = await generateText({
      maxRetries: 0,
      model,
      temperature: 0.1,
      maxOutputTokens: 120,

      prompt: `Rewrite the latest user message into a concise standalone search query (keywords & key concepts) for retrieving relevant passages from "${documentTitle}".
Preserve the original language (and key technical terms). Return ONLY the rewritten query text, nothing else.

RECENT CONVERSATION:
${recent}

LATEST USER MESSAGE:
${message}`,
    });

    const rewritten = res.text.replace(/^["']|["']$/g, "").trim();
    if (rewritten.length >= 3 && rewritten.length <= 350) {
      return rewritten;
    }
    return message;
  } catch {
    return message;
  }
}

const RRF_K = 60;

export interface RrfTuningOptions {
  rrfK?: number;
  ftsWeight?: number;
  vectorWeight?: number;
}

/**
 * Merges ranked FTS and Vector retrieval lists using Reciprocal Rank Fusion (RRF),
 * guaranteeing that chunks matched by both lexical and semantic retrieval always
 * receive a strictly higher fused score than single-source matches at the same rank.
 */
export function fuseWithRrf(
  ftsResults: RetrievedChunk[],
  vectorResults: RetrievedChunk[],
  limit: number,
  tuning?: RrfTuningOptions
): RetrievedChunk[] {
  const k =
    typeof tuning?.rrfK === "number" && Number.isFinite(tuning.rrfK) && tuning.rrfK > 0
      ? tuning.rrfK
      : RRF_K;
  const ftsW =
    typeof tuning?.ftsWeight === "number" && Number.isFinite(tuning.ftsWeight) && tuning.ftsWeight > 0
      ? tuning.ftsWeight
      : 1;
  const vecW =
    typeof tuning?.vectorWeight === "number" && Number.isFinite(tuning.vectorWeight) && tuning.vectorWeight > 0
      ? tuning.vectorWeight
      : 1.15;

  const merged = new Map<
    number,
    { chunk: RetrievedChunk; rrfScore: number; hasFts: boolean; hasVec: boolean }
  >();

  ftsResults.forEach((item, rank) => {
    const contribution = ftsW / (k + rank + 1);
    merged.set(item.id, {
      chunk: { ...item },
      rrfScore: contribution,
      hasFts: true,
      hasVec: false,
    });
  });

  vectorResults.forEach((item, rank) => {
    const contribution = vecW / (k + rank + 1);
    const existing = merged.get(item.id);
    if (existing) {
      existing.rrfScore += contribution;
      existing.hasVec = true;
    } else {
      merged.set(item.id, {
        chunk: { ...item },
        rrfScore: contribution,
        hasFts: false,
        hasVec: true,
      });
    }
  });

  // Normalize RRF scores into a readable 0..1 scale relative to top possible dual-rank-0 score
  const maxPossible = ftsW / (k + 1) + vecW / (k + 1);

  return Array.from(merged.values())
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, limit)
    .map(({ chunk, rrfScore, hasFts, hasVec }) => ({
      ...chunk,
      score: Math.min(1, Number((rrfScore / maxPossible).toFixed(4))),
      source: hasFts && hasVec ? "hybrid" : chunk.source,
    }));
}

export async function hybridRetrieve(
  documentId: string,
  query: string,
  limit = 6,
  options?: {
    expandNeighbors?: boolean;
    maxWithNeighbors?: number;
    allowFallback?: boolean;
    enableRerank?: boolean;
    tuning?: RrfTuningOptions;
    courseId?:string;
    providerId?: string;
  }
): Promise<RetrievedChunk[]> {
  const candidatePoolSize = options?.enableRerank
    ? Math.max(limit * 2, 10)
    : limit;
  const ftsResults = searchChunksFts(documentId, query, Math.max(limit * 2, 12));
  const vectorResults = await searchChunksVector(
    documentId,
    query,
    Math.max(limit * 2, 12)
  );
  let ranked = fuseWithRrf(ftsResults, vectorResults, candidatePoolSize, options?.tuning);

  if (ranked.length === 0) {
    if (options?.allowFallback === false) {
      return [];
    }
    return getStratifiedDocumentChunks(documentId, limit);
  }

  if (options?.enableRerank && ranked.length > limit) {
    ranked = await rerankChunks({
      query,
      chunks: ranked,
      limit,
      courseId: options.courseId, documentId,
    });
  } else {
    ranked = ranked.slice(0, limit).map((c) => ({
      ...c,
      anchorSnippet:
        c.anchorSnippet || extractBestMatchingSnippet(c.content, query),
    }));
  }

  if (options?.expandNeighbors) {
    return expandWithNeighborChunks(
      documentId,
      ranked,
      options.maxWithNeighbors ?? limit + 3
    );
  }

  return ranked;
}

/**
 * Cross-document hybrid RAG retrieval combining FTS5 BM25 + `sqlite-vec` KNN (`document_id IN (...)`),
 * Reciprocal Rank Fusion (RRF), source-diversity balancing across books, and optional listwise reranking.
 */
export async function hybridRetrieveAcrossDocs(
  documentIds: string[],
  query: string,
  limit = 8,
  options?: {
    enableRerank?: boolean;
    tuning?: RrfTuningOptions;
    courseId?:string;
    providerId?: string;
    maxPerDocument?: number;
  }
): Promise<RetrievedChunk[]> {
  const uniqueIds = Array.from(new Set(documentIds.filter(Boolean)));
  if (uniqueIds.length === 0 || limit <= 0) return [];

  const poolSize = Math.max(limit * 3, 18);
  const ftsResults = searchChunksFtsAcrossDocs(uniqueIds, query, poolSize);
  const vectorResults = await searchChunksVectorAcrossDocs(
    uniqueIds,
    query,
    poolSize,options?.courseId
  );
  const fused = fuseWithRrf(ftsResults, vectorResults, poolSize, options?.tuning);

  if (fused.length === 0) {
    // Stratified fallback: take 1–2 representative chunks per document so Course AI always has context
    const fallback: RetrievedChunk[] = [];
    const perDoc = Math.max(1, Math.ceil(limit / uniqueIds.length));
    for (const docId of uniqueIds) {
      const sample = getStratifiedDocumentChunks(docId, perDoc).map((c) => ({
        ...c,
        documentId: docId,
      }));
      fallback.push(...sample);
      if (fallback.length >= limit) break;
    }
    return fallback.slice(0, limit);
  }

  // Enforce gentle source diversity so one very long textbook doesn't crowd out slides/papers
  const maxPerDoc =
    options?.maxPerDocument ??
    (uniqueIds.length >= 2 ? Math.max(2, Math.ceil(limit / 2)) : limit);
  const perDocCount = new Map<string, number>();
  const diversePool: RetrievedChunk[] = [];
  const overflow: RetrievedChunk[] = [];

  for (const chunk of fused) {
    const key = chunk.documentId || "";
    const count = perDocCount.get(key) || 0;
    if (count < maxPerDoc) {
      perDocCount.set(key, count + 1);
      diversePool.push(chunk);
    } else {
      overflow.push(chunk);
    }
  }

  const candidateList = [...diversePool, ...overflow].slice(
    0,
    options?.enableRerank ? Math.max(limit * 2, 12) : limit
  );

  if (options?.enableRerank && candidateList.length > limit) {
    return rerankChunks({
      query,
      chunks: candidateList,
      limit,
      courseId: options.courseId,
    });
  }

  return candidateList.slice(0, limit).map((c) => ({
    ...c,
    anchorSnippet:
      c.anchorSnippet || extractBestMatchingSnippet(c.content, query, 150),
  }));
}
