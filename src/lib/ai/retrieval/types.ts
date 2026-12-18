export interface RetrievedChunk {
  id: number;
  documentId?: string;
  chunkIndex?: number;
  unitIndex: number;
  unitLabel: string;
  heading: string;
  content: string;
  score: number;
  source: "fts" | "vector" | "hybrid" | "unit" | "neighbor";
  anchorSnippet?: string;
}

export interface EmbeddingStats {
  totalChunks: number;
  embeddedChunks: number;
  staleChunks: number;
  hasEmbeddingProvider: boolean;
  providerName: string;
  embeddingModel: string;
  vectorBackend?: "sqlite-vec" | "js-blob";
  sqliteVecVersion?: string | null;
}
