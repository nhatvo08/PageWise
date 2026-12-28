export type { RetrievedChunk, EmbeddingStats } from "./types";
export { searchChunksFts, searchChunksFtsAcrossDocs } from "./fts";
export {
  bufferToFloat32Array,
  cosineSimilarity,
  searchChunksByVectorBuffer,
  getDocumentEmbeddingStats,
  markDocumentEmbeddingsStale,
  reindexDocumentEmbeddings,
} from "./vector";
export {
  extractBestMatchingSnippet,
  lexicalRerankFallback,
  rerankChunks,
} from "./rerank";
export {
  truncateByBudget,
  getChunksForUnit,
  getChunksForUnitRange,
  getChunksMatchingSelection,
  getStratifiedDocumentChunks,
  formatTocOutline,
  buildTocGuidedClusters,
  buildWholeDocumentContext,
} from "./context";
export {
  fuseWithRrf,
  rewriteQueryWithHistory,
  hybridRetrieve,
  hybridRetrieveAcrossDocs,
} from "./hybrid";
export {
  mergeOverlappingUnitChunks,
  findExactMatchesInText,
  searchDocumentExact,
  type ExactSearchUnitHit,
  type ExactSearchResponse,
} from "./exact-search";
export { ensureRetrievalPluginsRegistered } from "./register-plugins";
export {
  unifiedOfflineSearch,
  type UnifiedEntityType,
  type UnifiedSearchInput,
  type UnifiedSearchHit,
  type UnifiedSearchResult,
} from "./unified-search";
