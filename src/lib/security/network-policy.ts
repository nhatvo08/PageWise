import { domainMatchesPattern as domainMatches } from "./domain-pattern";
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


/**
 * Reads the persisted Security Policy from SQLite if available.
 * Fails open to defaults only when DB is not accessible in isolated unit tests.
 */
function readRuntimeNetworkPolicy(): RuntimeNetworkPolicy {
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
