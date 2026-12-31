import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

export interface RuntimeNetworkPolicy {
  networkPolicyMode: "open" | "denylist" | "allowlist";
  networkDomains: string[];
  maxExternalFetchMb: number;
}

const DEFAULT_POLICY: RuntimeNetworkPolicy = {
  networkPolicyMode: "open",
  networkDomains: [],
  maxExternalFetchMb: 20,
};

function domainMatches(hostname: string, pattern: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  const rule = pattern.trim().toLowerCase().replace(/\.$/, "");
  if (!host || !rule) return false;
  if (rule.startsWith("*.")) {
    const suffix = rule.slice(2);
    return suffix.length > 0 && host.endsWith("." + suffix) && host.length > suffix.length + 1;
  }
  return host === rule || host.endsWith("." + rule);
}

/**
 * Reads the persisted Security Policy from SQLite if available.
 * Fails open to defaults only when DB is not accessible in isolated unit tests.
 */
export function readRuntimeNetworkPolicy(): RuntimeNetworkPolicy {
  try {
    const db = getDb();
    const row = db
      .select({ value: schema.appSettings.value })
      .from(schema.appSettings)
      .where(eq(schema.appSettings.key, "securityPolicySettings"))
      .get();
    if (!row?.value) return DEFAULT_POLICY;
    const parsed = JSON.parse(row.value) as Record<string, unknown>;
    const mode =
      parsed.networkPolicyMode === "denylist" || parsed.networkPolicyMode === "allowlist"
        ? parsed.networkPolicyMode
        : "open";
    const domains = Array.isArray(parsed.networkDomains)
      ? parsed.networkDomains
          .filter((x): x is string => typeof x === "string")
          .map((x) => x.trim().toLowerCase())
          .filter(Boolean)
      : [];
    const maxMbRaw = Number(parsed.maxExternalFetchMb);
    const maxExternalFetchMb = Number.isFinite(maxMbRaw)
      ? Math.max(1, Math.min(50, Math.round(maxMbRaw)))
      : 20;
    return {
      networkPolicyMode: mode,
      networkDomains: domains,
      maxExternalFetchMb,
    };
  } catch {
    return DEFAULT_POLICY;
  }
}

export function assertOutboundHostAllowed(hostname: string): RuntimeNetworkPolicy {
  const policy = readRuntimeNetworkPolicy();
  if (policy.networkPolicyMode === "open") return policy;

  const matched = policy.networkDomains.find((rule) => domainMatches(hostname, rule));
  if (policy.networkPolicyMode === "denylist" && matched) {
    throw new Error(`Outbound host blocked by Security Policy denylist (${matched})`);
  }
  if (policy.networkPolicyMode === "allowlist" && !matched) {
    throw new Error("Outbound host blocked by Security Policy allowlist");
  }
  return policy;
}
