import crypto from "crypto";
import { clipperKey } from "./clipper-service";
import { WEB_SEARCH_SECRET_KEY } from "@/lib/ai/web-search";
import { and, desc, eq, ne } from "drizzle-orm";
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
import type { SettingOverrideScope } from "./hub-schemas";

const SECRET_KEY_PATTERN = /(api[_-]?key|secret|token|password|credential|private[_-]?key)/i;

export function isSecretSettingKey(key: string): boolean {
  const def = settingsRegistry.get(key);
  if (def?.secret) return true;
  if (def) return false;
  return SECRET_KEY_PATTERN.test(key);
}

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
  keybindingsMap: "{}",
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
  return { id, scope, scopeId, key, value: strVal, updatedAt: now };
}

export function deleteScopeOverride(
  scope: SettingOverrideScope,
  scopeId: string,
  key: string
): boolean {
  const db = getDb();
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
  if (!keys || keys.length === 0) {
    return db.delete(schema.appSettings).where(ne(schema.appSettings.key, clipperKey)).run().changes;
  }
  let changed = 0;
  for (const key of keys) {
    if (key === clipperKey) continue;
    changed += db
      .delete(schema.appSettings)
      .where(eq(schema.appSettings.key, key))
      .run().changes;
  }
  return changed;
}

export function applySettingsJson(
  raw: Record<string, unknown>,
  mode: "merge" | "replace"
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

  return { appliedCount: entriesToWrite.length, skippedKeys };
}

export interface SettingsProfileDTO {
  id: string;
  name: string;
  description: string;
  icon: string;
  settings: Record<string, string>;
  isBuiltin: boolean;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

function serializeProfileRow(
  row: typeof schema.settingsProfiles.$inferSelect
): SettingsProfileDTO {
  let settings: Record<string, string> = {};
  try {
    const parsed = JSON.parse(row.settingsJson);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      settings = stripSecretsFromSettings(parsed as Record<string, unknown>);
    }
  } catch {
    settings = {};
  }
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    icon: row.icon,
    settings,
    isBuiltin: row.isBuiltin === 1,
    isActive: row.isActive === 1,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listSettingsProfiles(): SettingsProfileDTO[] {
  const db = getDb();
  return db
    .select()
    .from(schema.settingsProfiles)
    .orderBy(desc(schema.settingsProfiles.isActive), desc(schema.settingsProfiles.updatedAt))
    .all()
    .map(serializeProfileRow);
}

export function createSettingsProfile(input: {
  name: string;
  description?: string;
  icon?: string;
  settings?: Record<string, unknown>;
}): SettingsProfileDTO {
  const db = getDb();
  const now = Date.now();
  const id = `prof_${crypto.randomUUID().slice(0, 12)}`;
  const snapshot = stripSecretsFromSettings(
    input.settings ?? getRawGlobalSettingsMap()
  );
  const row = {
    id,
    name: input.name,
    description: input.description ?? "",
    icon: input.icon ?? "sliders",
    settingsJson: JSON.stringify(snapshot),
    isBuiltin: 0,
    isActive: 0,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(schema.settingsProfiles).values(row).run();
  return serializeProfileRow(row);
}

export function updateSettingsProfile(
  id: string,
  patch: {
    name?: string;
    description?: string;
    icon?: string;
    settings?: Record<string, unknown>;
    captureCurrent?: boolean;
  }
): SettingsProfileDTO | null {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.settingsProfiles)
    .where(eq(schema.settingsProfiles.id, id))
    .get();
  if (!existing) return null;

  const nextSettingsJson = patch.captureCurrent
    ? JSON.stringify(stripSecretsFromSettings(getRawGlobalSettingsMap()))
    : patch.settings
      ? JSON.stringify(stripSecretsFromSettings(patch.settings))
      : existing.settingsJson;

  const updated = {
    name: patch.name ?? existing.name,
    description: patch.description ?? existing.description,
    icon: patch.icon ?? existing.icon,
    settingsJson: nextSettingsJson,
    updatedAt: Date.now(),
  };

  db.update(schema.settingsProfiles)
    .set(updated)
    .where(eq(schema.settingsProfiles.id, id))
    .run();

  return serializeProfileRow({ ...existing, ...updated });
}

export function deleteSettingsProfile(id: string): boolean {
  const db = getDb();
  const res = db
    .delete(schema.settingsProfiles)
    .where(eq(schema.settingsProfiles.id, id))
    .run();
  return res.changes > 0;
}

export function applySettingsProfile(id: string): {
  profile: SettingsProfileDTO;
  appliedCount: number;
} | null {
  const db = getDb();
  const row = db
    .select()
    .from(schema.settingsProfiles)
    .where(eq(schema.settingsProfiles.id, id))
    .get();
  if (!row) return null;

  const profile = serializeProfileRow(row);
  const { appliedCount } = applySettingsJson(profile.settings, "merge");
  const now = Date.now();

  db.transaction((tx) => {
    tx.update(schema.settingsProfiles).set({ isActive: 0 }).run();
    tx.update(schema.settingsProfiles)
      .set({ isActive: 1, updatedAt: now })
      .where(eq(schema.settingsProfiles.id, id))
      .run();
  });

  return {
    profile: { ...profile, isActive: true, updatedAt: now },
    appliedCount,
  };
}
