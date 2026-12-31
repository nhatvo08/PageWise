export { applyLocalAiPreset, isLocalAi } from "./local-ai-presets";
export {
  AI_SETTINGS_UPDATED_EVENT,
  EMPTY_PROVIDER_FORM,
  DEFAULT_APP_SETTINGS,
  createEmptyProviderForm,
  emitAiSettingsUpdated,
  parseAppSettingsRecord,
  type AppSettingsValues,
  type DiscoveredModelOption,
  type ProviderFormState,
  type ProviderProtocol,
  type ProviderRow,
  type ProviderTestResult,
  type SaveIndicatorState,
  type SettingsTabId,
} from "./types";
export {
  API_PROTOCOLS,
  addProviderModelToForm,
  applyApiProtocolToForm,
  applyPresetToForm,
  createProviderFormFromRow,
  getFormApiProtocol,
  getFormRoleModel,
  prepareProviderFormForSave,
  removeProviderModelFromForm,
  setFormRoleModel,
  syncProviderFormModels,
  updateProviderModelInForm,
  validateProviderForm,
  type ApiProtocol,
  type ProviderConnectionMode,
  type ProviderFormValidation,
} from "./provider-form";
export {
  BUILTIN_SLASH_COMMAND_META,
  CHAT_ACCENT_PRESETS,
  DEFAULT_CHAT_APPEARANCE,
  DEFAULT_WORKSPACE_TOOL_PERMISSIONS,
  STARTER_CHAT_RULES,
  clampTtsRate,
  getChatAccentCssVars,
  getChatFontCssFamily,
  getChatWidthClass,
  normalizeSlashCommandTrigger,
  parseChatAppearance,
  parseChatCustomRules,
  parseChatMemoryItems,
  parseChatCustomSlashCommands,
  parseDisabledSlashCommands,
  parseMessageDensity,
  parseReasoningDefault,
  parseSendKeyMode,
  parseWorkspaceToolPermissions,
  type BuiltInSlashCommandMeta,
  type ChatAccentPaletteItem,
  type ChatAccentPreset,
  type ChatAppearanceSettings,
  type ChatContentWidth,
  type ChatCustomRule,
  type ChatMemoryItem,
  type ChatCustomSlashCommand,
  type ChatFontFamily,
  type ChatMessageDensity,
  type ChatMessageStyle,
  type ChatReasoningDefault,
  type ChatSendKeyMode,
  type StarterRuleTemplate,
  type WorkspaceToolPermissions,
} from "./chat-settings-types";
export {
  DEFAULT_QUICK_AI_SETTINGS,
  QUICK_AI_LIMITS,
  parseQuickAiSettings,
  resolveQuickAiMaxTokens,
  type QuickAiActionMaxTokens,
  type QuickAiDetailLevel,
  type QuickAiPopoverAction,
  type QuickAiSettings,
  type QuickAiTranslateLang,
} from "./quick-ai-settings";
export {
  fetchProvidersApi,
  saveProviderApi,
  patchProviderRoleApi,
  deleteProviderApi,
  cloneProviderApi,
  testProviderApi,
  discoverModelsApi,
  fetchAppSettingsApi,
  updateAppSettingsApi,
} from "./api";
export {
  fetchSettingsProfilesApi,
  createSettingsProfileApi,
  updateSettingsProfileApi,
  applySettingsProfileApi,
  deleteSettingsProfileApi,
  fetchSettingsJsonApi,
  importSettingsJsonApi,
  resetSettingsKeysApi,
  type SettingsProfileItem,
  type ExportedSettingsBundle,
} from "./hub-api";
export {
  BUILTIN_SETTINGS_SECTIONS,
  BUILTIN_SETTING_DEFINITIONS,
  ensureBuiltinSettingsRegistered,
} from "./registry";
export {
  AI_TASK_CATALOG,
  EXPERIMENTAL_FLAG_CATALOG,
  estimateRequestCostUsd,
  getDefaultExperimentalFlags,
  parseAiFallbackChain,
  parseAiTaskRouting,
  parseExperimentalFlags,
  redactSecretsInText,
  type AiCoreRole,
  type AiTaskDescriptor,
  type AiTaskId,
  type AiTaskRoutingEntry,
  type AiTaskRoutingMap,
  type ExperimentalFlagDescriptor,
  type ExperimentalFlagsMap,
} from "./ai-routing-types";
export {
  PROMPT_TEMPLATE_CATALOG,
  PROMPT_TEMPLATE_VARIABLES,
  getDefaultPromptTemplate,
  parsePromptTemplateOverrides,
  renderPromptTemplate,
  type PromptTemplateDescriptor,
  type PromptTemplateOverridesMap,
  type PromptTemplateTaskId,
} from "./prompt-template-types";
export {
  fetchDiagnosticsLogsApi,
  fetchDiagnosticsSummaryApi,
  manageDiagnosticsLogsApi,
  type DiagnosticsLogItem,
  type DiagnosticsSummaryData,
} from "./diagnostics-api";
export {
  PROVIDER_PRESETS,
  SAMPLING_PRESETS,
  FSRS_PRESETS,
  LEARNER_INSTRUCTION_CHIPS,
  findMatchingPreset,
  type CuratedModelItem,
  type ProviderPresetItem,
} from "./catalog";
export { SettingsRuntime, ReaderSettingsScope, usePreferences, usePreferenceDefault } from "./components/SettingsRuntime";
export { SettingsWorkspace } from "./components/SettingsWorkspace";
export { AiStatusOverviewBar } from "./components/AiStatusOverviewBar";
export { AiRoleRoutingBoard } from "./components/AiRoleRoutingBoard";
export { AiChatDefaultsSection } from "./components/AiChatDefaultsSection";
export { ProviderList } from "./components/ProviderList";
export { ProviderDrawer } from "./components/ProviderDrawer";
export { QuickAiSettingsSection } from "./components/QuickAiSettingsSection";
export { LearnerProfileSection } from "./components/LearnerProfileSection";
export { FsrsSettingsSection } from "./components/FsrsSettingsSection";
export {
  DEFAULT_FSRS_ADVANCED_SETTINGS,
  DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS,
  DEFAULT_RAG_SETTINGS,
  parseFsrsAdvancedSettings,
  parseKnowledgeWorkspaceSettings,
  parseRagSettings,
  type AudioLengthDefault,
  type FsrsAdvancedSettings,
  type FsrsLeechAction,
  type HighlightColorDefault,
  type KnowledgeWorkspaceSettings,
  type OcrLanguageMode,
  type QuizDifficultyDefault,
  type RagSettings,
  type VaultAttachmentDefaultView,
  type VaultSyncMode,
} from "./domain-settings-types";
export { AppearanceSection } from "./components/AppearanceSection";
export { ThemeStudioSection } from "./components/theme-studio/ThemeStudioSection";
export {
  CLASSIC_THEME_ID,
  CLASSIC_THEME_PALETTES,
  CURATED_UI_THEMES,
  DEFAULT_THEME_UI_STYLE,
  DEFAULT_UI_THEME_STUDIO_SETTINGS,
  MAX_CUSTOM_THEMES,
  THEME_STUDIO_CACHE_KEY,
  applyUiThemeStudioToDom,
  autoFixPaletteContrast,
  buildStudioCssVars,
  buildStudioDataAttrs,
  cacheStudioThemeSnapshot,
  classifyContrast,
  clearStudioDomTokens,
  contrastRatio,
  createCustomThemeFromSource,
  deriveAccentHover,
  deriveAccentSoft,
  deriveDefaultHighlights,
  evaluatePaletteContrast,
  findCuratedThemeById,
  findStudioThemeById,
  getAllStudioThemes,
  harmonizeSurfacesFromBase,
  isSafeHex6,
  isSafeHighlightColor,
  parseImportedThemePayload,
  parseUiThemeStudioSettings,
  pickAccessibleForeground,
  resolveActiveStudioTheme,
  sanitizeCustomTheme,
  serializeThemeExport,
  type ContrastCheckItem,
  type ContrastLevel,
  type ThemeAtmosphere,
  type ThemeAtmosphereIntensity,
  type ThemeBaseMode,
  type ThemeBorderContrast,
  type ThemeCategory,
  type ThemeExportBundle,
  type ThemeFontChoice,
  type ThemePaletteTokens,
  type ThemeRadiusScale,
  type ThemeScrollbarStyle,
  type ThemeSurfaceStyle,
  type ThemeUiStyleTokens,
  type UiThemeDefinition,
  type UiThemeStudioSettings,
} from "./theme-studio";
export {
  BUILTIN_PROFILE_PRESETS,
  DEFAULT_APP_APPEARANCE_SETTINGS,
  GLOBAL_ACCENT_PRESETS,
  KEYBINDING_CATALOG,
  applyGlobalAppearanceTokens,
  buildGlobalAccentVars,
  findKeybindingConflicts,
  getEffectiveKeybindings,
  matchesShortcut,
  isValidHexColor,
  normalizeShortcutLabel,
  parseAppAppearanceSettings,
  parseKeybindingsMap,
  type AppAppearanceSettings,
  type AppFontFamilyMode,
  type BuiltinProfilePreset,
  type GlobalAccentMode,
  type KeybindingActionId,
  type KeybindingDescriptor,
  type KeybindingsMap,
  type UiDensityMode,
} from "./appearance-keybindings-types";
export { RagIngestionSettingsSection } from "./components/RagIngestionSettingsSection";
export { FsrsAdvancedSettingsSection } from "./components/FsrsAdvancedSettingsSection";
export { KnowledgeWorkspaceSettingsSection } from "./components/KnowledgeWorkspaceSettingsSection";
export { GlobalAppearanceControls } from "./components/GlobalAppearanceControls";
export { KeybindingsSection } from "./components/KeybindingsSection";
export * from "./ai-tasks";
export { ScopeOverridesSection } from "./components/ScopeOverridesSection";
export { AiTaskRoutingSection } from "./components/AiTaskRoutingSection";
export { PromptTemplatesSection } from "./components/PromptTemplatesSection";
export { DiagnosticsSection } from "./components/DiagnosticsSection";
export { ChatMemorySettingsSection } from "./components/chat/ChatMemorySettingsSection";
export { ChatGeneralSettingsSection } from "./components/chat/ChatGeneralSettingsSection";
export { ChatToolsSettingsSection } from "./components/chat/ChatToolsSettingsSection";
export { ChatRulesSettingsSection } from "./components/chat/ChatRulesSettingsSection";
export { ChatWorkflowsSettingsSection } from "./components/chat/ChatWorkflowsSettingsSection";
export { ChatAppearanceSettingsSection } from "./components/chat/ChatAppearanceSettingsSection";
export {
  DEFAULT_AI_GOVERNANCE_SETTINGS,
  DEFAULT_SECURITY_POLICY_SETTINGS,
  DEFAULT_SYSTEM_MAINTENANCE_SETTINGS,
  applyCustomRedactionPatterns,
  domainMatchesPattern,
  evaluateDomainAgainstNetworkPolicy,
  parseAiGovernanceSettings,
  parseSecurityPolicySettings,
  parseSystemMaintenanceSettings,
  type AiBudgetEnforcementMode,
  type AiBudgetSnapshotDTO,
  type AiGovernanceSettings,
  type ConfigHealthCheckItem,
  type ControlCenterSnapshotDTO,
  type EncryptionKeyHealthDTO,
  type HealthCheckSeverity,
  type ModelPricingOverride,
  type OrphanFileItemDTO,
  type OutboundNetworkPolicyMode,
  type ProviderCircuitStatusDTO,
  type SecurityPolicySettings,
  type SettingsAuditLogItemDTO,
  type SystemMaintenanceSettings,
  type SystemMaintenanceSnapshotDTO,
} from "./governance-types";
export {
  fetchControlCenterSnapshotApi,
  runControlCenterRepairApi,
  fetchMaintenanceSnapshotApi,
  runMaintenanceActionApi,
  fetchSettingsAuditLogsApi,
  rollbackSettingsAuditApi,
  pruneSettingsAuditApi,
} from "./control-center-api";
export { AiGovernanceSection } from "./components/AiGovernanceSection";
export { SecurityPoliciesSection } from "./components/SecurityPoliciesSection";
export { SystemEngineSection } from "./components/SystemEngineSection";
export { AuditHealthSection } from "./components/AuditHealthSection";
export { AgentGovernanceSection } from "./components/AgentGovernanceSection";
export { ControlCenterOverviewBand } from "./components/ControlCenterOverviewBand";
