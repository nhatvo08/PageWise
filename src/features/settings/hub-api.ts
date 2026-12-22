export interface SettingsProfileItem {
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

export interface ExportedSettingsBundle {
  version: number;
  exportedAt: string;
  secretsIncluded: boolean;
  settings: Record<string, string>;
}

async function parseErr(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error || fallback;
}

export async function fetchSettingsProfilesApi(): Promise<SettingsProfileItem[]> {
  const res = await fetch("/api/settings/profiles");
  if (!res.ok) throw new Error(await parseErr(res, "Failed to load profiles"));
  const data = (await res.json()) as { profiles?: SettingsProfileItem[] };
  return data.profiles ?? [];
}

export async function createSettingsProfileApi(payload: {
  name: string;
  description?: string;
  icon?: string;
  settings?: Record<string, string | number | boolean>;
}): Promise<SettingsProfileItem> {
  const res = await fetch("/api/settings/profiles", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to create profile"));
  const data = (await res.json()) as { profile: SettingsProfileItem };
  return data.profile;
}

export async function updateSettingsProfileApi(
  id: string,
  payload: {
    name?: string;
    description?: string;
    icon?: string;
    captureCurrent?: boolean;
    settings?: Record<string, string | number | boolean>;
  }
): Promise<SettingsProfileItem> {
  const res = await fetch(`/api/settings/profiles/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to update profile"));
  const data = (await res.json()) as { profile: SettingsProfileItem };
  return data.profile;
}

export async function applySettingsProfileApi(
  id: string
): Promise<{ profile: SettingsProfileItem; appliedCount: number }> {
  const res = await fetch(`/api/settings/profiles/${id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to apply profile"));
  return res.json();
}

export async function deleteSettingsProfileApi(id: string): Promise<void> {
  const res = await fetch(`/api/settings/profiles/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to delete profile"));
}

export async function fetchSettingsJsonApi(): Promise<ExportedSettingsBundle> {
  const res = await fetch("/api/settings/json");
  if (!res.ok) throw new Error(await parseErr(res, "Failed to export settings JSON"));
  return res.json();
}

export async function importSettingsJsonApi(
  settings: Record<string, unknown>,
  mode: "merge" | "replace" = "merge"
): Promise<{ appliedCount: number; skippedKeys: string[] }> {
  const res = await fetch("/api/settings/json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ settings, mode }),
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to import settings JSON"));
  return res.json();
}

export async function resetSettingsKeysApi(
  keys?: string[]
): Promise<{ resetCount: number }> {
  const res = await fetch("/api/settings/json", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(keys ? { keys } : {}),
  });
  if (!res.ok) throw new Error(await parseErr(res, "Failed to reset settings"));
  return res.json();
}
