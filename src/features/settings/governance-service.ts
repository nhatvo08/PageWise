import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { gte } from "drizzle-orm";
import { getDataDir, getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { estimateRequestCostUsd } from "./ai-routing-utils";
import {
  parseAiGovernanceSettings,
  parseSecurityPolicySettings,
  parseSystemMaintenanceSettings,
  type AiBudgetSnapshotDTO,
  type AiGovernanceSettings,
  type EncryptionKeyHealthDTO,
  type SecurityPolicySettings,
  type SystemMaintenanceSettings,
} from "./governance-types";
import { resolveSetting } from "./hub-service";

export type LockedCapability =
  | "local_runtime"
  | "external_mcp"
  | "web_capture"
  | "debug_payload_logging";

export function getAiGovernanceSettings(): AiGovernanceSettings {
  return parseAiGovernanceSettings(resolveSetting("aiGovernanceSettings").value);
}

export function getSecurityPolicySettings(): SecurityPolicySettings {
  return parseSecurityPolicySettings(resolveSetting("securityPolicySettings").value);
}

export function getSystemMaintenanceSettings(): SystemMaintenanceSettings {
  return parseSystemMaintenanceSettings(resolveSetting("systemMaintenanceSettings").value);
}

export function assertCapabilityUnlocked(
  capability: LockedCapability,
  locale: "vi" | "en" = "vi"
): void {
  const sec = getSecurityPolicySettings();
  const lockedMap: Record<LockedCapability, { locked: boolean; vi: string; en: string }> = {
    local_runtime: {
      locked: sec.lockLocalRuntime,
      vi: "Local Runtime / CLI đã bị khóa bởi Chính sách Bảo mật trong /settings.",
      en: "Local Runtime / CLI is locked by Security Policy in /settings.",
    },
    external_mcp: {
      locked: sec.lockExternalMcp,
      vi: "Kết nối MCP Server ngoài đã bị khóa bởi Chính sách Bảo mật trong /settings.",
      en: "External MCP servers are locked by Security Policy in /settings.",
    },
    web_capture: {
      locked: sec.lockWebCapture,
      vi: "Thu thập nội dung Web đã bị khóa bởi Chính sách Bảo mật trong /settings.",
      en: "Web capture is locked by Security Policy in /settings.",
    },
    debug_payload_logging: {
      locked: sec.lockDebugPayloadLogging,
      vi: "Ghi Debug Payload đã bị khóa bởi Chính sách Bảo mật trong /settings.",
      en: "Debug payload logging is locked by Security Policy in /settings.",
    },
  };

  const entry = lockedMap[capability];
  if (entry.locked) {
    throw new ApiError(403, locale === "en" ? entry.en : entry.vi, "SECURITY_POLICY_LOCKED");
  }
}

export function getAiBudgetStatus(nowMs = Date.now()): AiBudgetSnapshotDTO {
  const gov = getAiGovernanceSettings();
  const db = getDb();
  const now = new Date(nowMs);
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const rows = db
    .select({
      model: schema.aiRequestLogs.model,
      inputTokens: schema.aiRequestLogs.inputTokens,
      outputTokens: schema.aiRequestLogs.outputTokens,
      estimatedCostUsd: schema.aiRequestLogs.estimatedCostUsd,
      createdAt: schema.aiRequestLogs.createdAt,
    })
    .from(schema.aiRequestLogs)
    .where(gte(schema.aiRequestLogs.createdAt, startOfMonth))
    .all();

  let todayUsd = 0;
  let monthUsd = 0;
  let todayTokens = 0;

  for (const row of rows) {
    const customCost =
      Object.keys(gov.customModelPricing).length > 0
        ? estimateRequestCostUsd(
            row.model,
            row.inputTokens,
            row.outputTokens,
            gov.customModelPricing
          )
        : null;
    const cost = customCost ?? row.estimatedCostUsd ?? 0;
    monthUsd += cost;
    if (row.createdAt >= startOfDay) {
      todayUsd += cost;
      todayTokens += (row.inputTokens ?? 0) + (row.outputTokens ?? 0);
    }
  }

  const exceededReasons: AiBudgetSnapshotDTO["exceededReasons"] = [];
  if (gov.dailyBudgetUsd > 0 && todayUsd >= gov.dailyBudgetUsd) {
    exceededReasons.push("daily_usd");
  }
  if (gov.monthlyBudgetUsd > 0 && monthUsd >= gov.monthlyBudgetUsd) {
    exceededReasons.push("monthly_usd");
  }
  if (gov.dailyTokenLimit > 0 && todayTokens >= gov.dailyTokenLimit) {
    exceededReasons.push("daily_tokens");
  }

  const pct = (val: number, cap: number) =>
    cap > 0 ? Math.min(999, Math.round((val / cap) * 100)) : 0;

  return {
    todayUsd: Number(todayUsd.toFixed(6)),
    monthUsd: Number(monthUsd.toFixed(6)),
    todayTokens,
    dailyBudgetUsd: gov.dailyBudgetUsd,
    monthlyBudgetUsd: gov.monthlyBudgetUsd,
    dailyTokenLimit: gov.dailyTokenLimit,
    enforcement: gov.budgetEnforcement,
    dailyUsdPct: pct(todayUsd, gov.dailyBudgetUsd),
    monthlyUsdPct: pct(monthUsd, gov.monthlyBudgetUsd),
    dailyTokenPct: pct(todayTokens, gov.dailyTokenLimit),
    exceededReasons,
  };
}

export function getEncryptionKeyHealth(): EncryptionKeyHealthDTO {
  const dataDir = getDataDir();
  const secretPath = path.join(dataDir, ".secret");
  const envOverride = Boolean(process.env.PAGEWISE_ENCRYPTION_KEY?.trim());
  let exists = false;
  let validLength = false;
  let fingerprint = "";

  if (envOverride) {
    const raw = process.env.PAGEWISE_ENCRYPTION_KEY!.trim();
    exists = true;
    validLength = raw.length >= 32;
    fingerprint = crypto.createHash("sha256").update(raw).digest("hex").slice(0, 12);
  } else {
    try {
      if (fs.lstatSync(secretPath).isFile()) {
        exists = true;
        const raw = fs.readFileSync(secretPath, "utf8").trim();
        validLength = raw.length >= 32;
        if (raw) {
          fingerprint = crypto.createHash("sha256").update(raw).digest("hex").slice(0, 12);
        }
      }
    } catch {
      exists = false;
    }
  }

  return {
    exists,
    validLength,
    fingerprint,
    envOverride,
    dataDirBasename: path.basename(dataDir) || "data",
  };
}

export function countOrphanScopeOverrides(): number {
  const db = getDb();
  const overrides = db
    .select({
      id: schema.settingsOverrides.id,
      scope: schema.settingsOverrides.scope,
      scopeId: schema.settingsOverrides.scopeId,
    })
    .from(schema.settingsOverrides)
    .all();
  if (overrides.length === 0) return 0;

  const courseIds = new Set(
    db.select({ id: schema.courses.id }).from(schema.courses).all().map((r) => r.id)
  );
  const docIds = new Set(
    db.select({ id: schema.documents.id }).from(schema.documents).all().map((r) => r.id)
  );

  let count = 0;
  for (const ov of overrides) {
    if (ov.scope === "course" && !courseIds.has(ov.scopeId)) count += 1;
    else if (ov.scope === "document" && !docIds.has(ov.scopeId)) count += 1;
  }
  return count;
}
