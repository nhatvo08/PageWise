import { rerankerRegistry, retrievalStrategyRegistry } from "@/core";
import { searchChunksFts } from "./fts";
import { hybridRetrieve } from "./hybrid";
import { rerankChunks } from "./rerank";
import type { RetrievedChunk } from "./types";
import { searchChunksVector } from "./vector";

let registered = false;

/**
 * Idempotently registers built-in RAG retrieval strategies and reranker into `src/core/ai-pipeline`.
 */
export function ensureRetrievalPluginsRegistered(): void {
  if (registered) return;
  registered = true;

  if (!retrievalStrategyRegistry.has("retrieval.fts")) {
    retrievalStrategyRegistry.register({
      id: "retrieval.fts",
      label: "SQLite FTS5 Keyword Search",
      order: 10,
      retrieve: (q) => {
        const { documentId, query, limit } = q as {
          documentId: string;
          query: string;
          limit?: number;
        };
        return searchChunksFts(documentId, query, limit);
      },
    });
  }

  if (!retrievalStrategyRegistry.has("retrieval.vector")) {
    retrievalStrategyRegistry.register({
      id: "retrieval.vector",
      label: "Vector Cosine/sqlite-vec Search",
      order: 20,
      retrieve: (q) => {
        const { documentId, query, limit } = q as {
          documentId: string;
          query: string;
          limit?: number;
        };
        return searchChunksVector(documentId, query, limit);
      },
    });
  }

  if (!retrievalStrategyRegistry.has("retrieval.hybrid")) {
    retrievalStrategyRegistry.register({
      id: "retrieval.hybrid",
      label: "Hybrid RRF (FTS5 + Vector)",
      order: 30,
      retrieve: (q) => {
        const { documentId, query, opts } = q as {
          documentId: string;
          query: string;
          opts?: Parameters<typeof hybridRetrieve>[2];
        };
        return hybridRetrieve(documentId, query, opts);
      },
    });
  }

  if (!rerankerRegistry.has("rerank.default")) {
    rerankerRegistry.register({
      id: "rerank.default",
      label: "LLM / Lexical Fallback Reranker",
      order: 10,
      rerank: (query, chunks) =>
        rerankChunks({
          query: query as string,
          chunks: [...chunks] as RetrievedChunk[],
          limit: chunks.length,
        }),
    });
  }
}
