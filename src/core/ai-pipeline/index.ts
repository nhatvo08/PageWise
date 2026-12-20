import { createRegistry } from "../registry";

/**
 * Socket 6: AI Provider & RAG Pipeline Hooks.
 * Register custom provider transforms, retrieval strategies, rerankers, or embeddings.
 */

export interface ProviderHook<TOptions = Record<string, unknown>> {
  readonly id: string;
  readonly priority?: number;
  matchBaseUrl?: (baseUrl: string) => boolean;
  transformOptions?: (options: TOptions) => TOptions;
}

export interface RetrievalStrategyPlugin<
  TQuery = Record<string, unknown>,
  TChunk = unknown,
> {
  readonly id: string;
  readonly label: string;
  readonly order?: number;
  retrieve: (query: TQuery) => Promise<TChunk[]> | TChunk[];
}

export interface RerankerPlugin<
  TQuery = string,
  TChunk = unknown,
> {
  readonly id: string;
  readonly label: string;
  readonly order?: number;
  rerank: (query: TQuery, chunks: readonly TChunk[]) => Promise<TChunk[]> | TChunk[];
}

export interface EmbeddingHook {
  readonly id: string;
  readonly dimension?: number;
  embed: (texts: readonly string[]) => Promise<number[][]>;
}

export const providerHookRegistry =
  createRegistry<ProviderHook>("provider-hooks");
export const retrievalStrategyRegistry =
  createRegistry<RetrievalStrategyPlugin>("retrieval-strategies");
export const rerankerRegistry =
  createRegistry<RerankerPlugin>("rerankers");
export const embeddingHookRegistry =
  createRegistry<EmbeddingHook>("embedding-hooks");
