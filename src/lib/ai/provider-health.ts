export type ProviderHealthFailureKind =
  | "decrypt_error"
  | "auth"
  | "rate_limit"
  | "timeout"
  | "network"
  | "upstream_5xx"
  | "model_config"
  | "invalid_reply"
  | "context_length"
  | "aborted";

interface ProviderHealthEntry {
  consecutiveFailures: number;
  openUntil: number;
  lastFailureAt: number;
  lastCategory?: ProviderHealthFailureKind;
}

const TRANSIENT_FAILURE_THRESHOLD = 3;
const TRANSIENT_COOLDOWN_MS = 30_000;
const MAX_TRACKED_PROVIDERS = 100;

declare global {
  var __pwProviderHealthStore: Map<string, ProviderHealthEntry> | undefined;
}

function getHealthStore(): Map<string, ProviderHealthEntry> {
  if (!globalThis.__pwProviderHealthStore) {
    globalThis.__pwProviderHealthStore = new Map<string, ProviderHealthEntry>();
  }
  return globalThis.__pwProviderHealthStore;
}

function pruneOldEntries(store: Map<string, ProviderHealthEntry>): void {
  while (store.size > MAX_TRACKED_PROVIDERS) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
}

export function recordProviderSuccess(providerId?: string | null): void {
  if (!providerId) return;
  getHealthStore().delete(providerId);
}

const TRANSIENT_FAILURE_CATEGORIES = new Set<ProviderHealthFailureKind>([
  "rate_limit",
  "timeout",
  "network",
  "upstream_5xx",
]);

export function recordProviderFailure(
  providerId?: string | null,
  category?: ProviderHealthFailureKind,
  now = Date.now(),
  options?: { threshold?: number; cooldownMs?: number }
): void {
  if (!providerId || !category || !TRANSIENT_FAILURE_CATEGORIES.has(category)) {
    return;
  }
  const threshold = Math.max(1, Math.min(10, Math.trunc(options?.threshold ?? TRANSIENT_FAILURE_THRESHOLD)));
  const cooldownMs = Math.max(5_000, Math.min(600_000, Math.trunc(options?.cooldownMs ?? TRANSIENT_COOLDOWN_MS)));
  const store = getHealthStore();
  const prev = store.get(providerId);
  const consecutiveFailures = (prev?.consecutiveFailures ?? 0) + 1;
  let openUntil = prev?.openUntil ?? 0;

  if (consecutiveFailures >= threshold) {
    openUntil = Math.max(openUntil, now + cooldownMs);
  }

  store.delete(providerId);
  store.set(providerId, {
    consecutiveFailures,
    openUntil,
    lastFailureAt: now,
    lastCategory: category,
  });
  pruneOldEntries(store);
}

export function isProviderCircuitOpen(
  providerId: string,
  now = Date.now()
): boolean {
  if (!providerId) return false;
  const entry = getHealthStore().get(providerId);
  if (!entry) return false;
  if (entry.openUntil <= now) {
    return false;
  }
  return true;
}

/**
 * Moves providers whose circuit breaker is currently open behind healthy
 * alternatives so multi-provider fallback chains fail over immediately during
 * outages. Never blocks requests when only one provider is configured or when
 * all providers are cooling down.
 */
export function orderProvidersByHealth<T extends { id: string }>(
  providers: readonly T[],
  now = Date.now()
): T[] {
  if (providers.length <= 1) return [...providers];
  const healthy: T[] = [];
  const cooling: T[] = [];
  for (const provider of providers) {
    if (isProviderCircuitOpen(provider.id, now)) {
      cooling.push(provider);
    } else {
      healthy.push(provider);
    }
  }
  return healthy.length > 0 ? [...healthy, ...cooling] : [...providers];
}

export function resetProviderHealth(providerId?: string | null): void {
  const store = getHealthStore();
  if (!providerId) {
    store.clear();
    return;
  }
  store.delete(providerId);
}

export interface ProviderHealthSnapshot {
  providerId: string;
  consecutiveFailures: number;
  circuitOpen: boolean;
  cooldownRemainingSec: number;
  lastFailureAt: number;
  lastCategory?: ProviderHealthFailureKind;
}

export function getProviderHealthSnapshot(
  providerId: string,
  now = Date.now()
): ProviderHealthSnapshot {
  const entry = getHealthStore().get(providerId);
  if (!entry) {
    return {
      providerId,
      consecutiveFailures: 0,
      circuitOpen: false,
      cooldownRemainingSec: 0,
      lastFailureAt: 0,
    };
  }
  const remainingMs = Math.max(0, entry.openUntil - now);
  return {
    providerId,
    consecutiveFailures: entry.consecutiveFailures,
    circuitOpen: remainingMs > 0,
    cooldownRemainingSec: Math.ceil(remainingMs / 1000),
    lastFailureAt: entry.lastFailureAt,
    lastCategory: entry.lastCategory,
  };
}

export function listProviderHealthSnapshots(now = Date.now()): ProviderHealthSnapshot[] {
  const store = getHealthStore();
  return Array.from(store.keys()).map((id) => getProviderHealthSnapshot(id, now));
}
