import type { LanguageModelV4, EmbeddingModelV4 } from "@ai-sdk/provider";

export interface TaskModelBinding {
  language: (model: LanguageModelV4) => LanguageModelV4;
  embedding: (model: EmbeddingModelV4) => EmbeddingModelV4;
  strictSchema?: boolean;
  repairModel?: () => LanguageModelV4;
}
