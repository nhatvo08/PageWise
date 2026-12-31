import crypto from "crypto";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  applySettingsJson,
  getRawGlobalSettingsMap,
  stripSecretsFromSettings,
} from "./hub-service";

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
  const { appliedCount } = applySettingsJson(profile.settings, "merge", {
    action: "profile_apply",
    source: `profile:${profile.id}`,
    summary: `Applied profile "${profile.name}"`,
  });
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
