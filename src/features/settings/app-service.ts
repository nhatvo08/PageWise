import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { recordSettingsAudit } from "./audit-service";
import { featureSchemas } from "./feature-values";
import { parseSecurityPolicySettings } from "./governance-types";

const updateAppSettingsSchema = z.object({
  ...Object.fromEntries(Object.entries(featureSchemas).map(([key, schema]) => [key, schema.optional()])),
  theme: z.enum(["light", "dark", "sepia"]).optional(),
  locale: z.enum(["vi", "en"]).optional(),
  workspaceMode: z.enum(["study", "workspace"]).optional(),
  defaultLearningMode: z.enum(["deep_mastery", "exam_cram"]).optional(),
  onboardingLearningModeDone: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  dailyGoalMinutes: z.coerce.number().int().min(5).max(480).optional(),
  learnerLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  explanationStyle: z.enum(["concise", "balanced", "academic"]).optional(),
  preserveEnglishTerms: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  customStudyInstructions: z.string().max(1200).optional(),
  fsrsDailyNewLimit: z.coerce.number().int().min(0).max(500).optional(),
  fsrsDailyReviewLimit: z.coerce.number().int().min(1).max(2000).optional(),
  fsrsLeechThreshold: z.coerce.number().int().min(2).max(30).optional(),
  fsrsBurySiblings: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatDefaultProviderId: z.string().max(120).optional(),
  chatCompareProviderId: z.string().max(120).optional(),
  chatDefaultAssistantId: z.string().max(120).optional(),
  chatGlobalSystemPrompt: z.string().max(4000).optional(),
  chatDefaultWebSearch: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatDefaultUrlContext: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatDefaultCodeExecution: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatDefaultWorkspaceTools: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatUseLearnerProfile: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatAutoTitle: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatDefaultReasoningEffort: z
    .enum(["auto", "none", "minimal", "low", "medium", "high"])
    .optional(),
  chatSendKey: z.enum(["enter", "ctrl_enter"]).optional(),
  chatAutoOpenArtifacts: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatAutoApproveSafeWrites: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatMessageDensity: z.enum(["comfortable", "compact"]).optional(),
  chatTtsRate: z.coerce.number().min(0.75).max(2.0).optional(),
  chatAutoReadReplies: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatWorkspaceToolPermissions: z.string().max(1000).optional(),
  chatCustomRules: z.string().max(48_000).optional(),
  chatRoutingConfig: z.string().max(4000).optional(),
  chatMemoryItems: z.string().max(96_000).optional(),
  chatCustomSlashCommands: z.string().max(48_000).optional(),
  chatDisabledSlashCommands: z.string().max(4000).optional(),
  chatAppearance: z.string().max(4000).optional(),
  quickAiSettings: z.string().max(4000).optional(),
  aiTaskRouting: z.string().max(128_000).optional(),
  aiFallbackChain: z.string().max(4000).optional(),
  aiMaxRetries: z.coerce.number().int().min(0).max(5).optional(),
  aiRequestTimeoutSec: z.coerce
    .number()
    .int()
    .refine((v) => v === 0 || (v >= 10 && v <= 3600), {
      message: "Timeout must be 0 (unlimited) or between 10 and 3600 seconds",
    })
    .optional(),
  promptTemplateOverrides: z.string().max(48_000).optional(),
  diagDebugPayloadLogging: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  diagLogRetentionDays: z.coerce.number().int().min(1).max(90).optional(),
  diagLogMaxEntries: z.coerce.number().int().min(50).max(5000).optional(),
  experimentalFlags: z.string().max(4000).optional(),
  ragSettings: z.string().max(4000).optional(),
  fsrsAdvancedSettings: z.string().max(4000).optional(),
  knowledgeWorkspaceSettings: z.string().max(4000).optional(),
  appAppearanceSettings: z.string().max(4000).optional(),
  uiThemeStudio: z.string().max(96_000).optional(),
  keybindingsMap: z.string().max(4000).optional(),
  aiGovernanceSettings: z.string().max(16_000).optional(),
  securityPolicySettings: z.string().max(16_000).optional(),
  systemMaintenanceSettings: z.string().max(4000).optional(),
});

export function saveAppSettings(raw: unknown) {
  const parsed = updateAppSettingsSchema.parse(raw);
  const db = getDb();
  const existingSecRow = db
    .select({ value: schema.appSettings.value })
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "securityPolicySettings"))
    .get();
  const effectiveSec = parseSecurityPolicySettings(
    parsed.securityPolicySettings ?? existingSecRow?.value
  );

  // Enforce Master Capability Locks set in /settings -> Security Policies
  const tryingEnableDebug =
    parsed.diagDebugPayloadLogging === true || parsed.diagDebugPayloadLogging === "true";
  if (effectiveSec.lockDebugPayloadLogging && tryingEnableDebug) {
    throw new ApiError(
      403,
      "Debug payload logging is locked by Security Policy in /settings.",
      "SECURITY_POLICY_LOCKED"
    );
  }
  const tryingEnableLocal =
    (parsed as Record<string, unknown>).sandboxEnableLocalRuntime === true ||
    (parsed as Record<string, unknown>).sandboxEnableLocalRuntime === "true";
  if (effectiveSec.lockLocalRuntime && tryingEnableLocal) {
    throw new ApiError(
      403,
      "Local Runtime is locked by Security Policy in /settings.",
      "SECURITY_POLICY_LOCKED"
    );
  }

  const now = Date.now();
  const before: Record<string, string | null> = {};
  const after: Record<string, string | null> = {};

  db.transaction((tx) => {
    for (const [key, value] of Object.entries(parsed)) {
      if (value === undefined) continue;
      const prev = tx
        .select({ value: schema.appSettings.value })
        .from(schema.appSettings)
        .where(eq(schema.appSettings.key, key))
        .get();
      before[key] = prev?.value ?? null;
      const strVal = String(value);
      after[key] = strVal;
      const row = { value: strVal, updatedAt: now };
      tx.insert(schema.appSettings)
        .values({ key, ...row })
        .onConflictDoUpdate({ target: schema.appSettings.key, set: row })
        .run();
    }
    // If a master lock was just enabled, immediately turn off locked flags
    if (effectiveSec.lockDebugPayloadLogging) {
      const prev = tx
        .select({ value: schema.appSettings.value })
        .from(schema.appSettings)
        .where(eq(schema.appSettings.key, "diagDebugPayloadLogging"))
        .get();
      if (prev && prev.value !== "false") {
        before.diagDebugPayloadLogging = prev.value;
        after.diagDebugPayloadLogging = "false";
        tx.insert(schema.appSettings)
          .values({ key: "diagDebugPayloadLogging", value: "false", updatedAt: now })
          .onConflictDoUpdate({
            target: schema.appSettings.key,
            set: { value: "false", updatedAt: now },
          })
          .run();
      }
    }
    if (effectiveSec.lockLocalRuntime) {
      const prev = tx
        .select({ value: schema.appSettings.value })
        .from(schema.appSettings)
        .where(eq(schema.appSettings.key, "sandboxEnableLocalRuntime"))
        .get();
      if (prev && prev.value !== "false") {
        before.sandboxEnableLocalRuntime = prev.value;
        after.sandboxEnableLocalRuntime = "false";
        tx.insert(schema.appSettings)
          .values({ key: "sandboxEnableLocalRuntime", value: "false", updatedAt: now })
          .onConflictDoUpdate({
            target: schema.appSettings.key,
            set: { value: "false", updatedAt: now },
          })
          .run();
      }
    }
  });

  recordSettingsAudit({
    action: "save",
    source: "settings-api",
    before,
    after,
  });
}
