import fs from "node:fs";
import path from "node:path";
import { desc, sql } from "drizzle-orm";
import { isSettingModified, settingsRegistry } from "@/core";
import { getDataDir, getDb, getSqlite, schema } from "@/db";
import { isLocalLoopbackProvider } from "@/features/sovereignty/server";
import {
  getProviderHealthSnapshot,
  resetProviderHealth,
} from "@/lib/ai/provider-health";
import { parseAiFallbackChain } from "./ai-routing-utils";
import { parseAiTaskRouting } from "./ai-routing-types";
import { findKeybindingConflicts, parseKeybindingsMap } from "./appearance-keybindings-types";
import { recordSettingsAudit } from "./audit-service";
import { backupStats } from "./backup-service";
import {
  countOrphanScopeOverrides,
  getAiBudgetStatus,
  getEncryptionKeyHealth,
} from "./governance-service";
import type {
  ConfigHealthCheckItem,
  ControlCenterSnapshotDTO,
  ProviderCircuitStatusDTO,
} from "./governance-types";
import { getRawGlobalSettingsMap } from "./hub-service";
import { parseAppSettingsRecord } from "./types";

function countBrokenProviderRefs(
  rawSettings: Record<string, string>,
  parsed: ReturnType<typeof parseAppSettingsRecord>,
  providerIds: Set<string>
): number {
  const taskRouting = parseAiTaskRouting(rawSettings.aiTaskRouting);
  const fallbackChain = parseAiFallbackChain(rawSettings.aiFallbackChain);
  let count = 0;
  if (parsed.chatDefaultProviderId && !providerIds.has(parsed.chatDefaultProviderId)) count += 1;
  if (parsed.chatCompareProviderId && !providerIds.has(parsed.chatCompareProviderId)) count += 1;
  for (const id of fallbackChain) {
    if (!providerIds.has(id)) count += 1;
  }
  for (const entry of Object.values(taskRouting)) {
    if (!entry) continue;
    if (entry.providerId && !providerIds.has(entry.providerId)) count += 1;
    if (entry.repairProviderId && !providerIds.has(entry.repairProviderId)) count += 1;
    for (const fid of entry.fallbackChain ?? []) {
      if (!providerIds.has(fid)) count += 1;
    }
  }
  return count;
}

export function getControlCenterSnapshot(): ControlCenterSnapshotDTO {
  const db = getDb();
  const sqlite = getSqlite();
  const rawSettings = getRawGlobalSettingsMap();
  const parsed = parseAppSettingsRecord(rawSettings);
  const gov = parsed.aiGovernanceSettings;
  const sec = parsed.securityPolicySettings;
  const maint = parsed.systemMaintenanceSettings;

  const providers = db.select().from(schema.aiProviders).all();
  const providerIds = new Set(providers.map((p) => p.id));
  const now = Date.now();

  const providerItems: ProviderCircuitStatusDTO[] = providers.map((p) => {
    const h = getProviderHealthSnapshot(p.id, now);
    return {
      id: p.id,
      name: p.name,
      model: p.model,
      providerType: p.providerType,
      isLocalLoopback: isLocalLoopbackProvider({
        providerType: p.providerType as "openai" | "google" | "anthropic" | "openai-compatible",
        baseUrl: p.baseUrl,
      }),
      consecutiveFailures: h.consecutiveFailures,
      circuitOpen: h.circuitOpen,
      cooldownRemainingSec: h.cooldownRemainingSec,
      lastCategory: h.lastCategory,
    };
  });

  const localCount = providerItems.filter((p) => p.isLocalLoopback).length;
  const openCircuits = providerItems.filter((p) => p.circuitOpen).length;
  const budget = getAiBudgetStatus(now);
  const encryptionKey = getEncryptionKeyHealth();
  const brokenProviderRefs = countBrokenProviderRefs(rawSettings, parsed, providerIds);
  const kbConflicts = findKeybindingConflicts(parseKeybindingsMap(rawSettings.keybindingsMap));

  const bStats = backupStats();
  const dbPath = path.join(getDataDir(), "pagewise.db");
  const dbBytes = fs.lstatSync(dbPath, { throwIfNoEntry: false })?.size ?? 0;
  const walBytes = fs.lstatSync(dbPath + "-wal", { throwIfNoEntry: false })?.size ?? 0;
  const mediaBytes = Object.entries(bStats)
    .filter(([k]) => k !== "pagewise.db")
    .reduce((sum, [, n]) => sum + Number(n ?? 0), 0);
  const totalBytes = dbBytes + walBytes + mediaBytes;
  const quickCheck = String(sqlite.pragma("quick_check", { simple: true }) ?? "unknown");

  const embModels = sqlite
    .prepare(
      `SELECT embedding_model AS model, count(*) AS cnt
       FROM document_chunks
       WHERE embedding IS NOT NULL AND embedding_model != ''
       GROUP BY embedding_model`
    )
    .all() as Array<{ model: string; cnt: number }>;

  const scopeOverridesCount = Number(
    db.select({ c: sql<number>`count(*)` }).from(schema.settingsOverrides).get()?.c ?? 0
  );
  const orphanOverridesCount = countOrphanScopeOverrides();
  const profilesCount = Number(
    db.select({ c: sql<number>`count(*)` }).from(schema.settingsProfiles).get()?.c ?? 0
  );
  const auditEntriesCount = Number(
    db.select({ c: sql<number>`count(*)` }).from(schema.settingsAuditLogs).get()?.c ?? 0
  );
  const lastAuditRow = db
    .select({ createdAt: schema.settingsAuditLogs.createdAt })
    .from(schema.settingsAuditLogs)
    .orderBy(desc(schema.settingsAuditLogs.createdAt))
    .limit(1)
    .get();

  const localOnlyCount =
    Number(sqlite.prepare("SELECT count(*) FROM documents WHERE privacy_mode = 'local_only'").pluck().get() ?? 0) +
    Number(sqlite.prepare("SELECT count(*) FROM notes WHERE privacy_mode = 'local_only'").pluck().get() ?? 0) +
    Number(sqlite.prepare("SELECT count(*) FROM courses WHERE privacy_mode = 'local_only'").pluck().get() ?? 0);

  const values: Record<string, unknown> = { ...rawSettings, ...parsed };
  let modifiedSettingsCount = 0;
  for (const def of settingsRegistry.list()) {
    if (!def.secret && isSettingModified(def, values[def.id])) modifiedSettingsCount += 1;
  }

  const activeLocks: string[] = [];
  if (sec.lockLocalRuntime) activeLocks.push("local_runtime");
  if (sec.lockExternalMcp) activeLocks.push("external_mcp");
  if (sec.lockWebCapture) activeLocks.push("web_capture");
  if (sec.lockDebugPayloadLogging) activeLocks.push("debug_payload_logging");

  const checks: ConfigHealthCheckItem[] = [];
  let score = 100;

  if (providers.length === 0) {
    score -= 20;
    checks.push({
      id: "no-providers",
      severity: "warn",
      titleVi: "Chưa cấu hình nhà cung cấp AI nào",
      titleEn: "No AI providers configured",
      detailVi: "Thêm ít nhất 1 provider (Cloud hoặc Ollama cục bộ) để kích hoạt tác vụ AI.",
      detailEn: "Add at least one AI provider (Cloud or local Ollama) to enable AI tasks.",
      targetTab: "ai",
    });
  } else if (!providers.some((p) => p.isDefaultChat === 1)) {
    score -= 10;
    checks.push({
      id: "no-default-chat",
      severity: "warn",
      titleVi: "Chưa gán vai trò Chat mặc định",
      titleEn: "No default Chat provider assigned",
      detailVi: "Chọn một provider làm vai trò Chat mặc định trong bảng phân vai.",
      detailEn: "Assign a default Chat role provider in Providers & Roles.",
      targetTab: "ai",
    });
  } else {
    checks.push({
      id: "providers-ready",
      severity: "ok",
      titleVi: `Đã kết nối ${providers.length} nhà cung cấp AI`,
      titleEn: `${providers.length} AI provider(s) configured`,
      detailVi: `${localCount} cục bộ (loopback) · ${providers.length - localCount} đám mây/từ xa.`,
      detailEn: `${localCount} local loopback · ${providers.length - localCount} cloud/remote.`,
      targetTab: "ai",
    });
  }

  if (gov.airGapLocalOnly && localCount === 0) {
    score -= 20;
    checks.push({
      id: "airgap-no-local",
      severity: "error",
      titleVi: "Đang bật Air-Gap nhưng chưa có Local AI Provider",
      titleEn: "Air-Gap enabled without any local loopback provider",
      detailVi: "Mọi yêu cầu AI sẽ bị chặn cho tới khi bạn thêm Ollama/LM Studio cục bộ hoặc tắt Air-Gap.",
      detailEn: "All AI calls will be blocked until you configure a local provider (e.g. Ollama) or disable Air-Gap.",
      targetTab: "ai-governance",
    });
  }

  if (openCircuits > 0) {
    score -= 10;
    checks.push({
      id: "open-circuits",
      severity: "warn",
      titleVi: `${openCircuits} provider đang ngắt mạch (Circuit Open)`,
      titleEn: `${openCircuits} provider circuit breaker(s) open`,
      detailVi: "Hệ thống đang tạm tránh provider lỗi liên tiếp và ưu tiên dự phòng.",
      detailEn: "Failing providers are temporarily bypassed in favor of healthy backups.",
      targetTab: "ai-governance",
      repairAction: "reset_circuit_breakers",
    });
  }

  if (budget.exceededReasons.length > 0) {
    score -= 12;
    checks.push({
      id: "budget-exceeded",
      severity: budget.enforcement === "block" ? "error" : "warn",
      titleVi: "Đã chạm ngưỡng ngân sách AI",
      titleEn: "AI budget threshold reached",
      detailVi: `Chế độ thực thi: ${budget.enforcement}. Hôm nay: $${budget.todayUsd.toFixed(4)}.`,
      detailEn: `Enforcement: ${budget.enforcement}. Today: $${budget.todayUsd.toFixed(4)}.`,
      targetTab: "ai-governance",
    });
  }

  if (brokenProviderRefs > 0) {
    score -= 12;
    checks.push({
      id: "broken-provider-refs",
      severity: "warn",
      titleVi: `Phát hiện ${brokenProviderRefs} tham chiếu provider không tồn tại`,
      titleEn: `Detected ${brokenProviderRefs} broken provider reference(s)`,
      detailVi: "Provider đã xóa vẫn còn trong Task Routing, Fallback Chain hoặc Chat Default.",
      detailEn: "Deleted provider IDs remain referenced in Task Routing, Fallback Chain, or Chat Default.",
      targetTab: "audit-health",
      repairAction: "repair_broken_refs",
    });
  }

  if (orphanOverridesCount > 0) {
    score -= 6;
    checks.push({
      id: "orphan-overrides",
      severity: "warn",
      titleVi: `${orphanOverridesCount} ghi đè phạm vi mồ côi`,
      titleEn: `${orphanOverridesCount} orphaned scope override(s)`,
      detailVi: "Ghi đè thuộc khóa học hoặc tài liệu đã bị xóa.",
      detailEn: "Scope override rows pointing to deleted courses or documents.",
      targetTab: "system-engine",
      repairAction: "clean_orphan_overrides",
    });
  }

  if (kbConflicts.length > 0) {
    score -= 6;
    checks.push({
      id: "keybinding-conflicts",
      severity: "warn",
      titleVi: `${kbConflicts.length} xung đột phím tắt`,
      titleEn: `${kbConflicts.length} keybinding conflict(s)`,
      detailVi: "Một số phím tắt đang gán trùng tổ hợp phím.",
      detailEn: "Multiple actions are bound to the same keyboard shortcut.",
      targetTab: "keybindings",
    });
  }

  if (embModels.length > 1) {
    score -= 14;
    checks.push({
      id: "embedding-mismatch",
      severity: "error",
      titleVi: `${embModels.length} model Embedding trộn lẫn trong Vector Index`,
      titleEn: `${embModels.length} mixed embedding models in Vector Index`,
      detailVi: `Model: ${embModels.map((m) => m.model).join(", ")}. Nên chuẩn hóa về 1 model duy nhất.`,
      detailEn: `Mixed models: ${embModels.map((m) => m.model).join(", ")}. Re-embed under one model for accurate RAG.`,
      targetTab: "system-engine",
    });
  }

  if (quickCheck !== "ok") {
    score -= 25;
    checks.push({
      id: "sqlite-integrity",
      severity: "error",
      titleVi: "SQLite Quick Check báo cảnh báo",
      titleEn: "SQLite Quick Check reported an issue",
      detailVi: `PRAGMA quick_check: ${quickCheck}`,
      detailEn: `PRAGMA quick_check: ${quickCheck}`,
      targetTab: "system-engine",
    });
  } else {
    checks.push({
      id: "sqlite-ok",
      severity: "ok",
      titleVi: "SQLite toàn vẹn & sẵn sàng",
      titleEn: "SQLite integrity verified",
      detailVi: `DB ${(dbBytes / 1048576).toFixed(2)} MiB · WAL ${(walBytes / 1048576).toFixed(2)} MiB.`,
      detailEn: `DB ${(dbBytes / 1048576).toFixed(2)} MiB · WAL ${(walBytes / 1048576).toFixed(2)} MiB.`,
      targetTab: "system-engine",
    });
  }

  if (encryptionKey.exists && !encryptionKey.validLength) {
    score -= 15;
    checks.push({
      id: "secret-key-weak",
      severity: "error",
      titleVi: "Khóa mã hóa .secret không đạt độ dài chuẩn",
      titleEn: "Encryption key (.secret) length invalid",
      detailVi: "Khóa mã hóa cần tối thiểu 32 ký tự để bảo vệ API key.",
      detailEn: "Encryption key should be at least 32 characters to protect stored API keys.",
      targetTab: "security-policies",
    });
  }

  const warningExceeded = totalBytes > maint.storageWarningThresholdMb * 1024 * 1024;
  const walWarningExceeded = walBytes > maint.walWarningThresholdMb * 1024 * 1024;
  if (walWarningExceeded) {
    score -= 5;
    checks.push({
      id: "wal-large",
      severity: "warn",
      titleVi: "File WAL SQLite vượt ngưỡng cảnh báo",
      titleEn: "SQLite WAL exceeds warning threshold",
      detailVi: `Hiện tại ${(walBytes / 1048576).toFixed(2)} MiB (ngưỡng ${maint.walWarningThresholdMb} MiB). Nên chạy WAL Checkpoint.`,
      detailEn: `Currently ${(walBytes / 1048576).toFixed(2)} MiB (threshold ${maint.walWarningThresholdMb} MiB). Run WAL Checkpoint.`,
      targetTab: "system-engine",
    });
  }

  return {
    generatedAt: now,
    healthScore: Math.max(0, Math.min(100, score)),
    checks,
    budget,
    providers: { total: providers.length, localCount, openCircuits, items: providerItems },
    storage: { totalBytes, dbBytes, walBytes, mediaBytes, warningExceeded, walWarningExceeded },
    security: {
      airGapLocalOnly: gov.airGapLocalOnly,
      networkPolicyMode: sec.networkPolicyMode,
      networkRulesCount: sec.networkDomains.length,
      defaultEntityPrivacy: sec.defaultEntityPrivacy,
      activeLocks,
      localOnlyEntitiesCount: localOnlyCount,
      encryptionKey,
    },
    governance: {
      modifiedSettingsCount,
      scopeOverridesCount,
      orphanOverridesCount,
      profilesCount,
      auditEntriesCount,
      lastAuditAt: lastAuditRow?.createdAt ?? null,
    },
  };
}

export function runControlCenterRepairAction(
  action: "repair_broken_refs" | "clean_orphan_overrides" | "reset_circuit_breakers"
): { ok: true; fixedCount: number; message: string } {
  const db = getDb();

  if (action === "reset_circuit_breakers") {
    resetProviderHealth();
    return { ok: true, fixedCount: 1, message: "All provider circuit breakers reset." };
  }

  if (action === "clean_orphan_overrides") {
    const courseIds = new Set(
      db.select({ id: schema.courses.id }).from(schema.courses).all().map((r) => r.id)
    );
    const docIds = new Set(
      db.select({ id: schema.documents.id }).from(schema.documents).all().map((r) => r.id)
    );
    const overrides = db.select().from(schema.settingsOverrides).all();
    let removed = 0;
    for (const ov of overrides) {
      const orphan =
        (ov.scope === "course" && !courseIds.has(ov.scopeId)) ||
        (ov.scope === "document" && !docIds.has(ov.scopeId));
      if (orphan) {
        db.delete(schema.settingsOverrides).where(sql`id = ${ov.id}`).run();
        removed += 1;
      }
    }
    return { ok: true, fixedCount: removed, message: `Removed ${removed} orphaned scope override(s).` };
  }

  const providerIds = new Set(
    db.select({ id: schema.aiProviders.id }).from(schema.aiProviders).all().map((p) => p.id)
  );
  const raw = getRawGlobalSettingsMap();
  const before: Record<string, string | null> = {};
  const after: Record<string, string | null> = {};
  let fixedCount = 0;
  const now = Date.now();

  const updateKey = (key: string, nextVal: string) => {
    before[key] = raw[key] ?? null;
    after[key] = nextVal;
    db.insert(schema.appSettings)
      .values({ key, value: nextVal, updatedAt: now })
      .onConflictDoUpdate({
        target: schema.appSettings.key,
        set: { value: nextVal, updatedAt: now },
      })
      .run();
  };

  if (raw.chatDefaultProviderId && !providerIds.has(raw.chatDefaultProviderId)) {
    updateKey("chatDefaultProviderId", "");
    fixedCount += 1;
  }
  if (raw.chatCompareProviderId && !providerIds.has(raw.chatCompareProviderId)) {
    updateKey("chatCompareProviderId", "");
    fixedCount += 1;
  }

  const fallback = parseAiFallbackChain(raw.aiFallbackChain);
  const cleanFallback = fallback.filter((id) => providerIds.has(id));
  if (cleanFallback.length !== fallback.length) {
    fixedCount += fallback.length - cleanFallback.length;
    updateKey("aiFallbackChain", JSON.stringify(cleanFallback));
  }

  const routing = parseAiTaskRouting(raw.aiTaskRouting);
  let routingChanged = false;
  for (const [taskId, entry] of Object.entries(routing)) {
    const next = { ...entry };
    if (next.providerId && !providerIds.has(next.providerId)) {
      delete next.providerId;
      routingChanged = true;
      fixedCount += 1;
    }
    if (next.repairProviderId && !providerIds.has(next.repairProviderId)) {
      delete next.repairProviderId;
      routingChanged = true;
      fixedCount += 1;
    }
    if (next.fallbackChain) {
      const kept = next.fallbackChain.filter((id) => providerIds.has(id));
      if (kept.length !== next.fallbackChain.length) {
        fixedCount += next.fallbackChain.length - kept.length;
        if (kept.length > 0) next.fallbackChain = kept;
        else delete next.fallbackChain;
        routingChanged = true;
      }
    }
    if (Object.keys(next).length === 0) delete routing[taskId];
    else routing[taskId] = next;
  }
  if (routingChanged) updateKey("aiTaskRouting", JSON.stringify(routing));

  if (fixedCount > 0) {
    recordSettingsAudit({
      action: "repair",
      source: "control-center",
      summary: `Auto-repaired ${fixedCount} broken provider reference(s)`,
      before,
      after,
    });
  }

  return { ok: true, fixedCount, message: `Repaired ${fixedCount} broken provider reference(s).` };
}
