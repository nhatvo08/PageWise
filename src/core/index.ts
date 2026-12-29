export * from "./chat-hooks";
export * from "./ai-tasks";
export * from "./sovereignty";
export * from "./learner-model";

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
  webExtractorRegistry,
  listWebExtractorsSorted,
  extractWebMeta,
  toWebDocumentSummary,
  detectWebUrlInfo,
  isAllowedVideoEmbedUrl,
  isFacebookVideoUrl,
  isFacebookReelUrl,
  buildFacebookVideoEmbedUrl,
  type WebArchetype,
  type WebPlatformId,
  type WebSectionRole,
  type WebCaptureSource,
  type WebMediaItem,
  type WebVideoItem,
  type WebAudioItem,
  type WebSharedLinkCard,
  type WebQuotedPost,
  type WebSectionMeta,
  type WebDiscussionSummaryMeta,
  type WebDocumentStats,
  type WebDocumentMeta,
  type WebDocumentSummary,
  type WebExtractorPlugin,
  type DirectFileKind,
  type DetectedUrlInfo,
} from "./web-extractors";

export {
  studioGeneratorRegistry,
  type StudioOutputFormat,
  type StudioGeneratorPlugin,
} from "./studio";

export {
  retrievalStrategyRegistry,
  rerankerRegistry,
  type ProviderHook,
  type RetrievalStrategyPlugin,
  type RerankerPlugin,
  type EmbeddingHook,
} from "./ai-pipeline";

export {
  SETTINGS_CATEGORIES,
  settingsRegistry,
  settingsSectionRegistry,
  tierMatchesFilter,
  fuzzyMatchesQuery,
  searchSettingsDefinitions,
  isSettingModified,
  resolveLayeredValue,
  type SettingTier,
  type SettingScope,
  type SettingValueType,
  type SettingsCategoryId,
  type SettingEnumOption,
  type SettingDefinition,
  type SettingsSectionDescriptor,
  type SettingsCategoryDescriptor,
  type ResolvedSettingSource,
  type ResolvedSetting,
} from "./settings";

export {
  shapeCategoryRegistry,
  shapeRegistry,
  shapePackRegistry,
  type ShapeSide,
  type ShapePt,
  type ShapeColorToken,
  type ShapePrimitiveStyle,
  type ShapePrimitive,
  type ShapeAnchor,
  type ShapeTextBox,
  type ShapeDetailPathSpec,
  type ShapeControlHandleSpec,
  type ShapeParamsRecord,
  type ShapeCategoryDescriptor,
  type ShapeDefinition,
  type ShapePackDescriptor,
} from "./shapes";

export {
  WORKSPACE_DOMAIN_CATALOG,
  toolRiskRegistry,
  harnessMiddlewareRegistry,
  resolveToolRiskLevel,
  evaluateToolPermission,
  type AutonomyMode,
  type WorkspaceDomainId,
  type WorkspaceDomainDescriptor,
  type ToolRiskLevel,
  type PermissionDecision,
  type ToolRiskDescriptor,
  type ToolPermissionPolicy,
  type ContextBudgetSnapshot,
  type PendingApprovalItem,
  type SubAgentProgressEvent,
  type SubAgentToolTrace,
  type HarnessToolCallRecord,
  type HarnessLoopState,
  type HarnessMiddleware,
} from "./agent-harness";

export {
  aiTaskGroupRegistry,
  aiTaskRegistry,
  defineAiTask,
  listAiTasksSorted,
  searchAiTasks,
  getTaskDefaultParams,
  mergeTaskOverrideLayers,
  type BuiltinAiTaskGroupId,
  type AiTaskGroupId,
  type BuiltinAiTaskId,
  type AiTaskId,
  type AiTaskCoreRole,
  type AiTaskKind,
  type AiTaskReasoningEffort,
  type AiTaskCapabilityOverride,
  type AiTaskOpenAiApiMode,
  type AiTaskParamValue,
  type AiTaskGroupDescriptor,
  type AiTaskCapabilities,
  type AiTaskRecommendedDefaults,
  type AiTaskParamDescriptor,
  type AiTaskPromptDescriptor,
  type AiTaskDescriptor,
  type AiTaskConfigOverride,
  type AiTaskRoutingMap,
  type AiTaskFieldSource,
  type TaskSource,
  type MergedTaskOverrideResult,
} from "./ai-tasks";
