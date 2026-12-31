import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  applyCustomRedactionPatterns,
  evaluateDomainAgainstNetworkPolicy,
  parseAiGovernanceSettings,
  parseSecurityPolicySettings,
  parseSystemMaintenanceSettings,
} from "@/features/settings";
import {
  assertCapabilityUnlocked,
  createProvider,
  getAiBudgetStatus,
  getEncryptionKeyHealth,
  getAiGovernanceSettings,
  getSecurityPolicySettings,
  getSystemMaintenanceSettings,
  getControlCenterSnapshot,
  getRawGlobalSettingsMap,
  getSystemMaintenanceSnapshot,
  listSettingsAuditLogs,
  recordAiRequestLog,
  resolveAiTaskRuntime,
  rollbackSettingsAuditLog,
  runControlCenterRepairAction,
  runSystemMaintenanceAction,
  saveAppSettings,
  upsertScopeOverride,
} from "@/features/settings/server";
import { assertOutboundHostAllowed } from "@/lib/security/network-policy";
import {
  getProviderHealthSnapshot,
  listProviderHealthSnapshots,
  recordProviderFailure,
  resetProviderHealth,
} from "@/lib/ai/provider-health";

describe("Settings Hub Phase 5 — Supreme Governance, Security, SQLite Engine & Audit Rollback", () => {
  let tmpDir: string;
  const origDataDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    resetDbForTests();
    resetProviderHealth();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-settings-phase5-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
  });

  afterEach(() => {
    resetProviderHealth();
    resetDbForTests();
    if (origDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = origDataDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("uses bounded settings defaults in a new workspace", () => {
    expect(getEncryptionKeyHealth().dataDirBasename).toBe(path.basename(tmpDir));
    expect(getAiGovernanceSettings()).toEqual(parseAiGovernanceSettings({}));
    expect(getSecurityPolicySettings()).toEqual(parseSecurityPolicySettings({}));
    expect(getSystemMaintenanceSettings()).toEqual(parseSystemMaintenanceSettings({}));
  });

  it("parses governance, security, and maintenance configs with strict bounds", () => {
    const gov = parseAiGovernanceSettings(
      JSON.stringify({
        airGapLocalOnly: true,
        dailyBudgetUsd: 5.5,
        monthlyBudgetUsd: 100,
        dailyTokenLimit: 250000,
        budgetEnforcement: "degrade_fast",
        circuitBreakerThreshold: 99,
        circuitBreakerCooldownSec: 1,
        customModelPricing: { "My-Model": { inputPer1M: 0.5, outputPer1M: 1.5 } },
      })
    );
    expect(gov.airGapLocalOnly).toBe(true);
    expect(gov.budgetEnforcement).toBe("degrade_fast");
    expect(gov.circuitBreakerThreshold).toBe(10);
    expect(gov.circuitBreakerCooldownSec).toBe(5);
    expect(gov.customModelPricing["my-model"]).toEqual({ inputPer1M: 0.5, outputPer1M: 1.5 });

    const sec = parseSecurityPolicySettings(
      JSON.stringify({
        networkPolicyMode: "allowlist",
        networkDomains: ["Wikipedia.org", "*.edu"],
        maxExternalFetchMb: 999,
        defaultEntityPrivacy: "local_only",
        lockLocalRuntime: true,
        customRedactionPatterns: ["INTERNAL-[0-9]{4}"],
      })
    );
    expect(sec.networkPolicyMode).toBe("allowlist");
    expect(sec.networkDomains).toEqual(["wikipedia.org", "*.edu"]);
    expect(sec.maxExternalFetchMb).toBe(50);
    expect(sec.defaultEntityPrivacy).toBe("local_only");
    expect(sec.lockLocalRuntime).toBe(true);

    const maint = parseSystemMaintenanceSettings(
      JSON.stringify({ autoPruneAuditDays: 2, maxAuditEntries: 99999 })
    );
    expect(maint.autoPruneAuditDays).toBe(7);
    expect(maint.maxAuditEntries).toBe(5000);
  });

  it("enforces Global AI Air-Gap Local-Only kill-switch at server runtime", () => {
    createProvider({
      name: "Cloud OpenAI",
      providerType: "openai",
      baseUrl: "",
      apiKey: "sk-test-1234567890",
      model: "gpt-4o",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 2048,
      isDefaultChat: true,
      isDefaultFast: false,
      isDefaultEmbedding: false,
      isDefaultVision: false,
    });

    saveAppSettings({
      aiGovernanceSettings: JSON.stringify({ airGapLocalOnly: true }),
    });

    expect(() => resolveAiTaskRuntime("standaloneChat", { locale: "en" })).toThrow(
      /Global AI Air-Gap/i
    );

    // Adding a local loopback provider and placing it in fallback allows Air-Gap to route locally
    const local = createProvider({
      name: "Local Ollama",
      providerType: "openai-compatible",
      baseUrl: "http://127.0.0.1:11434/v1",
      apiKey: "",
      model: "llama3.1",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 2048,
      isDefaultChat: false,
      isDefaultFast: true,
      isDefaultEmbedding: false,
      isDefaultVision: false,
    });
    saveAppSettings({
      aiFallbackChain: JSON.stringify([local.id]),
    });

    const resolved = resolveAiTaskRuntime("standaloneChat", { locale: "en" });
    expect(resolved.config?.id).toBe(local.id);
  });

  it("enforces AI Spend Budget Caps with block and degrade_fast modes + custom pricing", () => {
    const primary = createProvider({
      name: "Primary Heavy",
      providerType: "openai",
      baseUrl: "",
      apiKey: "sk-test-heavy-123456",
      model: "custom-expensive-model",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 2048,
      isDefaultChat: true,
      isDefaultFast: false,
      isDefaultEmbedding: false,
      isDefaultVision: false,
    });
    const fast = createProvider({
      name: "Fast Cheap",
      providerType: "openai",
      baseUrl: "",
      apiKey: "sk-test-fast-123456",
      model: "gpt-4o-mini",
      embeddingModel: "",
      temperature: 0.4,
      maxTokens: 2048,
      isDefaultChat: false,
      isDefaultFast: true,
      isDefaultEmbedding: false,
      isDefaultVision: false,
    });

    saveAppSettings({
      aiGovernanceSettings: JSON.stringify({
        dailyBudgetUsd: 1.0,
        budgetEnforcement: "block",
        customModelPricing: {
          "custom-expensive-model": { inputPer1M: 20, outputPer1M: 40 },
        },
      }),
    });

    // Record usage that exceeds $1.00 (50k input @ $20/1M = $1.00 + 10k output @ $40/1M = $0.40)
    recordAiRequestLog({
      task: "standaloneChat",
      providerId: primary.id,
      providerName: "Primary Heavy",
      model: "custom-expensive-model",
      status: "ok",
      inputTokens: 50_000,
      outputTokens: 10_000,
    });

    const status = getAiBudgetStatus();
    expect(status.todayUsd).toBeGreaterThanOrEqual(1.39);
    expect(status.exceededReasons).toContain("daily_usd");

    // Hard block throws 429
    expect(() => resolveAiTaskRuntime("standaloneChat", { locale: "en" })).toThrow(
      /AI Budget Policy/i
    );

    // Switching to degrade_fast automatically routes to the fast provider
    saveAppSettings({
      aiGovernanceSettings: JSON.stringify({
        dailyBudgetUsd: 1.0,
        budgetEnforcement: "degrade_fast",
        customModelPricing: {
          "custom-expensive-model": { inputPer1M: 20, outputPer1M: 40 },
        },
      }),
    });
    const degraded = resolveAiTaskRuntime("standaloneChat", { locale: "en" });
    expect(degraded.config?.id).toBe(fast.id);
  });

  it("enforces Outbound Network Domain Policy, Master Locks, and Custom Redaction Patterns", () => {
    expect(
      evaluateDomainAgainstNetworkPolicy("en.wikipedia.org", {
        networkPolicyMode: "allowlist",
        networkDomains: ["wikipedia.org"],
      }).allowed
    ).toBe(true);
    expect(
      evaluateDomainAgainstNetworkPolicy("evil.example", {
        networkPolicyMode: "allowlist",
        networkDomains: ["wikipedia.org"],
      }).allowed
    ).toBe(false);

    saveAppSettings({
      securityPolicySettings: JSON.stringify({
        networkPolicyMode: "denylist",
        networkDomains: ["blocked.example", "*.tracker.net"],
        lockLocalRuntime: true,
        lockExternalMcp: true,
        lockWebCapture: true,
        lockDebugPayloadLogging: true,
        customRedactionPatterns: ["PROJ-[0-9]{5}"],
      }),
    });

    expect(() => assertOutboundHostAllowed("blocked.example")).toThrow(/denylist/i);
    expect(() => assertOutboundHostAllowed("sub.tracker.net")).toThrow(/denylist/i);
    expect(() => assertOutboundHostAllowed("allowed.org")).not.toThrow();

    expect(() => assertCapabilityUnlocked("external_mcp", "en")).toThrow(/locked/i);
    expect(() => assertCapabilityUnlocked("web_capture", "en")).toThrow(/locked/i);
    expect(() => saveAppSettings({ diagDebugPayloadLogging: true })).toThrow(/locked/i);
    expect(() => saveAppSettings({ sandboxEnableLocalRuntime: true })).toThrow(/locked/i);

    const redacted = applyCustomRedactionPatterns("Ticket PROJ-12345 leaked", ["PROJ-[0-9]{5}"]);
    expect(redacted).toBe("Ticket ***REDACTED*** leaked");
  });

  it("records settings audit logs automatically and performs 1-click rollback cleanly", () => {
    saveAppSettings({ dailyGoalMinutes: 60, learnerLevel: "advanced" });
    const afterFirst = listSettingsAuditLogs({ limit: 10 });
    expect(afterFirst.length).toBeGreaterThanOrEqual(1);
    expect(afterFirst[0].changedKeys).toContain("dailyGoalMinutes");
    expect(afterFirst[0].after.dailyGoalMinutes).toBe("60");

    saveAppSettings({ dailyGoalMinutes: 120 });
    const logs = listSettingsAuditLogs({ limit: 10 });
    const latest = logs[0];
    expect(latest.before.dailyGoalMinutes).toBe("60");
    expect(latest.after.dailyGoalMinutes).toBe("120");

    const rb = rollbackSettingsAuditLog(latest.id);
    expect(rb.restoredCount).toBe(1);
    expect(getRawGlobalSettingsMap().dailyGoalMinutes).toBe("60");

    const afterRollback = listSettingsAuditLogs({ action: "rollback", limit: 10 });
    expect(afterRollback.length).toBe(1);
  });

  it("detects broken refs, orphan overrides, open circuits and repairs them safely", () => {
    saveAppSettings({
      chatDefaultProviderId: "prov_deleted_xyz",
      aiFallbackChain: JSON.stringify(["prov_deleted_xyz"]),
    });
    upsertScopeOverride("course", "course_deleted_999", "dailyGoalMinutes", 45);
    recordProviderFailure("prov_deleted_xyz", "timeout", Date.now(), {
      threshold: 1,
      cooldownMs: 60_000,
    });
    expect(getProviderHealthSnapshot("prov_deleted_xyz").circuitOpen).toBe(true);
    expect(listProviderHealthSnapshots()).toContainEqual(expect.objectContaining({
      providerId: "prov_deleted_xyz", circuitOpen: true,
    }));

    const before = getControlCenterSnapshot();
    expect(before.healthScore).toBeLessThan(100);
    expect(before.checks.some((c) => c.id === "broken-provider-refs")).toBe(true);
    expect(before.checks.some((c) => c.id === "orphan-overrides")).toBe(true);

    const fixedRefs = runControlCenterRepairAction("repair_broken_refs");
    expect(fixedRefs.fixedCount).toBeGreaterThanOrEqual(2);
    const fixedOrphans = runControlCenterRepairAction("clean_orphan_overrides");
    expect(fixedOrphans.fixedCount).toBe(1);
    runControlCenterRepairAction("reset_circuit_breakers");
    expect(getProviderHealthSnapshot("prov_deleted_xyz").circuitOpen).toBe(false);

    const after = getControlCenterSnapshot();
    expect(after.checks.some((c) => c.id === "broken-provider-refs")).toBe(false);
    expect(after.checks.some((c) => c.id === "orphan-overrides")).toBe(false);
  });

  it("inspects SQLite engine telemetry, dry-runs maintenance ops, and cleans orphan media files safely", () => {
    // Seed an orphan file inside uploads/
    const uploadsDir = path.join(tmpDir, "uploads");
    fs.mkdirSync(uploadsDir, { recursive: true });
    const orphanPath = path.join(uploadsDir, "unused-orphan-file.pdf");
    fs.writeFileSync(orphanPath, Buffer.alloc(4096, 1));

    // Ensure DB initialized
    getDb().select().from(schema.appSettings).all();

    const snap = getSystemMaintenanceSnapshot({ scanOrphans: true });
    expect(snap.sqlite.quickCheck).toBe("ok");
    expect(snap.orphanScan?.totalFiles).toBe(1);
    expect(snap.orphanScan?.items[0].relativePath).toBe("uploads/unused-orphan-file.pdf");

    // Dry-run must NOT delete the file
    const dry = runSystemMaintenanceAction({
      action: "clean_orphans",
      dryRun: true,
      paths: ["uploads/unused-orphan-file.pdf"],
    });
    expect(dry.dryRun).toBe(true);
    expect(dry.affectedCount).toBe(1);
    expect(fs.existsSync(orphanPath)).toBe(true);

    // Confirmed clean deletes the orphan file
    const clean = runSystemMaintenanceAction({
      action: "clean_orphans",
      dryRun: false,
      paths: ["uploads/unused-orphan-file.pdf"],
    });
    expect(clean.affectedCount).toBe(1);
    expect(fs.existsSync(orphanPath)).toBe(false);

    // WAL checkpoint, VACUUM, and FTS5 rebuild succeed cleanly
    expect(runSystemMaintenanceAction({ action: "wal_checkpoint", dryRun: false }).ok).toBe(true);
    expect(runSystemMaintenanceAction({ action: "vacuum", dryRun: false }).ok).toBe(true);
    expect(runSystemMaintenanceAction({ action: "rebuild_fts", dryRun: false }).ok).toBe(true);
  });
});
