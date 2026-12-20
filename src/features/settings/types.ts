import {
  DEFAULT_PROVIDER_OPTIONS,
  type AiProviderOptions,
} from "@/lib/ai/provider-options";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ProviderModelEntry } from "@/lib/ai/provider-models";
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

export type ProviderProtocol =
  | "openai-compatible"
  | "openai"
  | "google"
  | "anthropic";

export type SettingsTabId = "ai" | "profile" | "study" | "appearance";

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
}

export interface DiscoveredModelOption {
  id: string;
  label: string;
  kind: "chat" | "embedding";
  ownedBy?: string;
}

export const AI_SETTINGS_UPDATED_EVENT = "pw:ai-settings-updated";

export function emitAiSettingsUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(AI_SETTINGS_UPDATED_EVENT));
  }
}

export interface AppSettingsValues {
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
}

export const DEFAULT_APP_SETTINGS: AppSettingsValues = {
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
