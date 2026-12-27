export * from "./chat-hooks";
export * from "./ai-tasks";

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
  webExtractorRegistry,
  listWebExtractorsSorted,
  extractWebMeta,
  toWebDocumentSummary,
  type WebArchetype,
  type WebPlatformId,
  type WebSectionRole,
  type WebCaptureSource,
  type WebSectionMeta,
  type WebDiscussionSummaryMeta,
  type WebDocumentStats,
  type WebDocumentMeta,
  type WebDocumentSummary,
  type WebExtractorPlugin,
} from "./web-extractors";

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

export {
  SETTINGS_CATEGORIES,
  settingsRegistry,
  settingsSectionRegistry,
  tierMatchesFilter,
  normalizeSearchText,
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
  listShapeCategoriesSorted,
  getRegisteredShapesByCategory,
  searchRegisteredShapes,
  resolveShapeDefinition,
  textBoxToCssPadding,
  registerShapePack,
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
  toolRiskRegistry,
  harnessMiddlewareRegistry,
  resolveToolRiskLevel,
  evaluateToolPermission,
  type ToolRiskLevel,
  type PermissionDecision,
  type ToolRiskDescriptor,
  type ToolPermissionPolicy,
  type ContextBudgetSnapshot,
  type PendingApprovalItem,
  type SubAgentProgressEvent,
  type HarnessToolCallRecord,
  type HarnessLoopState,
  type HarnessMiddleware,
} from "./agent-harness";

export {
  aiTaskGroupRegistry,
  aiTaskRegistry,
  defineAiTask,
  listAiTaskGroupsSorted,
  listAiTasksSorted,
  listAiTasksByGroup,
  searchAiTasks,
  isMeaningfulOverrideValue,
  countTaskOverrideFields,
  countTaskOverridesByTier,
  getTaskDefaultParams,
  mergeTaskOverrideLayers,
  BASIC_OVERRIDE_KEYS,
  ADVANCED_OVERRIDE_KEYS,
  EXPERT_OVERRIDE_KEYS,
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
