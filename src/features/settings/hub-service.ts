import { clipperKey } from "./clipper-service";
import { WEB_SEARCH_SECRET_KEY } from "@/lib/ai/web-search";
import { and, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  resolveLayeredValue,
  settingsRegistry,
  type ResolvedSetting,
} from "@/core";
import "./registry";
import {mergedSettingJson} from "./ai-routing-types";

function resolveHubValue(key:string,layers:Parameters<typeof resolveLayeredValue<string>>[1]){
  const resolved=resolveLayeredValue<string>(key,layers);
  if(key!=="aiTaskRouting"&&key!=="promptTemplateOverrides")return resolved;
  return {...resolved,value:mergedSettingJson(key,layers.global,layers.course,layers.document)};
}
import { featureSchemas, parseFeatureValues } from "./feature-values";
import { isSecretSettingKey } from "./governance-types";
import type { SettingOverrideScope } from "./hub-schemas";
import { recordSettingsAudit } from "./audit-service";

export { isSecretSettingKey };

/** Allowed keys in `app_settings` defaults map (100% compatible with /api/settings/app). */
const DEFAULT_APP_SETTINGS_RECORD: Record<string, string> = {
  ...Object.fromEntries(Object.entries(parseFeatureValues({})).map(([key, v]) => [key, String(v)])),
  theme: "light",
  locale: "vi",
  dailyGoalMinutes: "30",
  learnerLevel: "intermediate",
  explanationStyle: "balanced",
  preserveEnglishTerms: "true",
  customStudyInstructions: "",
  fsrsDailyNewLimit: "20",
  fsrsDailyReviewLimit: "150",
  fsrsLeechThreshold: "5",
  fsrsBurySiblings: "true",
  chatDefaultProviderId: "",
  chatCompareProviderId: "",
  chatDefaultAssistantId: "general",
  chatGlobalSystemPrompt: "",
  chatDefaultWebSearch: "false",
  chatDefaultUrlContext: "false",
  chatDefaultCodeExecution: "false",
  chatDefaultWorkspaceTools: "true",
  "chat.extensions.autoApproveSafe": "false",
  "chat.extensions.enableCli": "false",
  "chat.extensions.metaTools": "true",
  "chat.extensions.commands": '["git"]',
  "chat.extensions.folder": "data",
  chatUseLearnerProfile: "true",
  chatAutoTitle: "true",
  chatDefaultReasoningEffort: "auto",
  chatSendKey: "enter",
  chatAutoOpenArtifacts: "false",
  chatAutoApproveSafeWrites: "false",
  chatMessageDensity: "comfortable",
  chatTtsRate: "1",
  chatAutoReadReplies: "false",
  chatWorkspaceToolPermissions: JSON.stringify({
    library: true,
    notes: true,
    courses: true,
    proposeWrites: true,
  }),
  chatCustomRules: "[]",
  chatMemoryItems: "[]",
  chatCustomSlashCommands: "[]",
  chatDisabledSlashCommands: "[]",
  chatAppearance: "{}",
  chatRoutingConfig: "{}",
  quickAiSettings: "{}",
  aiTaskRouting: "{}",
  aiFallbackChain: "[]",
  aiMaxRetries: "1",
  aiRequestTimeoutSec: "60",
  promptTemplateOverrides: "{}",
  diagDebugPayloadLogging: "false",
  diagLogRetentionDays: "7",
  diagLogMaxEntries: "500",
  experimentalFlags: "{}",
  ragSettings: "{}",
  fsrsAdvancedSettings: "{}",
  knowledgeWorkspaceSettings: "{}",
  appAppearanceSettings: "{}",
  uiThemeStudio: "{}",
  keybindingsMap: "{}",
  aiGovernanceSettings: "{}",
  securityPolicySettings: "{}",
  systemMaintenanceSettings: "{}",
};

function stringifySettingValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "boolean" || typeof value === "number") {
    return String(value);
  }
  if (value === null || value === undefined) return "";
  return JSON.stringify(value);
}

/** Strips any secret/credential keys before exporting or saving a profile snapshot. */
export function stripSecretsFromSettings(
  input: Record<string, unknown>
): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [key, val] of Object.entries(input)) {
    if (val === undefined) continue;
    if (isSecretSettingKey(key)) continue;
    clean[key] = stringifySettingValue(val);
  }
  return clean;
}

export function getRawGlobalSettingsMap(): Record<string, string> {
  const db = getDb();
  const rows = db.select().from(schema.appSettings).all();
  const map: Record<string, string> = { ...DEFAULT_APP_SETTINGS_RECORD };
  for (const row of rows) {
    if (row.key !== clipperKey && row.key !== WEB_SEARCH_SECRET_KEY) {
      map[row.key] = row.value;
    }
  }
  return map;
}

export function getStoredGlobalOverridesMap(): Record<string, string> {
  const db = getDb();
  const rows = db.select().from(schema.appSettings).all();
  const map: Record<string, string> = {};
  for (const row of rows) {
    if (row.key !== clipperKey && row.key !== WEB_SEARCH_SECRET_KEY) {
      map[row.key] = row.value;
    }
  }
  return map;
}

export function getScopeOverridesMap(
  scope: SettingOverrideScope,
  scopeId: string
): Record<string, string> {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.settingsOverrides)
    .where(
      and(
        eq(schema.settingsOverrides.scope, scope),
        eq(schema.settingsOverrides.scopeId, scopeId)
      )
    )
    .all();
  const map: Record<string, string> = {};
  for (const row of rows) {
    if (row.key !== clipperKey && row.key !== WEB_SEARCH_SECRET_KEY) {
      map[row.key] = row.value;
    }
  }
  return map;
}

export function upsertScopeOverride(
  scope: SettingOverrideScope,
  scopeId: string,
  key: string,
  value: string | number | boolean
): { id: string; scope: SettingOverrideScope; scopeId: string; key: string; value: string; updatedAt: number } {
  const db = getDb();
  const now = Date.now();
  const strVal = stringifySettingValue(value);
  const id = `${scope}:${scopeId}:${key}`;
  const prev = db
    .select({ value: schema.settingsOverrides.value })
    .from(schema.settingsOverrides)
    .where(
      and(
        eq(schema.settingsOverrides.scope, scope),
        eq(schema.settingsOverrides.scopeId, scopeId),
        eq(schema.settingsOverrides.key, key)
      )
    )
    .get();
  db.insert(schema.settingsOverrides)
    .values({ id, scope, scopeId, key, value: strVal, updatedAt: now })
    .onConflictDoUpdate({
      target: [
        schema.settingsOverrides.scope,
        schema.settingsOverrides.scopeId,
        schema.settingsOverrides.key,
      ],
      set: { value: strVal, updatedAt: now },
    })
    .run();
  recordSettingsAudit({
    action: "override_set",
    source: "scope-overrides",
    scope,
    scopeId,
    before: { [key]: prev?.value ?? null },
    after: { [key]: strVal },
  });
  return { id, scope, scopeId, key, value: strVal, updatedAt: now };
}

export function deleteScopeOverride(
  scope: SettingOverrideScope,
  scopeId: string,
  key: string
): boolean {
  const db = getDb();
  const prev = db
    .select({ value: schema.settingsOverrides.value })
    .from(schema.settingsOverrides)
    .where(
      and(
        eq(schema.settingsOverrides.scope, scope),
        eq(schema.settingsOverrides.scopeId, scopeId),
        eq(schema.settingsOverrides.key, key)
      )
    )
    .get();
  const result = db
    .delete(schema.settingsOverrides)
    .where(
      and(
        eq(schema.settingsOverrides.scope, scope),
        eq(schema.settingsOverrides.scopeId, scopeId),
        eq(schema.settingsOverrides.key, key)
      )
    )
    .run();
  if (result.changes > 0 && prev) {
    recordSettingsAudit({
      action: "override_delete",
      source: "scope-overrides",
      scope,
      scopeId,
      before: { [key]: prev.value },
      after: { [key]: null },
    });
  }
  return result.changes > 0;
}

/**
 * Resolves a single setting across layers:
 *   Schema Default -> Global (app_settings) -> Course Override -> Document Override
 */
export function resolveSetting(
  key: string,
  context?: { courseId?: string; documentId?: string }
): ResolvedSetting<string> {
  const def = settingsRegistry.get(key);
  const fallback =
    def !== undefined
      ? stringifySettingValue(def.defaultValue)
      : (DEFAULT_APP_SETTINGS_RECORD[key] ?? "");

  const globalStored = getStoredGlobalOverridesMap();
  const courseMap = context?.courseId
    ? getScopeOverridesMap("course", context.courseId)
    : undefined;
  const docMap = context?.documentId
    ? getScopeOverridesMap("document", context.documentId)
    : undefined;

  return resolveHubValue(key, {
    defaultValue: fallback,
    global: globalStored[key],
    course: courseMap?.[key],
    document: docMap?.[key],
  });
}

export function resolveAllSettings(context?: {
  courseId?: string;
  documentId?: string;
}): Record<string, ResolvedSetting<string>> {
  const globalStored = getStoredGlobalOverridesMap();
  const courseMap = context?.courseId
    ? getScopeOverridesMap("course", context.courseId)
    : undefined;
  const docMap = context?.documentId
    ? getScopeOverridesMap("document", context.documentId)
    : undefined;

  const allKeys = new Set<string>([
    ...Object.keys(DEFAULT_APP_SETTINGS_RECORD),
    ...settingsRegistry.list().map((d) => d.id),
    ...Object.keys(globalStored),
    ...Object.keys(courseMap ?? {}),
    ...Object.keys(docMap ?? {}),
  ]);

  const resolved: Record<string, ResolvedSetting<string>> = {};
  for (const key of allKeys) {
    const def = settingsRegistry.get(key);
    const fallback =
      def !== undefined
        ? stringifySettingValue(def.defaultValue)
        : (DEFAULT_APP_SETTINGS_RECORD[key] ?? "");
    resolved[key] = resolveHubValue(key, {
      defaultValue: fallback,
      global: globalStored[key],
      course: courseMap?.[key],
      document: docMap?.[key],
    });
  }
  return resolved;
}

export function resetGlobalSettingsKeys(keys?: string[]): number {
  const db = getDb();
  const before = getStoredGlobalOverridesMap();
  if (!keys || keys.length === 0) {
    const changes = db.delete(schema.appSettings).where(ne(schema.appSettings.key, clipperKey)).run().changes;
    if (changes > 0) {
      const after: Record<string, null> = {};
      for (const k of Object.keys(before)) after[k] = null;
      recordSettingsAudit({
        action: "reset",
        source: "settings-reset",
        summary: `Reset all (${changes}) setting overrides`,
        before,
        after,
      });
    }
    return changes;
  }
  let changed = 0;
  const auditedBefore: Record<string, string | null> = {};
  const auditedAfter: Record<string, string | null> = {};
  for (const key of keys) {
    if (key === clipperKey) continue;
    const c = db
      .delete(schema.appSettings)
      .where(eq(schema.appSettings.key, key))
      .run().changes;
    if (c > 0) {
      changed += c;
      auditedBefore[key] = before[key] ?? null;
      auditedAfter[key] = null;
    }
  }
  if (changed > 0) {
    recordSettingsAudit({
      action: "reset",
      source: "settings-reset",
      before: auditedBefore,
      after: auditedAfter,
    });
  }
  return changed;
}

export function applySettingsJson(
  raw: Record<string, unknown>,
  mode: "merge" | "replace",
  auditMeta?: { action?: "json_import" | "profile_apply"; source?: string; summary?: string }
): { appliedCount: number; skippedKeys: string[] } {
  const db = getDb();
  const now = Date.now();
  const skippedKeys: string[] = [];
  const allowedKeys = new Set<string>([
    ...Object.keys(DEFAULT_APP_SETTINGS_RECORD),
    ...settingsRegistry.list().map((d) => d.id),
  ]);

  const entriesToWrite: Array<[string, string]> = [];
  for (const [key, val] of Object.entries(raw)) {
    if (isSecretSettingKey(key) || !allowedKeys.has(key)) {
      skippedKeys.push(key);
      continue;
    }
    if (val === undefined) continue;
    const field = featureSchemas[key];
    if (field && !field.safeParse(val).success) {
      skippedKeys.push(key);
      continue;
    }
    entriesToWrite.push([key, stringifySettingValue(val)]);
  }

  const beforeStored = getStoredGlobalOverridesMap();

  db.transaction((tx) => {
    if (mode === "replace") {
      tx.delete(schema.appSettings).where(ne(schema.appSettings.key, clipperKey)).run();
    }
    for (const [key, strVal] of entriesToWrite) {
      tx.insert(schema.appSettings)
        .values({ key, value: strVal, updatedAt: now })
        .onConflictDoUpdate({
          target: schema.appSettings.key,
          set: { value: strVal, updatedAt: now },
        })
        .run();
    }
  });

  const afterStored = getStoredGlobalOverridesMap();
  recordSettingsAudit({
    action: auditMeta?.action ?? "json_import",
    source: auditMeta?.source ?? `json-${mode}`,
    summary: auditMeta?.summary,
    before: beforeStored,
    after: afterStored,
  });

  return { appliedCount: entriesToWrite.length, skippedKeys };
}
