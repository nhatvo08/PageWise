import type { viSettings } from "../vi/settings";

export const enSettings = {
  settingsTitle: "Settings & Custom AI Providers",
  settingsSubtitle:
    "Configure any AI provider flexibly (Custom OpenAI-compatible Base URL, OpenAI, Gemini, Anthropic, Ollama...)",
  addProvider: "Add AI Provider",
  providerName: "Display Name",
  providerType: "Protocol / Provider Type",
  baseUrl: "Base URL (optional / custom endpoint)",
  apiKey: "API Key",
  modelName: "Chat Model Name",
  embeddingModel: "Embedding Model (optional for Vector RAG)",
  temperature: "Temperature",
  maxTokens: "Max Tokens",
  setDefaultChat: "Set as Default Chat AI",
  setDefaultFast: "Use as Fast AI (lightweight tasks)",
  setDefaultEmbedding: "Use for Vector RAG Embeddings",
  learnerProfileTitle: "AI Learner Profile (Personalization)",
  learnerProfileSubtitle:
    "AI adapts depth, explanation style, and terminology across Chat, Quiz, Flashcards, Summaries, and Notes.",
  learnerLevelLabel: "Knowledge Level",
  levelBeginner: "Beginner",
  levelIntermediate: "Intermediate",
  levelAdvanced: "Advanced",
  explanationStyleLabel: "Explanation Style",
  styleConcise: "Concise & Practical",
  styleBalanced: "Balanced + Examples",
  styleAcademic: "Rigorous Academic",
  preserveEnglishTermsLabel:
    "Keep original English technical terms in parentheses when explaining in Vietnamese",
  customInstructionsLabel: "Custom Study Instructions (optional)",
  customInstructionsPlaceholder:
    "e.g., Emphasize mathematical intuition, highlight common exam traps...",
  testConnection: "Test Connection",
  connectionOk: "Connection successful!",
  connectionFailed: "Connection failed",
  appearanceSection: "Appearance & Language",
  themeLight: "Light",
  themeDark: "Dark",
  themeSepia: "Sepia",
  languageLabel: "Interface Language",
  dailyGoalLabel: "Daily study goal (minutes)",
} as const satisfies Record<keyof typeof viSettings, string>;
