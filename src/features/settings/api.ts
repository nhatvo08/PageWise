import type {
  AppSettingsValues,
  DiscoveredModelOption,
  ProviderFormState,
  ProviderRow,
} from "./types";
import type { AiProviderOptions } from "@/lib/ai/provider-options";
import type { AiFailureSource } from "@/lib/ai/provider-error";

async function parseErrorMessage(
  res: Response,
  fallback: string
): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error || fallback;
}

export async function fetchProvidersApi(): Promise<ProviderRow[]> {
  const res = await fetch("/api/settings/providers");
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Failed to load providers"));
  }
  const data = (await res.json()) as { providers?: ProviderRow[] };
  return data.providers ?? [];
}

export async function saveProviderApi(
  form: ProviderFormState
): Promise<{ id?: string; ok?: boolean }> {
  const isEdit = Boolean(form.id);
  const url = isEdit
    ? `/api/settings/providers/${form.id}`
    : "/api/settings/providers";
  const res = await fetch(url, {
    method: isEdit ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      providerKey: form.providerKey,
      name: form.name,
      providerType: form.providerType,
      baseUrl: form.baseUrl,
      apiKey: form.apiKey,
      clearApiKey: form.clearApiKey,
      model: form.model,
      embeddingModel: form.embeddingModel,
      temperature: Number(form.temperature),
      maxTokens: Number(form.maxTokens),
      isDefaultChat: form.isDefaultChat,
      isDefaultFast: form.isDefaultFast,
      isDefaultEmbedding: form.isDefaultEmbedding,
      isDefaultVision: form.isDefaultVision,
      options: form.options,
      models: form.models,
    }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Failed to save provider"));
  }
  return res.json();
}

export async function patchProviderRoleApi(
  id: string,
  patch: Partial<{
    isDefaultChat: boolean;
    isDefaultFast: boolean;
    isDefaultEmbedding: boolean;
    isDefaultVision: boolean;
  }>
): Promise<void> {
  const res = await fetch(`/api/settings/providers/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Failed to update AI role"));
  }
}

export async function deleteProviderApi(id: string): Promise<void> {
  const res = await fetch(`/api/settings/providers/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Failed to delete provider"));
  }
}

export async function cloneProviderApi(
  id: string
): Promise<{ id: string; provider: ProviderRow }> {
  const res = await fetch(`/api/settings/providers/${id}/clone`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Failed to clone provider"));
  }
  return res.json();
}

export async function testProviderApi(payload: {
  providerId?: string;
  name?: string;
  providerType?: ProviderRow["providerType"];
  baseUrl?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  model?: string;
  embeddingModel?: string;
  options?: Partial<AiProviderOptions>;
  testEmbedding?: boolean;
}): Promise<{
  ok: boolean;
  latencyMs?: number;
  reply?: string;
  error?: string;
  source?: AiFailureSource;
  detectedApiMode?: "responses";
}> {
  const res = await fetch("/api/settings/providers/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    latencyMs?: number;
    reply?: string;
    error?: string;
    source?: AiFailureSource;
    detectedApiMode?: "responses";
  };
  return {
    ok: Boolean(res.ok && data.ok),
    latencyMs: data.latencyMs,
    reply: data.reply,
    detectedApiMode: data.detectedApiMode,
    source: data.source,
    error: data.error || (res.ok && data.ok ? undefined : `HTTP ${res.status} · /api/settings/providers/test`),
  };
}

export async function discoverModelsApi(payload: {
  providerId?: string;
  providerType?: ProviderRow["providerType"];
  baseUrl?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  options?: Partial<AiProviderOptions>;
}): Promise<{ ok: boolean; models: DiscoveredModelOption[]; error?: string }> {
  const res = await fetch("/api/settings/providers/models", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    models?: DiscoveredModelOption[];
    error?: string;
  };
  return {
    ok: Boolean(res.ok && data.ok),
    models: data.models ?? [],
    error: data.error,
  };
}

// Providers and feature panels mount together. Share reads in that turn only,
// so a later refresh (including one following a write) always sees fresh data.
let settingsRead: Promise<Record<string, string>> | undefined;

export function fetchAppSettingsApi(): Promise<Record<string, string>> {
  if (typeof window === "undefined") return readAppSettings();
  if (!settingsRead) {
    settingsRead = readAppSettings();
    queueMicrotask(() => { settingsRead = undefined; });
  }
  return settingsRead;
}

async function readAppSettings(): Promise<Record<string, string>> {
  const res = await fetch("/api/settings/app");
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Failed to load app settings"));
  }
  const data = (await res.json()) as { settings?: Record<string, string> };
  return data.settings ?? {};
}

export async function updateAppSettingsApi(
  patch: Partial<AppSettingsValues>, keepalive = false
): Promise<void> {
  const payload: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (typeof value === "boolean") {
      payload[key] = String(value);
    } else if (typeof value === "object" && value !== null) {
      payload[key] = JSON.stringify(value);
    } else {
      payload[key] = value;
    }
  }
  const res = await fetch("/api/settings/app", {
    method: "PUT",
    keepalive,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Failed to save settings"));
  }
}
