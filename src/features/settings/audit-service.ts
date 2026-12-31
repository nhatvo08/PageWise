import crypto from "node:crypto";
import { and, desc, eq, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { redactSecretsInText } from "./ai-routing-utils";
import {
  isSecretSettingKey,
  parseSecurityPolicySettings,
  parseSystemMaintenanceSettings,
  type SettingsAuditLogItemDTO,
} from "./governance-types";

export type SettingsAuditAction =
  | "save"
  | "json_import"
  | "profile_apply"
  | "reset"
  | "override_set"
  | "override_delete"
  | "rollback"
  | "repair";

export interface RecordSettingsAuditInput {
  action: SettingsAuditAction;
  source?: string;
  summary?: string;
  scope?: "global" | "course" | "document";
  scopeId?: string;
  before: Record<string, string | null | undefined>;
  after: Record<string, string | null | undefined>;
}

function readRetentionAndRedaction(): {
  retentionDays: number;
  maxEntries: number;
  extraPatterns: string[];
} {
  try {
    const db = getDb();
    const maintRow = db
      .select({ value: schema.appSettings.value })
      .from(schema.appSettings)
      .where(eq(schema.appSettings.key, "systemMaintenanceSettings"))
      .get();
    const secRow = db
      .select({ value: schema.appSettings.value })
      .from(schema.appSettings)
      .where(eq(schema.appSettings.key, "securityPolicySettings"))
      .get();
    const maint = parseSystemMaintenanceSettings(maintRow?.value);
    const sec = parseSecurityPolicySettings(secRow?.value);
    return {
      retentionDays: maint.autoPruneAuditDays,
      maxEntries: maint.maxAuditEntries,
      extraPatterns: sec.customRedactionPatterns,
    };
  } catch {
    return { retentionDays: 30, maxEntries: 500, extraPatterns: [] };
  }
}

function sanitizeAuditValue(
  key: string,
  val: string | null | undefined,
  extraPatterns: readonly string[]
): string | null {
  if (val === undefined || val === null) return null;
  if (isSecretSettingKey(key)) return "***REDACTED***";
  return redactSecretsInText(String(val), 8000, extraPatterns);
}

export function pruneSettingsAuditLogs(options?: {
  retentionDays?: number;
  maxEntries?: number;
  nowMs?: number;
}): { deletedByAge: number; deletedByCap: number } {
  const db = getDb();
  const cfg = readRetentionAndRedaction();
  const days = options?.retentionDays ?? cfg.retentionDays;
  const maxEntries = options?.maxEntries ?? cfg.maxEntries;
  const nowMs = options?.nowMs ?? Date.now();
  const cutoff = nowMs - days * 86_400_000;

  const ageRes = db
    .delete(schema.settingsAuditLogs)
    .where(lt(schema.settingsAuditLogs.createdAt, cutoff))
    .run();

  let deletedByCap = 0;
  const countRow = db
    .select({ count: sql<number>`count(*)` })
    .from(schema.settingsAuditLogs)
    .get();
  const total = Number(countRow?.count ?? 0);
  if (total > maxEntries) {
    const excess = total - maxEntries;
    const oldRows = db
      .select({ id: schema.settingsAuditLogs.id })
      .from(schema.settingsAuditLogs)
      .orderBy(schema.settingsAuditLogs.createdAt)
      .limit(excess)
      .all();
    for (const row of oldRows) {
      deletedByCap += db
        .delete(schema.settingsAuditLogs)
        .where(eq(schema.settingsAuditLogs.id, row.id))
        .run().changes;
    }
  }

  return { deletedByAge: ageRes.changes, deletedByCap };
}

export function recordSettingsAudit(input: RecordSettingsAuditInput): SettingsAuditLogItemDTO | null {
  try {
    const db = getDb();
    const cfg = readRetentionAndRedaction();
    const allKeys = Array.from(
      new Set([...Object.keys(input.before), ...Object.keys(input.after)])
    ).filter((k) => !isSecretSettingKey(k));

    const changedKeys: string[] = [];
    const beforeClean: Record<string, string | null> = {};
    const afterClean: Record<string, string | null> = {};

    for (const key of allKeys) {
      const b = sanitizeAuditValue(key, input.before[key], cfg.extraPatterns);
      const a = sanitizeAuditValue(key, input.after[key], cfg.extraPatterns);
      if (b === a) continue;
      changedKeys.push(key);
      beforeClean[key] = b;
      afterClean[key] = a;
    }

    if (changedKeys.length === 0) return null;

    const now = Date.now();
    const id = `aud_${crypto.randomUUID().slice(0, 14)}`;
    const summary =
      input.summary?.slice(0, 240) ||
      `${input.action}: ${changedKeys.slice(0, 4).join(", ")}${changedKeys.length > 4 ? ` (+${changedKeys.length - 4})` : ""}`;

    const row = {
      id,
      action: input.action,
      source: (input.source ?? "settings").slice(0, 64),
      summary,
      changedKeysJson: JSON.stringify(changedKeys),
      beforeJson: JSON.stringify(beforeClean),
      afterJson: JSON.stringify(afterClean),
      scope: input.scope ?? "global",
      scopeId: (input.scopeId ?? "").slice(0, 120),
      createdAt: now,
    };

    db.insert(schema.settingsAuditLogs).values(row).run();
    pruneSettingsAuditLogs({
      retentionDays: cfg.retentionDays,
      maxEntries: cfg.maxEntries,
      nowMs: now,
    });

    return {
      id,
      action: row.action,
      source: row.source,
      summary: row.summary,
      changedKeys,
      before: beforeClean,
      after: afterClean,
      scope: row.scope,
      scopeId: row.scopeId,
      createdAt: now,
    };
  } catch {
    // Audit logging must never break primary settings persistence.
    return null;
  }
}

function parseJsonObject(raw: string): Record<string, string | null> {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, string | null>;
    }
  } catch {
    // ignore
  }
  return {};
}

function parseJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function listSettingsAuditLogs(filters?: {
  action?: string;
  search?: string;
  limit?: number;
}): SettingsAuditLogItemDTO[] {
  const db = getDb();
  const limit = Math.max(1, Math.min(200, Math.trunc(filters?.limit ?? 60)));
  const baseQuery = db
    .select()
    .from(schema.settingsAuditLogs)
    .orderBy(desc(schema.settingsAuditLogs.createdAt))
    .limit(limit);

  const rows =
    filters?.action && filters.action !== "all"
      ? baseQuery.where(eq(schema.settingsAuditLogs.action, filters.action)).all()
      : baseQuery.all();

  const mapped: SettingsAuditLogItemDTO[] = rows.map((row) => ({
    id: row.id,
    action: row.action,
    source: row.source,
    summary: row.summary,
    changedKeys: parseJsonArray(row.changedKeysJson),
    before: parseJsonObject(row.beforeJson),
    after: parseJsonObject(row.afterJson),
    scope: row.scope,
    scopeId: row.scopeId,
    createdAt: row.createdAt,
  }));

  const needle = filters?.search?.trim().toLowerCase();
  if (!needle) return mapped;
  return mapped.filter(
    (item) =>
      item.summary.toLowerCase().includes(needle) ||
      item.action.toLowerCase().includes(needle) ||
      item.source.toLowerCase().includes(needle) ||
      item.changedKeys.some((k) => k.toLowerCase().includes(needle))
  );
}

export function rollbackSettingsAuditLog(auditId: string): {
  restoredCount: number;
  scope: string;
  scopeId: string;
} {
  const db = getDb();
  const target = db
    .select()
    .from(schema.settingsAuditLogs)
    .where(eq(schema.settingsAuditLogs.id, auditId))
    .get();
  if (!target) {
    throw new ApiError(404, "Audit log revision not found");
  }

  const beforeMap = parseJsonObject(target.beforeJson);
  const keys = Object.keys(beforeMap).filter((k) => !isSecretSettingKey(k));
  if (keys.length === 0) {
    throw new ApiError(400, "This audit entry has no restorable keys");
  }

  const now = Date.now();
  const currentBeforeRollback: Record<string, string | null> = {};
  const restoredAfterRollback: Record<string, string | null> = {};
  let restoredCount = 0;

  if (target.scope === "global") {
    db.transaction((tx) => {
      for (const key of keys) {
        const existing = tx
          .select({ value: schema.appSettings.value })
          .from(schema.appSettings)
          .where(eq(schema.appSettings.key, key))
          .get();
        currentBeforeRollback[key] = existing?.value ?? null;

        const targetVal = beforeMap[key];
        restoredAfterRollback[key] = targetVal;
        if (targetVal === null) {
          tx.delete(schema.appSettings).where(eq(schema.appSettings.key, key)).run();
        } else {
          tx.insert(schema.appSettings)
            .values({ key, value: targetVal, updatedAt: now })
            .onConflictDoUpdate({
              target: schema.appSettings.key,
              set: { value: targetVal, updatedAt: now },
            })
            .run();
        }
        restoredCount += 1;
      }
    });
  } else if (
    (target.scope === "course" || target.scope === "document") &&
    target.scopeId
  ) {
    db.transaction((tx) => {
      for (const key of keys) {
        const existing = tx
          .select({ value: schema.settingsOverrides.value })
          .from(schema.settingsOverrides)
          .where(
            and(
              eq(schema.settingsOverrides.scope, target.scope),
              eq(schema.settingsOverrides.scopeId, target.scopeId),
              eq(schema.settingsOverrides.key, key)
            )
          )
          .get();
        currentBeforeRollback[key] = existing?.value ?? null;

        const targetVal = beforeMap[key];
        restoredAfterRollback[key] = targetVal;
        if (targetVal === null) {
          tx.delete(schema.settingsOverrides)
            .where(
              and(
                eq(schema.settingsOverrides.scope, target.scope),
                eq(schema.settingsOverrides.scopeId, target.scopeId),
                eq(schema.settingsOverrides.key, key)
              )
            )
            .run();
        } else {
          const overrideId = `${target.scope}:${target.scopeId}:${key}`;
          tx.insert(schema.settingsOverrides)
            .values({
              id: overrideId,
              scope: target.scope,
              scopeId: target.scopeId,
              key,
              value: targetVal,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: [
                schema.settingsOverrides.scope,
                schema.settingsOverrides.scopeId,
                schema.settingsOverrides.key,
              ],
              set: { value: targetVal, updatedAt: now },
            })
            .run();
        }
        restoredCount += 1;
      }
    });
  } else {
    throw new ApiError(400, "Unsupported audit scope for rollback");
  }

  recordSettingsAudit({
    action: "rollback",
    source: `rollback:${auditId}`,
    summary: `Rolled back ${restoredCount} key(s) from ${auditId}`,
    scope: target.scope as "global" | "course" | "document",
    scopeId: target.scopeId,
    before: currentBeforeRollback,
    after: restoredAfterRollback,
  });

  return { restoredCount, scope: target.scope, scopeId: target.scopeId };
}
