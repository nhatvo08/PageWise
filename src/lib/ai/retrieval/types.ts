export interface RetrievedChunk {
  id: number;
  chunkIndex?: number;
  unitIndex: number;
  unitLabel: string;
  heading: string;
  content: string;
  score: number;
  source: "fts" | "vector" | "hybrid" | "unit" | "neighbor";
}

export interface EmbeddingStats {
  totalChunks: number;
  embeddedChunks: number;
  hasEmbeddingProvider: boolean;
  providerName: string;
  embeddingModel: string;
}
