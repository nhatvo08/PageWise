/**
 * PageWise Core Plugin Sockets (client-safe barrel).
 *
 * NEVER import `@/db`, `node:fs`, `better-sqlite3`, or `@/features/*\/server` inside `src/core/`.
 * Server-side handlers register themselves from server modules (`src/lib/`, `src/features/*\/server.ts`).
 */

export {
  createRegistry,
  type RegistryEntry,
  type CreateRegistryOptions,
  type PluginRegistry,
} from "./registry";

export {
  aiToolRegistry,
  actionApprovalRegistry,
  buildScopedTools,
  findActionApprovalByKind,
  type ToolScope,
  type ToolPlugin,
  type ActionApprovalPlugin,
} from "./ai-tools";

export {
  chatEngineRegistry,
  toolCallRecoveryRegistry,
  type ChatSurface,
  type ChatRunStatus,
  type ChatRunSummaryContract,
  type ChatEngineAdapter,
  type RecoveredToolCall,
  type ToolCallRecoveryHook,
} from "./chat-engine";

export {
  slashCommandRegistry,
  mentionProviderRegistry,
  contextProviderRegistry,
  matchRegisteredSlashCommand,
  type ChatLocale,
  type ChatExtensionSurface,
  type SlashCommandPlugin,
  type MentionItem,
  type MentionProviderPlugin,
  type ContextProviderPlugin,
} from "./chat-extensions";

export {
  documentFormatRegistry,
  documentAdapterRegistry,
  documentViewerRegistry,
  detectFormatByFileName,
  type DocumentFormatDescriptor,
  type DocumentAdapterPlugin,
  type DocumentViewerPlugin,
} from "./documents";

export {
  studioGeneratorRegistry,
  type StudioOutputFormat,
  type StudioGeneratorPlugin,
} from "./studio";

export {
  providerHookRegistry,
  retrievalStrategyRegistry,
  rerankerRegistry,
  embeddingHookRegistry,
  type ProviderHook,
  type RetrievalStrategyPlugin,
  type RerankerPlugin,
  type EmbeddingHook,
} from "./ai-pipeline";
