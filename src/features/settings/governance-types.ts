import { settingsRegistry } from "@/core";

const SECRET_KEY_PATTERN = /(api[_-]?key|secret|token|password|credential|private[_-]?key)/i;

export function isSecretSettingKey(key: string): boolean {
  const def = settingsRegistry.get(key);
  if (def?.secret) return true;
  if (def) return false;
  return SECRET_KEY_PATTERN.test(key);
}

/**
 * Client-safe types, defaults, parsers & pure policy evaluators for
 * Supreme Settings Hub (Phase 5): AI Governance, Security Policies,
 * System Engine Maintenance, Config Health & Audit Trail.
 */

export type AiBudgetEnforcementMode = "warn" | "degrade_fast" | "block";

export interface ModelPricingOverride {
  inputPer1M: number;
  outputPer1M: number;
}

export interface AiGovernanceSettings {
  /** Global Air-Gap kill-switch: forces ALL AI traffic to local loopback providers only. */
  airGapLocalOnly: boolean;
  /** Daily spend cap in USD (0 = unlimited). */
  dailyBudgetUsd: number;
  /** Monthly spend cap in USD (0 = unlimited). */
  monthlyBudgetUsd: number;
  /** Daily total token cap across all tasks (0 = unlimited). */
  dailyTokenLimit: number;
  /** Action taken when any budget limit is exceeded. */
  budgetEnforcement: AiBudgetEnforcementMode;
  /** Consecutive transient failures before opening a provider circuit breaker. */
  circuitBreakerThreshold: number;
  /** Seconds a tripped provider stays in cooldown before retry. */
  circuitBreakerCooldownSec: number;
  /** Custom model pricing table overrides (USD per 1M tokens). */
  customModelPricing: Record<string, ModelPricingOverride>;
}

export type OutboundNetworkPolicyMode = "open" | "denylist" | "allowlist";

export interface SecurityPolicySettings {
  /** Outbound web fetch domain policy enforced in safe-fetch.ts. */
  networkPolicyMode: OutboundNetworkPolicyMode;
  /** Domain rules (e.g. "wikipedia.org", "*.edu", "example.com"). */
  networkDomains: string[];
  /** Maximum external HTTP response size in MiB (1..50). */
  maxExternalFetchMb: number;
  /** Default privacy scope for newly created documents, notes, and courses. */
  defaultEntityPrivacy: "standard" | "local_only";
  /** Master kill-switch: blocks Local Runtime / CLI execution app-wide. */
  lockLocalRuntime: boolean;
  /** Master kill-switch: blocks external MCP server calls app-wide. */
  lockExternalMcp: boolean;
  /** Master kill-switch: blocks outbound Web Capture / URL scraping app-wide. */
  lockWebCapture: boolean;
  /** Master kill-switch: blocks Debug Payload Logging from being enabled. */
  lockDebugPayloadLogging: boolean;
  /** Maximum upload file size policy in MiB (5..250). */
  maxUploadMb: number;
  /** Extra regex patterns redacted from AI logs & settings audit snapshots. */
  customRedactionPatterns: string[];
}

export interface SystemMaintenanceSettings {
  /** Days to retain settings_audit_logs entries (7..365). */
  autoPruneAuditDays: number;
  /** Maximum settings_audit_logs rows retained (50..5000). */
  maxAuditEntries: number;
  /** Warn in Control Center when total workspace data exceeds this MiB threshold. */
  storageWarningThresholdMb: number;
  /** Warn in Control Center when SQLite WAL exceeds this MiB threshold. */
  walWarningThresholdMb: number;
}

export const DEFAULT_AI_GOVERNANCE_SETTINGS: AiGovernanceSettings = {
  airGapLocalOnly: false,
  dailyBudgetUsd: 0,
  monthlyBudgetUsd: 0,
  dailyTokenLimit: 0,
  budgetEnforcement: "warn",
  circuitBreakerThreshold: 3,
  circuitBreakerCooldownSec: 30,
  customModelPricing: {},
};

export const DEFAULT_SECURITY_POLICY_SETTINGS: SecurityPolicySettings = {
  networkPolicyMode: "open",
  networkDomains: [],
  maxExternalFetchMb: 20,
  defaultEntityPrivacy: "standard",
  lockLocalRuntime: false,
  lockExternalMcp: false,
  lockWebCapture: false,
  lockDebugPayloadLogging: false,
  maxUploadMb: 50,
  customRedactionPatterns: [],
};

export const DEFAULT_SYSTEM_MAINTENANCE_SETTINGS: SystemMaintenanceSettings = {
  autoPruneAuditDays: 30,
  maxAuditEntries: 500,
  storageWarningThresholdMb: 500,
  walWarningThresholdMb: 32,
};

function parseObject(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

function clampNum(raw: unknown, fallback: number, min: number, max: number, integer = false): number {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.min(max, Math.max(min, n));
  return integer ? Math.round(clamped) : Math.round(clamped * 10000) / 10000;
}

function parseStringList(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const clean = item.trim().slice(0, maxLen);
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function parseAiGovernanceSettings(raw: unknown): AiGovernanceSettings {
  const obj = parseObject(raw);
  const enforcement =
    obj.budgetEnforcement === "degrade_fast" || obj.budgetEnforcement === "block"
      ? obj.budgetEnforcement
      : "warn";

  const customModelPricing: Record<string, ModelPricingOverride> = {};
  if (
    obj.customModelPricing &&
    typeof obj.customModelPricing === "object" &&
    !Array.isArray(obj.customModelPricing)
  ) {
    let count = 0;
    for (const [modelKey, val] of Object.entries(
      obj.customModelPricing as Record<string, unknown>
    )) {
      if (count >= 40) break;
      const cleanKey = modelKey.trim().toLowerCase().slice(0, 120);
      if (!cleanKey || !val || typeof val !== "object" || Array.isArray(val)) continue;
      const rec = val as Record<string, unknown>;
      const inputPer1M = clampNum(rec.inputPer1M, -1, 0, 500);
      const outputPer1M = clampNum(rec.outputPer1M, -1, 0, 500);
      if (inputPer1M >= 0 && outputPer1M >= 0) {
        customModelPricing[cleanKey] = { inputPer1M, outputPer1M };
        count += 1;
      }
    }
  }

  return {
    airGapLocalOnly: obj.airGapLocalOnly === true,
    dailyBudgetUsd: clampNum(obj.dailyBudgetUsd, 0, 0, 10000),
    monthlyBudgetUsd: clampNum(obj.monthlyBudgetUsd, 0, 0, 100000),
    dailyTokenLimit: clampNum(obj.dailyTokenLimit, 0, 0, 1_000_000_000, true),
    budgetEnforcement: enforcement,
    circuitBreakerThreshold: clampNum(obj.circuitBreakerThreshold, 3, 1, 10, true),
    circuitBreakerCooldownSec: clampNum(obj.circuitBreakerCooldownSec, 30, 5, 600, true),
    customModelPricing,
  };
}

export function parseSecurityPolicySettings(raw: unknown): SecurityPolicySettings {
  const obj = parseObject(raw);
  const mode =
    obj.networkPolicyMode === "denylist" || obj.networkPolicyMode === "allowlist"
      ? obj.networkPolicyMode
      : "open";
  const privacy = obj.defaultEntityPrivacy === "local_only" ? "local_only" : "standard";

  return {
    networkPolicyMode: mode,
    networkDomains: parseStringList(obj.networkDomains, 100, 180).map((d) => d.toLowerCase()),
    maxExternalFetchMb: clampNum(obj.maxExternalFetchMb, 20, 1, 50, true),
    defaultEntityPrivacy: privacy,
    lockLocalRuntime: obj.lockLocalRuntime === true,
    lockExternalMcp: obj.lockExternalMcp === true,
    lockWebCapture: obj.lockWebCapture === true,
    lockDebugPayloadLogging: obj.lockDebugPayloadLogging === true,
    maxUploadMb: clampNum(obj.maxUploadMb, 50, 5, 250, true),
    customRedactionPatterns: parseStringList(obj.customRedactionPatterns, 20, 160),
  };
}

export function parseSystemMaintenanceSettings(raw: unknown): SystemMaintenanceSettings {
  const obj = parseObject(raw);
  return {
    autoPruneAuditDays: clampNum(obj.autoPruneAuditDays, 30, 7, 365, true),
    maxAuditEntries: clampNum(obj.maxAuditEntries, 500, 50, 5000, true),
    storageWarningThresholdMb: clampNum(obj.storageWarningThresholdMb, 500, 50, 10240, true),
    walWarningThresholdMb: clampNum(obj.walWarningThresholdMb, 32, 4, 512, true),
  };
}

/**
 * Matches a hostname against a domain rule ("example.com" matches both exact
 * and subdomains; "*.example.com" matches subdomains only).
 */
export function domainMatchesPattern(hostname: string, pattern: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  const rule = pattern.trim().toLowerCase().replace(/\.$/, "");
  if (!host || !rule) return false;
  if (rule.startsWith("*.")) {
    const suffix = rule.slice(2);
    return suffix.length > 0 && host.endsWith("." + suffix) && host.length > suffix.length + 1;
  }
  return host === rule || host.endsWith("." + rule);
}

export function evaluateDomainAgainstNetworkPolicy(
  hostname: string,
  policy: Pick<SecurityPolicySettings, "networkPolicyMode" | "networkDomains">
): { allowed: boolean; matchedRule?: string; reason?: string } {
  if (policy.networkPolicyMode === "open") {
    return { allowed: true };
  }
  const matched = policy.networkDomains.find((rule) => domainMatchesPattern(hostname, rule));
  if (policy.networkPolicyMode === "denylist") {
    if (matched) {
      return {
        allowed: false,
        matchedRule: matched,
        reason: `Blocked by Security Policy denylist (${matched})`,
      };
    }
    return { allowed: true };
  }
  // allowlist
  if (matched) {
    return { allowed: true, matchedRule: matched };
  }
  return {
    allowed: false,
    reason: "Blocked by Security Policy allowlist (domain not permitted)",
  };
}

export function applyCustomRedactionPatterns(
  text: string,
  patterns: readonly string[]
): string {
  if (!text || !patterns || patterns.length === 0) return text;
  let out = text;
  for (const raw of patterns.slice(0, 20)) {
    const pat = raw.trim();
    if (!pat || pat.length > 160) continue;
    // Reject obvious catastrophic backtracking constructs
    if (/\([^)]*[+*][^)]*\)[+*]/.test(pat)) continue;
    try {
      const rx = new RegExp(pat, "gi");
      out = out.replace(rx, "***REDACTED***");
    } catch {
      // ignore invalid user regex safely
    }
  }
  return out;
}

// ── Executive Control Center, Maintenance & Audit DTOs ──

export type HealthCheckSeverity = "ok" | "warn" | "error";

export interface ConfigHealthCheckItem {
  id: string;
  severity: HealthCheckSeverity;
  titleVi: string;
  titleEn: string;
  detailVi: string;
  detailEn: string;
  targetTab: string;
  repairAction?: "repair_broken_refs" | "clean_orphan_overrides" | "reset_circuit_breakers";
}

export interface AiBudgetSnapshotDTO {
  todayUsd: number;
  monthUsd: number;
  todayTokens: number;
  dailyBudgetUsd: number;
  monthlyBudgetUsd: number;
  dailyTokenLimit: number;
  enforcement: AiBudgetEnforcementMode;
  dailyUsdPct: number;
  monthlyUsdPct: number;
  dailyTokenPct: number;
  exceededReasons: Array<"daily_usd" | "monthly_usd" | "daily_tokens">;
}

export interface ProviderCircuitStatusDTO {
  id: string;
  name: string;
  model: string;
  providerType: string;
  isLocalLoopback: boolean;
  consecutiveFailures: number;
  circuitOpen: boolean;
  cooldownRemainingSec: number;
  lastCategory?: string;
}

export interface EncryptionKeyHealthDTO {
  exists: boolean;
  validLength: boolean;
  fingerprint: string;
  envOverride: boolean;
  dataDirBasename: string;
}

export interface ControlCenterSnapshotDTO {
  generatedAt: number;
  healthScore: number;
  checks: ConfigHealthCheckItem[];
  budget: AiBudgetSnapshotDTO;
  providers: {
    total: number;
    localCount: number;
    openCircuits: number;
    items: ProviderCircuitStatusDTO[];
  };
  storage: {
    totalBytes: number;
    dbBytes: number;
    walBytes: number;
    mediaBytes: number;
    warningExceeded: boolean;
    walWarningExceeded: boolean;
  };
  security: {
    airGapLocalOnly: boolean;
    networkPolicyMode: OutboundNetworkPolicyMode;
    networkRulesCount: number;
    defaultEntityPrivacy: "standard" | "local_only";
    activeLocks: string[];
    localOnlyEntitiesCount: number;
    encryptionKey: EncryptionKeyHealthDTO;
  };
  governance: {
    modifiedSettingsCount: number;
    scopeOverridesCount: number;
    orphanOverridesCount: number;
    profilesCount: number;
    auditEntriesCount: number;
    lastAuditAt: number | null;
  };
}

export interface OrphanFileItemDTO {
  relativePath: string;
  folder: string;
  bytes: number;
  modifiedAt: number;
}

export interface SystemMaintenanceSnapshotDTO {
  sqlite: {
    journalMode: string;
    pageSize: number;
    pageCount: number;
    freelistCount: number;
    fragmentationPct: number;
    dbBytes: number;
    walBytes: number;
    shmBytes: number;
    quickCheck: string;
    vecLoaded: boolean;
    vecError: string | null;
  };
  indexes: {
    totalChunks: number;
    ftsRows: number;
    ftsSynced: boolean;
    embeddedChunks: number;
    embeddingCoveragePct: number;
    embeddingModels: Array<{ model: string; count: number }>;
    hasEmbeddingModelMismatch: boolean;
  };
  storage: {
    folders: Record<string, { bytes: number; fileCount: number }>;
    totalMediaBytes: number;
    orphanOverridesCount: number;
  };
  orphanScan?: {
    scannedAt: number;
    totalFiles: number;
    totalBytes: number;
    items: OrphanFileItemDTO[];
  };
}

export interface SettingsAuditLogItemDTO {
  id: string;
  action: string;
  source: string;
  summary: string;
  changedKeys: string[];
  before: Record<string, string | null>;
  after: Record<string, string | null>;
  scope: string;
  scopeId: string;
  createdAt: number;
}
