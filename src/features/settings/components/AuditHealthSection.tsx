"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  fetchControlCenterSnapshotApi,
  fetchSettingsAuditLogsApi,
  pruneSettingsAuditApi,
  rollbackSettingsAuditApi,
  runControlCenterRepairApi,
} from "../control-center-api";
import type {
  ControlCenterSnapshotDTO,
  SettingsAuditLogItemDTO,
} from "../governance-types";

export interface AuditHealthSectionProps {
  locale: "vi" | "en";
  onSelectTab: (tab: string) => void;
  onSettingsChanged: () => Promise<void>;
}

type RepairActionId =
  | "repair_broken_refs"
  | "clean_orphan_overrides"
  | "reset_circuit_breakers";

function ConfigHealthChecksCard({
  isVi,
  snapshot,
  loading,
  busy,
  notice,
  error,
  onReload,
  onRepair,
  onSelectTab,
}: {
  isVi: boolean;
  snapshot: ControlCenterSnapshotDTO | null;
  loading: boolean;
  busy: boolean;
  notice: string | null;
  error: string | null;
  onReload: () => void;
  onRepair: (action: RepairActionId) => void;
  onSelectTab: (tab: string) => void;
}) {
  return (
    <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-accent" />
          <h2 className="text-base font-semibold">
            {isVi
              ? "Kiểm định Sức khỏe & Lệch Cấu hình"
              : "Configuration Health & Drift Inspector"}
          </h2>
          {snapshot && (
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-mono text-xs font-semibold text-accent">
              {snapshot.healthScore}/100
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onReload}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2.5 py-1 text-xs hover:bg-bg-hover"
        >
          <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
          <span>{isVi ? "Kiểm tra lại" : "Re-scan"}</span>
        </button>
      </div>

      {snapshot && (
        <div className="space-y-2">
          {snapshot.checks.map((chk) => (
            <div
              key={chk.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-bg-primary px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                {chk.severity === "ok" ? (
                  <CheckCircle2
                    size={15}
                    className="mt-0.5 shrink-0"
                    style={{ color: "var(--success)" }}
                  />
                ) : (
                  <AlertTriangle
                    size={15}
                    className="mt-0.5 shrink-0"
                    style={{
                      color: chk.severity === "error" ? "var(--danger)" : "var(--warning)",
                    }}
                  />
                )}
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
                    disabled={busy}
                    onClick={() => onRepair(chk.repairAction!)}
                    className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-foreground disabled:opacity-40"
                  >
                    <Wrench size={12} />
                    <span>{isVi ? "Tự sửa 1 chạm" : "1-Click Repair"}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSelectTab(chk.targetTab)}
                  className="rounded-lg border border-border-subtle px-2.5 py-1 text-[11px] hover:border-accent"
                >
                  {isVi ? "Mở mục" : "Inspect"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {notice && (
        <div className="rounded-lg bg-accent-soft px-3 py-2 text-xs text-accent">{notice}</div>
      )}
      {error && (
        <div className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{error}</div>
      )}
    </section>
  );
}

function AuditLogEntryRow({
  entry,
  locale,
  isOpen,
  busy,
  onToggle,
  onRequestRollback,
}: {
  entry: SettingsAuditLogItemDTO;
  locale: "vi" | "en";
  isOpen: boolean;
  busy: boolean;
  onToggle: () => void;
  onRequestRollback: () => void;
}) {
  return (
    <div className="rounded-xl border border-border-subtle bg-bg-primary p-3 text-xs space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggle}
          className="flex items-center gap-1.5 text-left min-w-0 flex-1"
        >
          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span className="rounded bg-bg-secondary px-1.5 py-0.5 font-mono text-[10.5px] uppercase">
            {entry.action}
          </span>
          {entry.scope !== "global" && (
            <span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[10.5px] text-accent">
              {entry.scope}
            </span>
          )}
          <span className="font-medium truncate">{entry.summary}</span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono text-text-muted">
            {new Date(entry.createdAt).toLocaleString(locale)}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={onRequestRollback}
            className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2 py-1 text-[11px] font-medium hover:border-accent"
          >
            <RotateCcw size={11} />
            <span>Rollback</span>
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="space-y-1.5 pt-2 border-t border-border-subtle">
          {entry.changedKeys.map((key) => (
            <div
              key={key}
              className="rounded-lg bg-bg-elevated p-2 space-y-1 font-mono text-[11px]"
            >
              <div className="font-semibold text-accent">{key}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="rounded bg-danger-soft/50 p-1.5 break-all">
                  <span className="block text-[10px] text-text-muted">Before:</span>
                  {entry.before[key] === null
                    ? "<default/unset>"
                    : String(entry.before[key]).slice(0, 300)}
                </div>
                <div className="rounded bg-accent-soft/50 p-1.5 break-all">
                  <span className="block text-[10px] text-text-muted">After:</span>
                  {entry.after[key] === null
                    ? "<default/unset>"
                    : String(entry.after[key]).slice(0, 300)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AuditHealthSection({
  locale,
  onSelectTab,
  onSettingsChanged,
}: AuditHealthSectionProps) {
  const isVi = locale === "vi";
  const [snapshot, setSnapshot] = useState<ControlCenterSnapshotDTO | null>(null);
  const [logs, setLogs] = useState<SettingsAuditLogItemDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [rollbackTarget, setRollbackTarget] = useState<SettingsAuditLogItemDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [snap, audit] = await Promise.all([
        fetchControlCenterSnapshotApi(),
        fetchSettingsAuditLogsApi({ action: actionFilter, search, limit: 80 }),
      ]);
      setSnapshot(snap);
      setLogs(audit);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit & health data");
    } finally {
      setLoading(false);
    }
  }, [actionFilter, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRepair = async (
    action: "repair_broken_refs" | "clean_orphan_overrides" | "reset_circuit_breakers"
  ) => {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await runControlCenterRepairApi(action);
      setNotice(res.message);
      await Promise.all([loadAll(), onSettingsChanged()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-repair failed");
    } finally {
      setBusy(false);
    }
  };

  const confirmRollback = async () => {
    if (!rollbackTarget) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await rollbackSettingsAuditApi(rollbackTarget.id);
      setNotice(
        isVi
          ? `Đã khôi phục (Rollback) ${res.restoredCount} khóa cấu hình.`
          : `Rolled back ${res.restoredCount} setting key(s).`
      );
      setRollbackTarget(null);
      await Promise.all([loadAll(), onSettingsChanged()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rollback failed");
    } finally {
      setBusy(false);
    }
  };

  const handlePrune = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await pruneSettingsAuditApi();
      setNotice(
        isVi
          ? `Đã dọn ${res.deletedByAge + res.deletedByCap} bản ghi kiểm toán cũ.`
          : `Pruned ${res.deletedByAge + res.deletedByCap} old audit entries.`
      );
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ConfigHealthChecksCard
        isVi={isVi}
        snapshot={snapshot}
        loading={loading}
        busy={busy}
        notice={notice}
        error={error}
        onReload={() => void loadAll()}
        onRepair={(act) => void handleRepair(act)}
        onSelectTab={onSelectTab}
      />

      {/* Settings Change Audit Trail & 1-Click Rollback */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-semibold">
              {isVi ? "Nhật ký Kiểm toán Cấu hình & Rollback" : "Settings Audit Trail & 1-Click Rollback"}
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePrune()}
            className="rounded-lg border border-border-subtle px-2.5 py-1 text-xs hover:bg-bg-hover"
          >
            {isVi ? "Dọn bản ghi cũ" : "Prune old entries"}
          </button>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            aria-label={isVi ? "Lọc loại thao tác" : "Filter action type"}
            className="rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1.5"
          >
            <option value="all">{isVi ? "Mọi thao tác" : "All actions"}</option>
            <option value="save">save</option>
            <option value="json_import">json_import</option>
            <option value="profile_apply">profile_apply</option>
            <option value="override_set">override_set</option>
            <option value="override_delete">override_delete</option>
            <option value="reset">reset</option>
            <option value="rollback">rollback</option>
            <option value="repair">repair</option>
          </select>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isVi ? "Tìm theo khóa cấu hình hoặc mô tả..." : "Search by key or summary..."}
            className="flex-1 min-w-[160px] rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5"
          />
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-4 text-xs text-text-muted">
            <Loader2 size={14} className="animate-spin" />
            <span>{isVi ? "Đang tải lịch sử kiểm toán..." : "Loading audit trail..."}</span>
          </div>
        ) : logs.length === 0 ? (
          <p className="py-4 text-xs text-text-muted">
            {isVi
              ? "Chưa có bản ghi kiểm toán nào. Mọi thay đổi trong /settings sẽ tự động được ghi lại tại đây."
              : "No audit entries yet. Every change in /settings is automatically recorded here."}
          </p>
        ) : (
          <div className="space-y-2">
            {logs.map((entry) => (
              <AuditLogEntryRow
                key={entry.id}
                entry={entry}
                locale={locale}
                isOpen={expandedId === entry.id}
                busy={busy}
                onToggle={() => setExpandedId(expandedId === entry.id ? null : entry.id)}
                onRequestRollback={() => setRollbackTarget(entry)}
              />
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={rollbackTarget !== null}
        title={isVi ? "Khôi phục phiên bản cấu hình này?" : "Rollback to this configuration revision?"}
        description={
          rollbackTarget
            ? isVi
              ? `Khôi phục ${rollbackTarget.changedKeys.length} khóa về trạng thái trước thay đổi "${rollbackTarget.summary}". Thao tác rollback cũng sẽ được ghi nhận vào nhật ký kiểm toán.`
              : `Restore ${rollbackTarget.changedKeys.length} key(s) to their values before "${rollbackTarget.summary}". This rollback itself is logged in the audit trail.`
            : ""
        }
        confirmLabel={isVi ? "Xác nhận Rollback" : "Confirm Rollback"}
        cancelLabel={isVi ? "Hủy" : "Cancel"}
        loading={busy}
        onCancel={() => {
          if (!busy) setRollbackTarget(null);
        }}
        onConfirm={() => void confirmRollback()}
      />
    </div>
  );
}
