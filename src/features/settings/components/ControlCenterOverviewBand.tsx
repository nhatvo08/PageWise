"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  Cpu,
  HardDrive,
  History,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import {
  fetchControlCenterSnapshotApi,
  runControlCenterRepairApi,
} from "../control-center-api";
import type { ControlCenterSnapshotDTO } from "../governance-types";

function formatMb(bytes: number): string {
  return `${(bytes / 1048576).toFixed(2)} MiB`;
}

function ControlCenterMetrics({ snapshot, isVi, onSelectTab }: {
  snapshot: ControlCenterSnapshotDTO;
  isVi: boolean;
  onSelectTab: (tab: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
      <button
        type="button"
        onClick={() => onSelectTab("ai-governance")}
        className="rounded-xl border border-border-subtle bg-bg-primary p-3 text-left hover:border-accent transition-colors"
      >
        <div className="flex items-center justify-between text-[11px] text-text-muted">
          <span className="inline-flex items-center gap-1">
            <Cpu size={13} />
            {isVi ? "AI & Mạch bảo vệ" : "AI & Circuits"}
          </span>
          <ArrowUpRight size={13} />
        </div>
        <div className="mt-1 text-sm font-semibold font-mono">
          {snapshot.providers.total} {isVi ? "providers" : "providers"}
        </div>
        <div className="mt-0.5 text-[11px] text-text-secondary">
          {snapshot.providers.openCircuits > 0
            ? isVi
              ? `${snapshot.providers.openCircuits} mạch đang ngắt`
              : `${snapshot.providers.openCircuits} circuit(s) open`
            : isVi
              ? `${snapshot.providers.localCount} cục bộ · Tất cả ổn định`
              : `${snapshot.providers.localCount} local · All healthy`}
        </div>
      </button>

      <button
        type="button"
        onClick={() => onSelectTab("ai-governance")}
        className="rounded-xl border border-border-subtle bg-bg-primary p-3 text-left hover:border-accent transition-colors"
      >
        <div className="flex items-center justify-between text-[11px] text-text-muted">
          <span className="inline-flex items-center gap-1">
            <Coins size={13} />
            {isVi ? "Ngân sách AI" : "AI Spend"}
          </span>
          <ArrowUpRight size={13} />
        </div>
        <div className="mt-1 text-sm font-semibold font-mono">
          ${snapshot.budget.todayUsd.toFixed(4)}
          <span className="text-[11px] font-normal text-text-muted">
            {snapshot.budget.dailyBudgetUsd > 0
              ? ` / $${snapshot.budget.dailyBudgetUsd}`
              : isVi
                ? " hôm nay"
                : " today"}
          </span>
        </div>
        <div className="mt-0.5 text-[11px] text-text-secondary">
          {isVi
            ? `Tháng: $${snapshot.budget.monthUsd.toFixed(3)} · ${snapshot.budget.enforcement}`
            : `Month: $${snapshot.budget.monthUsd.toFixed(3)} · ${snapshot.budget.enforcement}`}
        </div>
      </button>

      <button
        type="button"
        onClick={() => onSelectTab("system-engine")}
        className="rounded-xl border border-border-subtle bg-bg-primary p-3 text-left hover:border-accent transition-colors"
      >
        <div className="flex items-center justify-between text-[11px] text-text-muted">
          <span className="inline-flex items-center gap-1">
            <HardDrive size={13} />
            {isVi ? "Lưu trữ & SQLite" : "Storage & SQLite"}
          </span>
          <ArrowUpRight size={13} />
        </div>
        <div className="mt-1 text-sm font-semibold font-mono">
          {formatMb(snapshot.storage.totalBytes)}
        </div>
        <div className="mt-0.5 text-[11px] text-text-secondary">
          DB {formatMb(snapshot.storage.dbBytes)} · WAL {formatMb(snapshot.storage.walBytes)}
        </div>
      </button>

      <button
        type="button"
        onClick={() => onSelectTab("security-policies")}
        className="rounded-xl border border-border-subtle bg-bg-primary p-3 text-left hover:border-accent transition-colors"
      >
        <div className="flex items-center justify-between text-[11px] text-text-muted">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck size={13} />
            {isVi ? "Bảo mật & Mạng" : "Security & Network"}
          </span>
          <ArrowUpRight size={13} />
        </div>
        <div className="mt-1 text-sm font-semibold">
          {snapshot.security.networkPolicyMode === "open"
            ? isVi
              ? "Mạng mở"
              : "Network open"
            : `${snapshot.security.networkPolicyMode} (${snapshot.security.networkRulesCount})`}
        </div>
        <div className="mt-0.5 text-[11px] text-text-secondary">
          {isVi
            ? `${snapshot.security.localOnlyEntitiesCount} mục Local-Only · Khóa ${snapshot.security.encryptionKey.validLength ? "OK" : "Cần kiểm tra"}`
            : `${snapshot.security.localOnlyEntitiesCount} Local-Only items · Key ${snapshot.security.encryptionKey.validLength ? "OK" : "Check"}`}
        </div>
      </button>
    </div>
  );
}

export function ControlCenterOverviewBand({
  locale,
  onSelectTab,
  onRefreshSettings,
}: {
  locale: "vi" | "en";
  onSelectTab: (tab: string) => void;
  onRefreshSettings: () => Promise<void>;
}) {
  const isVi = locale === "vi";
  const [snapshot, setSnapshot] = useState<ControlCenterSnapshotDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchControlCenterSnapshotApi();
      setSnapshot(data);
    } catch {
      setSnapshot(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRepair = async (
    action: "repair_broken_refs" | "clean_orphan_overrides" | "reset_circuit_breakers"
  ) => {
    setBusyAction(action);
    setNotice(null);
    try {
      const res = await runControlCenterRepairApi(action);
      setNotice(res.message);
      await Promise.all([load(), onRefreshSettings()]);
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !snapshot) {
    return (
      <section className="rounded-2xl border border-border-subtle bg-bg-elevated p-5">
        <div className="flex items-center gap-2 text-xs text-text-secondary">
          <Loader2 size={14} className="animate-spin" />
          <span>{isVi ? "Đang tải Trung tâm Điều khiển..." : "Loading Control Center..."}</span>
        </div>
      </section>
    );
  }

  if (!snapshot) return null;

  const scoreColor =
    snapshot.healthScore >= 85
      ? "var(--success)"
      : snapshot.healthScore >= 60
        ? "var(--warning)"
        : "var(--danger)";

  const alertChecks = snapshot.checks.filter((c) => c.severity !== "ok");

  return (
    <section className="rounded-2xl border border-border-subtle bg-bg-elevated p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-mono text-base font-bold border"
            style={{
              borderColor: scoreColor,
              color: scoreColor,
              backgroundColor: "var(--bg-primary)",
            }}
            aria-label={isVi ? "Điểm sức khỏe hệ thống" : "System health score"}
          >
            {snapshot.healthScore}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">
                {isVi ? "Trung tâm Điều khiển & Quản trị Hệ thống" : "System Control Center"}
              </h2>
              {snapshot.security.airGapLocalOnly && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                  style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                >
                  <ShieldCheck className="h-3 w-3" />
                  <span>Air-Gap</span>
                </span>
              )}
              {snapshot.security.activeLocks.length > 0 && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                  style={{ backgroundColor: "var(--warning-soft)", color: "var(--warning)" }}
                >
                  <ShieldAlert className="h-3 w-3" />
                  <span>
                    {snapshot.security.activeLocks.length}{" "}
                    {isVi ? "khóa chính sách" : "policy lock(s)"}
                  </span>
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-text-secondary">
              {isVi
                ? `${snapshot.governance.modifiedSettingsCount} tùy chỉnh đang hoạt động · ${snapshot.governance.scopeOverridesCount} ghi đè phạm vi · ${snapshot.governance.auditEntriesCount} bản ghi kiểm toán`
                : `${snapshot.governance.modifiedSettingsCount} modified settings · ${snapshot.governance.scopeOverridesCount} scope overrides · ${snapshot.governance.auditEntriesCount} audit entries`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle px-3 py-1.5 text-xs font-medium hover:bg-bg-hover"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          <span>{isVi ? "Quét lại" : "Refresh"}</span>
        </button>
      </div>

      {/* 4 Live Governance KPIs */}
      <ControlCenterMetrics {...{ snapshot, isVi, onSelectTab }} />

      {/* Actionable Alerts or All-Clear Banner */}
      {alertChecks.length > 0 ? (
        <div className="space-y-2">
          {alertChecks.slice(0, 3).map((chk) => (
            <div
              key={chk.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
              style={{
                borderColor:
                  chk.severity === "error" ? "var(--danger)" : "var(--warning)",
                backgroundColor:
                  chk.severity === "error" ? "var(--danger-soft)" : "var(--warning-soft)",
              }}
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <AlertTriangle
                  size={14}
                  className="mt-0.5 shrink-0"
                  style={{ color: chk.severity === "error" ? "var(--danger)" : "var(--warning)" }}
                />
                <div className="min-w-0">
                  <div className="font-semibold">{isVi ? chk.titleVi : chk.titleEn}</div>
                  <div className="text-[11px] text-text-secondary">
                    {isVi ? chk.detailVi : chk.detailEn}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {chk.repairAction && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleRepair(chk.repairAction!)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                    style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
                  >
                    <Wrench size={12} />
                    <span>{isVi ? "Tự sửa" : "Auto-fix"}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSelectTab(chk.targetTab)}
                  className="rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1 text-[11px] font-medium hover:border-accent"
                >
                  {isVi ? "Mở" : "Open"}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs"
          style={{
            borderColor: "var(--success)",
            backgroundColor: "var(--success-soft)",
            color: "var(--success)",
          }}
        >
          <CheckCircle2 size={15} className="shrink-0" />
          <span>
            {isVi
              ? "Tất cả kiểm tra cấu hình, SQLite và bảo mật đều đạt chuẩn."
              : "All configuration, SQLite, and security readiness checks passed."}
          </span>
        </div>
      )}

      {notice && (
        <div className="rounded-lg bg-accent-soft px-3 py-2 text-xs text-accent">{notice}</div>
      )}

      {/* Quick Admin Actions Bar */}
      <div className="flex flex-wrap gap-2 pt-1 border-t border-border-subtle">
        <button
          type="button"
          onClick={() => onSelectTab("audit-health")}
          className="inline-flex items-center gap-1.5 rounded-lg bg-bg-secondary px-2.5 py-1.5 text-xs font-medium hover:bg-accent-soft hover:text-accent"
        >
          <History size={13} />
          <span>{isVi ? "Lịch sử & Rollback" : "Audit & Rollback"}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab("system-engine")}
          className="inline-flex items-center gap-1.5 rounded-lg bg-bg-secondary px-2.5 py-1.5 text-xs font-medium hover:bg-accent-soft hover:text-accent"
        >
          <HardDrive size={13} />
          <span>{isVi ? "Bảo trì SQLite & Tệp" : "SQLite & Storage"}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab("agent-governance")}
          className="inline-flex items-center gap-1.5 rounded-lg bg-bg-secondary px-2.5 py-1.5 text-xs font-medium hover:bg-accent-soft hover:text-accent"
        >
          <Activity size={13} />
          <span>{isVi ? "Quyền Agent & Lịch tự động" : "Agent Policies & Schedules"}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab("diagnostics")}
          className="inline-flex items-center gap-1.5 rounded-lg bg-bg-secondary px-2.5 py-1.5 text-xs font-medium hover:bg-accent-soft hover:text-accent"
        >
          <ShieldCheck size={13} />
          <span>{isVi ? "Sao lưu ZIP & Nhật ký AI" : "Backup ZIP & AI Logs"}</span>
        </button>
      </div>
    </section>
  );
}
