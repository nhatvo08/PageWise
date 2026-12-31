import {
  DEFAULT_PROVIDER_OPTIONS,
  type AiProviderOptions,
} from "@/lib/ai/provider-options";
import type { AiFailureSource } from "@/lib/ai/provider-error";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ProviderModelEntry } from "@/lib/ai/provider-models";
import {
  DEFAULT_CHAT_ROUTING_CONFIG,
  parseChatRoutingConfig,
  type ChatRoutingConfig,
} from "@/lib/ai/chat-router";
import {
  clampTtsRate,
  DEFAULT_CHAT_APPEARANCE,
  DEFAULT_WORKSPACE_TOOL_PERMISSIONS,
  parseChatAppearance,
  parseChatCustomRules,
  parseChatMemoryItems,
  parseChatCustomSlashCommands,
  parseDisabledSlashCommands,
  parseMessageDensity,
  parseReasoningDefault,
  parseSendKeyMode,
  parseWorkspaceToolPermissions,
  type ChatAppearanceSettings,
  type ChatCustomRule,
  type ChatMemoryItem,
  type ChatCustomSlashCommand,
  type ChatMessageDensity,
  type ChatReasoningDefault,
  type ChatSendKeyMode,
  type WorkspaceToolPermissions,
} from "./chat-settings-types";
import {
  DEFAULT_QUICK_AI_SETTINGS,
  parseQuickAiSettings,
  type QuickAiSettings,
} from "./quick-ai-settings";
import {
  getDefaultExperimentalFlags,
  parseAiFallbackChain,
  parseAiTaskRouting,
  parseExperimentalFlags,
  type AiTaskRoutingMap,
  type ExperimentalFlagsMap,
} from "./ai-routing-types";
import {
  parsePromptTemplateOverrides,
  type PromptTemplateOverridesMap,
} from "./prompt-template-types";
import {
  DEFAULT_FSRS_ADVANCED_SETTINGS,
  DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS,
  DEFAULT_RAG_SETTINGS,
  parseFsrsAdvancedSettings,
  parseKnowledgeWorkspaceSettings,
  parseRagSettings,
  type FsrsAdvancedSettings,
  type KnowledgeWorkspaceSettings,
  type RagSettings,
} from "./domain-settings-types";
import {
  DEFAULT_APP_APPEARANCE_SETTINGS,
  parseAppAppearanceSettings,
  parseKeybindingsMap,
  type AppAppearanceSettings,
  type KeybindingsMap,
} from "./appearance-keybindings-types";
import {
  DEFAULT_UI_THEME_STUDIO_SETTINGS,
  parseUiThemeStudioSettings,
  type UiThemeStudioSettings,
} from "./theme-studio";
import {
  DEFAULT_AI_GOVERNANCE_SETTINGS,
  DEFAULT_SECURITY_POLICY_SETTINGS,
  DEFAULT_SYSTEM_MAINTENANCE_SETTINGS,
  parseAiGovernanceSettings,
  parseSecurityPolicySettings,
  parseSystemMaintenanceSettings,
  type AiGovernanceSettings,
  type SecurityPolicySettings,
  type SystemMaintenanceSettings,
} from "./governance-types";

import type { FeatureValues } from "./feature-catalog";
import { parseFeatureValues } from "./feature-values";

export type ProviderProtocol =
  | "openai-compatible"
  | "openai"
  | "google"
  | "anthropic";

/** Section ids are extensible. Existing URLs retain their short aliases. */
export type SettingsTabId = string;

export type SaveIndicatorState = "idle" | "saving" | "saved" | "error";

export interface ProviderRow {
  id: string;
  providerKey: string;
  name: string;
  providerType: ProviderProtocol;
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
  isDefaultVision: boolean;
  options: AiProviderOptions;
  models: ProviderModelEntry[];
  capabilities?: ModelCapabilities;
}

export interface ProviderFormState {
  id: string;
  providerKey: string;
  name: string;
  providerType: ProviderProtocol;
  baseUrl: string;
  apiKey: string;
  clearApiKey: boolean;
  hasExistingApiKey: boolean;
  model: string;
  embeddingModel: string;
  temperature: number;
  maxTokens: number;
  isDefaultChat: boolean;
  isDefaultFast: boolean;
  isDefaultEmbedding: boolean;
  isDefaultVision: boolean;
  options: AiProviderOptions;
  models: ProviderModelEntry[];
  capabilities?: ModelCapabilities;
}

export interface ProviderTestResult {
  id: string;
  kind: "chat" | "embedding";
  ok: boolean;
  message: string;
  source?: AiFailureSource;
}

export interface DiscoveredModelOption {
  id: string;
  label: string;
  kind: "chat" | "embedding";
  ownedBy?: string;
}

export const AI_SETTINGS_UPDATED_EVENT = "pw:ai-settings-updated";

export function emitAiSettingsUpdated(patch?: Partial<AppSettingsValues>): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(AI_SETTINGS_UPDATED_EVENT, { detail: { patch } }));
  }
}

export interface AppSettingsValues extends FeatureValues {
  dailyGoalMinutes: number;
  learnerLevel: "beginner" | "intermediate" | "advanced";
  explanationStyle: "concise" | "balanced" | "academic";
  preserveEnglishTerms: boolean;
  customStudyInstructions: string;
  fsrsDailyNewLimit: number;
  fsrsDailyReviewLimit: number;
  fsrsLeechThreshold: number;
  fsrsBurySiblings: boolean;
  chatDefaultProviderId: string;
  chatCompareProviderId: string;
  chatDefaultAssistantId: string;
  chatGlobalSystemPrompt: string;
  chatDefaultWebSearch: boolean;
  chatDefaultUrlContext: boolean;
  chatDefaultCodeExecution: boolean;
  chatDefaultWorkspaceTools: boolean;
  chatUseLearnerProfile: boolean;
  chatAutoTitle: boolean;
  chatDefaultReasoningEffort: ChatReasoningDefault;
  chatSendKey: ChatSendKeyMode;
  chatAutoOpenArtifacts: boolean;
  chatAutoApproveSafeWrites: boolean;
  chatMessageDensity: ChatMessageDensity;
  chatTtsRate: number;
  chatAutoReadReplies: boolean;
  chatWorkspaceToolPermissions: WorkspaceToolPermissions;
  chatCustomRules: ChatCustomRule[];
  chatMemoryItems: ChatMemoryItem[];
  chatCustomSlashCommands: ChatCustomSlashCommand[];
  chatDisabledSlashCommands: string[];
  chatAppearance: ChatAppearanceSettings;
  chatRoutingConfig: ChatRoutingConfig;
  quickAiSettings: QuickAiSettings;
  aiTaskRouting: AiTaskRoutingMap;
  aiFallbackChain: string[];
  aiMaxRetries: number;
  aiRequestTimeoutSec: number;
  promptTemplateOverrides: PromptTemplateOverridesMap;
  diagDebugPayloadLogging: boolean;
  diagLogRetentionDays: number;
  diagLogMaxEntries: number;
  experimentalFlags: ExperimentalFlagsMap;
  ragSettings: RagSettings;
  fsrsAdvancedSettings: FsrsAdvancedSettings;
  knowledgeWorkspaceSettings: KnowledgeWorkspaceSettings;
  appAppearanceSettings: AppAppearanceSettings;
  uiThemeStudio: UiThemeStudioSettings;
  keybindingsMap: KeybindingsMap;
  aiGovernanceSettings: AiGovernanceSettings;
  securityPolicySettings: SecurityPolicySettings;
  systemMaintenanceSettings: SystemMaintenanceSettings;
}

export const DEFAULT_APP_SETTINGS: AppSettingsValues = {
  ...parseFeatureValues({}),
  dailyGoalMinutes: 30,
  learnerLevel: "intermediate",
  explanationStyle: "balanced",
  preserveEnglishTerms: true,
  customStudyInstructions: "",
  fsrsDailyNewLimit: 20,
  fsrsDailyReviewLimit: 150,
  fsrsLeechThreshold: 5,
  fsrsBurySiblings: true,
  chatDefaultProviderId: "",
  chatCompareProviderId: "",
  chatDefaultAssistantId: "general",
  chatGlobalSystemPrompt: "",
  chatDefaultWebSearch: false,
  chatDefaultUrlContext: false,
  chatDefaultCodeExecution: false,
  chatDefaultWorkspaceTools: true,
  chatUseLearnerProfile: true,
  chatAutoTitle: true,
  chatDefaultReasoningEffort: "auto",
  chatSendKey: "enter",
  chatAutoOpenArtifacts: false,
  chatAutoApproveSafeWrites: false,
  chatMessageDensity: "comfortable",
  chatTtsRate: 1.0,
  chatAutoReadReplies: false,
  chatWorkspaceToolPermissions: { ...DEFAULT_WORKSPACE_TOOL_PERMISSIONS },
  chatCustomRules: [],
  chatMemoryItems: [],
  chatCustomSlashCommands: [],
  chatDisabledSlashCommands: [],
  chatAppearance: { ...DEFAULT_CHAT_APPEARANCE },
  chatRoutingConfig: { ...DEFAULT_CHAT_ROUTING_CONFIG },
  quickAiSettings: {
    ...DEFAULT_QUICK_AI_SETTINGS,
    actionMaxTokens: { ...DEFAULT_QUICK_AI_SETTINGS.actionMaxTokens },
    visibleActions: { ...DEFAULT_QUICK_AI_SETTINGS.visibleActions },
  },
  aiTaskRouting: {},
  aiFallbackChain: [],
  aiMaxRetries: 1,
  aiRequestTimeoutSec: 60,
  promptTemplateOverrides: {},
  diagDebugPayloadLogging: false,
  diagLogRetentionDays: 7,
  diagLogMaxEntries: 500,
  experimentalFlags: getDefaultExperimentalFlags(),
  ragSettings: { ...DEFAULT_RAG_SETTINGS },
  fsrsAdvancedSettings: { ...DEFAULT_FSRS_ADVANCED_SETTINGS },
  knowledgeWorkspaceSettings: { ...DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS },
  appAppearanceSettings: { ...DEFAULT_APP_APPEARANCE_SETTINGS },
  uiThemeStudio: { ...DEFAULT_UI_THEME_STUDIO_SETTINGS, customThemes: [] },
  keybindingsMap: {},
  aiGovernanceSettings: {
    ...DEFAULT_AI_GOVERNANCE_SETTINGS,
    customModelPricing: {},
  },
  securityPolicySettings: {
    ...DEFAULT_SECURITY_POLICY_SETTINGS,
    networkDomains: [],
    customRedactionPatterns: [],
  },
  systemMaintenanceSettings: { ...DEFAULT_SYSTEM_MAINTENANCE_SETTINGS },
};

function parseBoolSetting(
  raw: string | undefined,
  fallback: boolean
): boolean {
  if (raw === undefined) return fallback;
  return raw !== "false" && raw !== "0" && raw !== "";
}

export function parseAppSettingsRecord(
  raw: Record<string, string>
): AppSettingsValues {
  return {
    ...parseFeatureValues(raw),
    dailyGoalMinutes: Number(raw.dailyGoalMinutes) || 30,
    learnerLevel:
      (raw.learnerLevel as AppSettingsValues["learnerLevel"]) || "intermediate",
    explanationStyle:
      (raw.explanationStyle as AppSettingsValues["explanationStyle"]) ||
      "balanced",
    preserveEnglishTerms: parseBoolSetting(raw.preserveEnglishTerms, true),
    customStudyInstructions: raw.customStudyInstructions ?? "",
    fsrsDailyNewLimit:
      raw.fsrsDailyNewLimit !== undefined &&
      Number.isFinite(Number(raw.fsrsDailyNewLimit))
        ? Number(raw.fsrsDailyNewLimit)
        : 20,
    fsrsDailyReviewLimit:
      raw.fsrsDailyReviewLimit !== undefined &&
      Number.isFinite(Number(raw.fsrsDailyReviewLimit))
        ? Number(raw.fsrsDailyReviewLimit)
        : 150,
    fsrsLeechThreshold:
      raw.fsrsLeechThreshold !== undefined &&
      Number.isFinite(Number(raw.fsrsLeechThreshold))
        ? Number(raw.fsrsLeechThreshold)
        : 5,
    fsrsBurySiblings: parseBoolSetting(raw.fsrsBurySiblings, true),
    chatDefaultProviderId: raw.chatDefaultProviderId ?? "",
    chatCompareProviderId: raw.chatCompareProviderId ?? "",
    chatDefaultAssistantId: raw.chatDefaultAssistantId || "general",
    chatGlobalSystemPrompt: raw.chatGlobalSystemPrompt ?? "",
    chatDefaultWebSearch: parseBoolSetting(raw.chatDefaultWebSearch, false),
    chatDefaultUrlContext: parseBoolSetting(raw.chatDefaultUrlContext, false),
    chatDefaultCodeExecution: parseBoolSetting(
      raw.chatDefaultCodeExecution,
      false
    ),
    chatDefaultWorkspaceTools: parseBoolSetting(
      raw.chatDefaultWorkspaceTools,
      true
    ),
    chatUseLearnerProfile: parseBoolSetting(raw.chatUseLearnerProfile, true),
    chatAutoTitle: parseBoolSetting(raw.chatAutoTitle, true),
    chatDefaultReasoningEffort: parseReasoningDefault(
      raw.chatDefaultReasoningEffort
    ),
    chatSendKey: parseSendKeyMode(raw.chatSendKey),
    chatAutoOpenArtifacts: parseBoolSetting(raw.chatAutoOpenArtifacts, false),
    chatAutoApproveSafeWrites: parseBoolSetting(
      raw.chatAutoApproveSafeWrites,
      false
    ),
    chatMessageDensity: parseMessageDensity(raw.chatMessageDensity),
    chatTtsRate: clampTtsRate(raw.chatTtsRate),
    chatAutoReadReplies: parseBoolSetting(raw.chatAutoReadReplies, false),
    chatWorkspaceToolPermissions: parseWorkspaceToolPermissions(
      raw.chatWorkspaceToolPermissions
    ),
    chatCustomRules: parseChatCustomRules(raw.chatCustomRules),
    chatMemoryItems: parseChatMemoryItems(raw.chatMemoryItems),
    chatCustomSlashCommands: parseChatCustomSlashCommands(
      raw.chatCustomSlashCommands
    ),
    chatDisabledSlashCommands: parseDisabledSlashCommands(
      raw.chatDisabledSlashCommands
    ),
    chatAppearance: parseChatAppearance(raw.chatAppearance),
    chatRoutingConfig: parseChatRoutingConfig(raw.chatRoutingConfig),
    quickAiSettings: parseQuickAiSettings(raw.quickAiSettings),
    aiTaskRouting: parseAiTaskRouting(raw.aiTaskRouting),
    aiFallbackChain: parseAiFallbackChain(raw.aiFallbackChain),
    aiMaxRetries:
      raw.aiMaxRetries !== undefined && Number.isFinite(Number(raw.aiMaxRetries))
        ? Math.max(0, Math.min(5, Math.trunc(Number(raw.aiMaxRetries))))
        : 1,
    aiRequestTimeoutSec:
      raw.aiRequestTimeoutSec !== undefined &&
      Number.isFinite(Number(raw.aiRequestTimeoutSec))
        ? Math.trunc(Number(raw.aiRequestTimeoutSec)) <= 0
          ? 0
          : Math.max(10, Math.min(3600, Math.trunc(Number(raw.aiRequestTimeoutSec))))
        : 60,
    promptTemplateOverrides: parsePromptTemplateOverrides(
      raw.promptTemplateOverrides
    ),
    diagDebugPayloadLogging: parseBoolSetting(raw.diagDebugPayloadLogging, false),
    diagLogRetentionDays:
      raw.diagLogRetentionDays !== undefined &&
      Number.isFinite(Number(raw.diagLogRetentionDays))
        ? Math.max(1, Math.min(90, Math.trunc(Number(raw.diagLogRetentionDays))))
        : 7,
    diagLogMaxEntries:
      raw.diagLogMaxEntries !== undefined &&
      Number.isFinite(Number(raw.diagLogMaxEntries))
        ? Math.max(50, Math.min(5000, Math.trunc(Number(raw.diagLogMaxEntries))))
        : 500,
    experimentalFlags: parseExperimentalFlags(raw.experimentalFlags),
    ragSettings: parseRagSettings(raw.ragSettings),
    fsrsAdvancedSettings: parseFsrsAdvancedSettings(raw.fsrsAdvancedSettings),
    knowledgeWorkspaceSettings: parseKnowledgeWorkspaceSettings(
      raw.knowledgeWorkspaceSettings
    ),
    appAppearanceSettings: parseAppAppearanceSettings(raw.appAppearanceSettings),
    uiThemeStudio: parseUiThemeStudioSettings(raw.uiThemeStudio),
    keybindingsMap: parseKeybindingsMap(raw.keybindingsMap),
    aiGovernanceSettings: parseAiGovernanceSettings(raw.aiGovernanceSettings),
    securityPolicySettings: parseSecurityPolicySettings(raw.securityPolicySettings),
    systemMaintenanceSettings: parseSystemMaintenanceSettings(raw.systemMaintenanceSettings),
  };
}

export function createEmptyProviderForm(): ProviderFormState {
  return {
    id: "",
    providerKey: "",
    name: "",
    providerType: "openai-compatible",
    baseUrl: "",
    apiKey: "",
    clearApiKey: false,
    hasExistingApiKey: false,
    model: "",
    embeddingModel: "",
    temperature: 0.4,
    maxTokens: 4096,
    isDefaultChat: false,
    isDefaultFast: false,
    isDefaultEmbedding: false,
    isDefaultVision: false,
    options: {
      ...DEFAULT_PROVIDER_OPTIONS,
      customHeaders: {},
      customBody: {},
      customQueryParams: {},
      stopSequences: [],
    },
    models: [],
  };
}

export const EMPTY_PROVIDER_FORM: ProviderFormState = createEmptyProviderForm();
