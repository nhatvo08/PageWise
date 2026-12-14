export interface ProviderRow {
  id: string;
  name: string;
  providerType: "openai-compatible" | "openai" | "google" | "anthropic";
  baseUrl: string;
  apiKeyMasked: string;
  hasApiKey: boolean;
  model: string;
  embeddingModel: string;
  temperature: number;
  maxTokens: number;
  isDefaultChat: boolean;
  isDefaultFast: boolean;
  isDefaultEmbedding: boolean;
}

export interface ProviderFormState {
  id: string;
  name: string;
  providerType: ProviderRow["providerType"];
  baseUrl: string;
  apiKey: string;
  model: string;
  embeddingModel: string;
  temperature: number;
  maxTokens: number;
  isDefaultChat: boolean;
  isDefaultFast: boolean;
  isDefaultEmbedding: boolean;
}

export interface ProviderTestResult {
  id: string;
  ok: boolean;
  message: string;
}

export const PROVIDER_PRESETS = [
  {
    label: "Custom OpenAI-Compatible",
    providerType: "openai-compatible" as const,
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    embeddingModel: "",
  },
  {
    label: "Google Gemini",
    providerType: "google" as const,
    baseUrl: "",
    model: "gemini-2.5-flash",
    embeddingModel: "text-embedding-004",
  },
  {
    label: "OpenAI",
    providerType: "openai" as const,
    baseUrl: "",
    model: "gpt-4o-mini",
    embeddingModel: "text-embedding-3-small",
  },
  {
    label: "Anthropic Claude",
    providerType: "anthropic" as const,
    baseUrl: "",
    model: "claude-sonnet-4-20250514",
    embeddingModel: "",
  },
  {
    label: "OpenRouter",
    providerType: "openai-compatible" as const,
    baseUrl: "https://openrouter.ai/api/v1",
    model: "google/gemini-2.5-flash",
    embeddingModel: "",
  },
  {
    label: "Ollama (Local)",
    providerType: "openai-compatible" as const,
    baseUrl: "http://localhost:11434/v1",
    model: "qwen2.5:7b",
    embeddingModel: "nomic-embed-text",
  },
] as const;

export const EMPTY_PROVIDER_FORM: ProviderFormState = {
  id: "",
  name: "",
  providerType: "openai-compatible",
  baseUrl: "",
  apiKey: "",
  model: "",
  embeddingModel: "",
  temperature: 0.4,
  maxTokens: 2048,
  isDefaultChat: true,
  isDefaultFast: false,
  isDefaultEmbedding: false,
};
