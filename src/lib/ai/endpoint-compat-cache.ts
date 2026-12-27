export interface EndpointCompatHints {
  useCompatUserAgent?: boolean;
  avoidCompatUserAgent?: boolean;
  useV1Prefix?: boolean;
  requireStream?: boolean;
  stripCodexOptionalParams?: boolean;
  stripResponsesReasoningExtras?: boolean;
  requireResponsesMode?: boolean;
  strippedParams?: string[];
}

interface CacheEntry {
  hints: EndpointCompatHints;
  updatedAt: number;
}

const DEFAULT_TTL_MS = 30 * 60 * 1000;
const MAX_ENTRIES = 200;

declare global {
  var __pwEndpointCompatCache: Map<string, CacheEntry> | undefined;
}

function getStore(): Map<string, CacheEntry> {
  if (!globalThis.__pwEndpointCompatCache) {
    globalThis.__pwEndpointCompatCache = new Map<string, CacheEntry>();
  }
  return globalThis.__pwEndpointCompatCache;
}
export function extractModelFromBody(body: BodyInit | null | undefined): string {
  if (typeof body !== "string" || !body.trim().startsWith("{")) return "";
  try {
    const parsed: unknown = JSON.parse(body);
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      typeof (parsed as Record<string, unknown>).model === "string"
    ) {
      return ((parsed as Record<string, unknown>).model as string)
        .trim()
        .toLowerCase();
    }
  } catch {
    // ignore invalid JSON
  }
  return "";
}

function normalizeOriginKey(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.origin.toLowerCase();
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

function buildKey(rawUrl: string, protocol: string, model?: string): string {
  const origin = normalizeOriginKey(rawUrl);
  const cleanProtocol = protocol.trim().toLowerCase() || "default";
  const cleanModel = (model ?? "").trim().toLowerCase();
  return cleanModel
    ? `${origin}|${cleanProtocol}|${cleanModel}`
    : `${origin}|${cleanProtocol}`;
}

function readRawEntry(key: string, now: number): EndpointCompatHints | undefined {
  const store = getStore();
  const entry = store.get(key);
  if (!entry) return undefined;
  if (now - entry.updatedAt > DEFAULT_TTL_MS) {
    store.delete(key);
    return undefined;
  }
  return entry.hints;
}

/**
 * Returns merged compatibility hints for an endpoint (origin + protocol) and
 * optionally a specific model on that endpoint.
 */
export function getEndpointCompatHints(
  rawUrl: string,
  protocol: string,
  model?: string
): EndpointCompatHints {
  if (!rawUrl) return {};
  const now = Date.now();
  const originHints = readRawEntry(buildKey(rawUrl, protocol), now);
  const modelHints = model
    ? readRawEntry(buildKey(rawUrl, protocol, model), now)
    : undefined;
  if (!originHints && !modelHints) return {};
  const stripped = new Set<string>([
    ...(originHints?.strippedParams ?? []),
    ...(modelHints?.strippedParams ?? []),
  ]);
  return {
    ...originHints,
    ...modelHints,
    ...(stripped.size > 0 ? { strippedParams: Array.from(stripped) } : {}),
  };
}

function upsertEntry(key: string, patch: EndpointCompatHints): void {
  const store = getStore();
  const now = Date.now();
  const prev = readRawEntry(key, now);
  const stripped = new Set<string>([
    ...(prev?.strippedParams ?? []),
    ...(patch.strippedParams ?? []),
  ]);
  const next: EndpointCompatHints = {
    ...prev,
    ...patch,
    ...(stripped.size > 0 ? { strippedParams: Array.from(stripped) } : {}),
  };
  if (store.has(key)) {
    store.delete(key);
  }
  store.set(key, { hints: next, updatedAt: now });
  while (store.size > MAX_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (oldestKey === undefined) break;
    store.delete(oldestKey);
  }
}

/**
 * Persists learned endpoint compatibility behavior in memory so subsequent
 * requests avoid repeating guaranteed 400/403/404 probe failures.
 *
 * Endpoint-wide flags (UA, /v1 prefix, stream-only, responses fallback) are
 * stored at `(origin, protocol)` scope; model-specific parameter stripping is
 * stored at `(origin, protocol, model)` scope when a model is known.
 */
export function rememberEndpointCompatHints(
  rawUrl: string,
  protocol: string,
  patch: EndpointCompatHints,
  model?: string
): void {
  if (!rawUrl) return;
  const hasModel = Boolean(model?.trim());
  const originPatch: EndpointCompatHints = {};
  if (patch.useCompatUserAgent !== undefined) {
    originPatch.useCompatUserAgent = patch.useCompatUserAgent;
  }
  if (patch.avoidCompatUserAgent !== undefined) {
    originPatch.avoidCompatUserAgent = patch.avoidCompatUserAgent;
  }
  if (patch.useV1Prefix !== undefined) {
    originPatch.useV1Prefix = patch.useV1Prefix;
  }
  if (patch.requireStream !== undefined && !hasModel) {
    originPatch.requireStream = patch.requireStream;
  }
  if (patch.requireResponsesMode !== undefined && !hasModel) {
    originPatch.requireResponsesMode = patch.requireResponsesMode;
  }
  if (Object.keys(originPatch).length > 0) {
    upsertEntry(buildKey(rawUrl, protocol), originPatch);
  }

  const modelPatch: EndpointCompatHints = {};
  if (patch.requireStream !== undefined && hasModel) {
    modelPatch.requireStream = patch.requireStream;
  }
  if (patch.requireResponsesMode !== undefined && hasModel) {
    modelPatch.requireResponsesMode = patch.requireResponsesMode;
  }
  if (patch.stripCodexOptionalParams !== undefined) {
    modelPatch.stripCodexOptionalParams = patch.stripCodexOptionalParams;
  }
  if (patch.stripResponsesReasoningExtras !== undefined) {
    modelPatch.stripResponsesReasoningExtras =
      patch.stripResponsesReasoningExtras;
  }
  if (patch.strippedParams && patch.strippedParams.length > 0) {
    modelPatch.strippedParams = patch.strippedParams;
  }
  if (Object.keys(modelPatch).length > 0) {
    upsertEntry(buildKey(rawUrl, protocol, model), modelPatch);
  }
}

/**
 * Clears cached endpoint compatibility hints for a specific origin, or clears
 * the entire cache when `rawUrl` is omitted. Called on provider updates/deletes
 * and fresh connection tests so stale relay assumptions never linger.
 */
export function clearEndpointCompatHints(rawUrl?: string): void {
  const store = getStore();
  if (!rawUrl || !rawUrl.trim()) {
    store.clear();
    return;
  }
  const prefix = `${normalizeOriginKey(rawUrl)}|`;
  for (const key of Array.from(store.keys())) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}
