"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Database,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  fetchMaintenanceSnapshotApi,
  runMaintenanceActionApi,
} from "../control-center-api";
import type {
  SystemMaintenanceSettings,
  SystemMaintenanceSnapshotDTO,
} from "../governance-types";
import type { SaveIndicatorState } from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";
import {
  SystemEngineStorageCard,
  SystemEngineThresholdsCard,
} from "./SystemEngineStorageCard";

function formatMb(bytes: number): string {
  return `${(bytes / 1048576).toFixed(2)} MiB`;
}

type PendingOp = {
  action: "wal_checkpoint" | "vacuum" | "rebuild_fts" | "purge_orphan_overrides" | "clean_orphans";
  title: string;
  preview: string;
  paths?: string[];
  danger?: boolean;
};

export interface SystemEngineSectionProps {
  locale: "vi" | "en";
  settings: SystemMaintenanceSettings;
  saveStatus: SaveIndicatorState;
  onChange: (next: SystemMaintenanceSettings, immediate?: boolean) => void;
}

export function SystemEngineSection({
  locale,
  settings,
  saveStatus,
  onChange,
}: SystemEngineSectionProps) {
  const isVi = locale === "vi";
  const [snap, setSnap] = useState<SystemMaintenanceSnapshotDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanningOrphans, setScanningOrphans] = useState(false);
  const [selectedOrphans, setSelectedOrphans] = useState<Set<string>>(new Set());
  const [pendingOp, setPendingOp] = useState<PendingOp | null>(null);
  const [runningOp, setRunningOp] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (scanOrphans = false) => {
    if (scanOrphans) setScanningOrphans(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await fetchMaintenanceSnapshotApi(scanOrphans);
      setSnap(data);
      if (data.orphanScan) {
        setSelectedOrphans(new Set(data.orphanScan.items.map((i) => i.relativePath)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load system engine stats");
    } finally {
      setLoading(false);
      setScanningOrphans(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const prepareOperation = async (
    action: PendingOp["action"],
    title: string,
    options?: { paths?: string[]; danger?: boolean }
  ) => {
    setError(null);
    setNotice(null);
    try {
      const dry = await runMaintenanceActionApi({
        action,
        dryRun: true,
        paths: options?.paths,
      });
      setPendingOp({
        action,
        title,
        preview: dry.details,
        paths: options?.paths,
        danger: options?.danger,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dry-run preview failed");
    }
  };

  const executePending = async () => {
    if (!pendingOp) return;
    setRunningOp(true);
    setError(null);
    try {
      const res = await runMaintenanceActionApi({
        action: pendingOp.action,
        dryRun: false,
        paths: pendingOp.paths,
      });
      setNotice(res.details);
      setPendingOp(null);
      await load(pendingOp.action === "clean_orphans");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Maintenance operation failed");
    } finally {
      setRunningOp(false);
    }
  };

  const toggleOrphanPath = (rel: string) => {
    setSelectedOrphans((prev) => {
      const next = new Set(prev);
      if (next.has(rel)) next.delete(rel);
      else next.add(rel);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-accent" />
            <h2 className="text-base font-semibold">
              {isVi ? "Động cơ SQLite & Trạng thái Chỉ mục" : "SQLite Engine & Index Telemetry"}
            </h2>
            <SaveStatusBadge status={saveStatus} />
          </div>
          <button
            type="button"
            onClick={() => void load(false)}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2.5 py-1 text-xs hover:bg-bg-hover"
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            <span>{isVi ? "Làm mới" : "Refresh"}</span>
          </button>
        </div>

        {loading && !snap ? (
          <div className="flex items-center gap-2 py-4 text-xs text-text-muted">
            <Loader2 size={14} className="animate-spin" />
            <span>{isVi ? "Đang đọc thông số SQLite..." : "Inspecting SQLite engine..."}</span>
          </div>
        ) : snap ? (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-lg border border-border-subtle bg-bg-primary p-3">
                <div className="text-[11px] text-text-muted">SQLite DB / WAL</div>
                <div className="mt-1 font-mono font-semibold">{formatMb(snap.sqlite.dbBytes)}</div>
                <div className="text-[10.5px] font-mono text-text-muted">
                  WAL {formatMb(snap.sqlite.walBytes)} · {snap.sqlite.journalMode.toUpperCase()}
                </div>
              </div>
              <div className="rounded-lg border border-border-subtle bg-bg-primary p-3">
                <div className="text-[11px] text-text-muted">
                  {isVi ? "Phân mảnh & Quick Check" : "Fragmentation & Check"}
                </div>
                <div className="mt-1 font-mono font-semibold">{snap.sqlite.fragmentationPct}%</div>
                <div className="text-[10.5px] font-mono text-text-muted">
                  {snap.sqlite.freelistCount}/{snap.sqlite.pageCount} pgs · {snap.sqlite.quickCheck}
                </div>
              </div>
              <div className="rounded-lg border border-border-subtle bg-bg-primary p-3">
                <div className="text-[11px] text-text-muted">FTS5 & sqlite-vec</div>
                <div className="mt-1 font-mono font-semibold">
                  {snap.indexes.ftsRows}/{snap.indexes.totalChunks}
                </div>
                <div className="text-[10.5px] font-mono text-text-muted">
                  vec: {snap.sqlite.vecLoaded ? "loaded" : "fallback"} ·{" "}
                  {snap.indexes.ftsSynced ? "synced" : "drift"}
                </div>
              </div>
              <div className="rounded-lg border border-border-subtle bg-bg-primary p-3">
                <div className="text-[11px] text-text-muted">
                  {isVi ? "Độ phủ Vector Embedding" : "Vector Embedding Coverage"}
                </div>
                <div className="mt-1 font-mono font-semibold">
                  {snap.indexes.embeddingCoveragePct}%
                </div>
                <div className="text-[10.5px] font-mono text-text-muted">
                  {snap.indexes.embeddedChunks}/{snap.indexes.totalChunks} chunks
                </div>
              </div>
            </div>

            {snap.indexes.hasEmbeddingModelMismatch && (
              <div
                className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs"
                style={{
                  borderColor: "var(--danger)",
                  backgroundColor: "var(--danger-soft)",
                  color: "var(--danger)",
                }}
              >
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                <span>
                  {isVi
                    ? `Phát hiện trộn lẫn nhiều model Embedding trong cùng Vector Index: ${snap.indexes.embeddingModels.map((m) => `${m.model} (${m.count})`).join(", ")}. Hãy chạy tái tạo embedding về một model thống nhất.`
                    : `Mixed embedding models detected in Vector Index: ${snap.indexes.embeddingModels.map((m) => `${m.model} (${m.count})`).join(", ")}. Re-embed under a single model.`}
                </span>
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-border-subtle">
              <div className="text-xs font-semibold">
                {isVi
                  ? "Bảng điều khiển Bảo trì (Luôn Quét thử Dry-Run trước khi chạy)"
                  : "Maintenance Console (Dry-Run Preview Required)"}
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    void prepareOperation(
                      "wal_checkpoint",
                      isVi ? "Chạy WAL Checkpoint (TRUNCATE)" : "Run WAL Checkpoint (TRUNCATE)"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-medium hover:border-accent"
                >
                  <Sparkles size={13} className="text-accent" />
                  <span>WAL Checkpoint</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void prepareOperation(
                      "vacuum",
                      isVi ? "Chạy VACUUM + ANALYZE" : "Run VACUUM + ANALYZE"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-medium hover:border-accent"
                >
                  <Database size={13} className="text-accent" />
                  <span>VACUUM + ANALYZE</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void prepareOperation(
                      "rebuild_fts",
                      isVi ? "Tái tạo Chỉ mục FTS5" : "Rebuild FTS5 Search Index"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-medium hover:border-accent"
                >
                  <Search size={13} className="text-accent" />
                  <span>{isVi ? "Tái tạo FTS5" : "Rebuild FTS5"}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void prepareOperation(
                      "purge_orphan_overrides",
                      isVi ? "Dọn ghi đè phạm vi mồ côi" : "Purge Orphaned Scope Overrides",
                      { danger: true }
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-medium hover:border-accent"
                >
                  <Trash2 size={13} className="text-danger" />
                  <span>
                    {isVi
                      ? `Dọn ghi đè mồ côi (${snap.storage.orphanOverridesCount})`
                      : `Purge Orphan Overrides (${snap.storage.orphanOverridesCount})`}
                  </span>
                </button>
              </div>
            </div>
          </>
        ) : null}

        {notice && <div className="rounded-lg bg-accent-soft px-3 py-2 text-xs text-accent">{notice}</div>}
        {error && (
          <div className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{error}</div>
        )}
      </section>

      <SystemEngineStorageCard
        isVi={isVi}
        snap={snap}
        scanningOrphans={scanningOrphans}
        selectedOrphans={selectedOrphans}
        onScanOrphans={() => void load(true)}
        onToggleOrphan={toggleOrphanPath}
        onRequestDeleteOrphans={() =>
          void prepareOperation(
            "clean_orphans",
            isVi
              ? `Xóa ${selectedOrphans.size} tệp mồ côi đã chọn`
              : `Delete ${selectedOrphans.size} selected orphaned file(s)`,
            { paths: Array.from(selectedOrphans), danger: true }
          )
        }
      />

      <SystemEngineThresholdsCard
        isVi={isVi}
        settings={settings}
        onChange={(next) => onChange(next)}
      />

      <ConfirmDialog
        open={pendingOp !== null}
        title={pendingOp?.title ?? ""}
        description={
          pendingOp
            ? `${pendingOp.preview}\n${isVi ? "Xác nhận thực thi thao tác bảo trì này?" : "Confirm executing this maintenance operation?"}`
            : ""
        }
        confirmLabel={isVi ? "Thực thi" : "Execute"}
        cancelLabel={isVi ? "Hủy" : "Cancel"}
        danger={pendingOp?.danger}
        loading={runningOp}
        onCancel={() => {
          if (!runningOp) setPendingOp(null);
        }}
        onConfirm={() => void executePending()}
      />
    </div>
  );
}
