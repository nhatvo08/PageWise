"use client";

import React from "react";
import { HardDrive, Loader2, Search, Trash2 } from "lucide-react";
import type {
  SystemMaintenanceSettings,
  SystemMaintenanceSnapshotDTO,
} from "../governance-types";

function formatMb(bytes: number): string {
  return `${(bytes / 1048576).toFixed(2)} MiB`;
}

export function SystemEngineStorageCard({
  isVi,
  snap,
  scanningOrphans,
  selectedOrphans,
  onScanOrphans,
  onToggleOrphan,
  onRequestDeleteOrphans,
}: {
  isVi: boolean;
  snap: SystemMaintenanceSnapshotDTO | null;
  scanningOrphans: boolean;
  selectedOrphans: Set<string>;
  onScanOrphans: () => void;
  onToggleOrphan: (rel: string) => void;
  onRequestDeleteOrphans: () => void;
}) {
  return (
    <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-accent" />
          <h3 className="text-sm font-semibold">
            {isVi ? "Dung lượng Tệp & Quét Tệp mồ côi (Orphan Cleaner)" : "Media Storage & Orphan File Cleaner"}
          </h3>
        </div>
        <button
          type="button"
          disabled={scanningOrphans}
          onClick={onScanOrphans}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground disabled:opacity-50"
        >
          {scanningOrphans ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
          <span>{isVi ? "Quét thử tệp mồ côi (Dry-Run)" : "Scan Orphan Files (Dry-Run)"}</span>
        </button>
      </div>

      {snap && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {Object.entries(snap.storage.folders).map(([folder, info]) => (
            <div key={folder} className="rounded-lg border border-border-subtle bg-bg-primary p-2.5">
              <div className="font-mono text-[11px] text-text-muted truncate">{folder}</div>
              <div className="mt-0.5 font-mono font-semibold">{formatMb(info.bytes)}</div>
              <div className="text-[10.5px] text-text-muted">
                {info.fileCount} {isVi ? "tệp" : "files"}
              </div>
            </div>
          ))}
        </div>
      )}

      {snap?.orphanScan && (
        <div className="space-y-2.5 rounded-xl border border-border-subtle bg-bg-primary p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold">
              {snap.orphanScan.totalFiles === 0
                ? isVi
                  ? "Không tìm thấy tệp mồ côi nào."
                  : "No orphaned media files detected."
                : isVi
                  ? `Tìm thấy ${snap.orphanScan.totalFiles} tệp mồ côi (${formatMb(snap.orphanScan.totalBytes)})`
                  : `Found ${snap.orphanScan.totalFiles} orphaned file(s) (${formatMb(snap.orphanScan.totalBytes)})`}
            </div>
            {snap.orphanScan.totalFiles > 0 && (
              <button
                type="button"
                disabled={selectedOrphans.size === 0}
                onClick={onRequestDeleteOrphans}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold disabled:opacity-40"
                style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
              >
                <Trash2 size={12} />
                <span>
                  {isVi
                    ? `Xóa đã chọn (${selectedOrphans.size})`
                    : `Delete selected (${selectedOrphans.size})`}
                </span>
              </button>
            )}
          </div>

          {snap.orphanScan.items.length > 0 && (
            <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
              {snap.orphanScan.items.map((item) => (
                <label
                  key={item.relativePath}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedOrphans.has(item.relativePath)}
                      onChange={() => onToggleOrphan(item.relativePath)}
                      className="accent-[var(--danger)]"
                    />
                    <span className="font-mono text-[11px] truncate">{item.relativePath}</span>
                  </span>
                  <span className="font-mono text-[11px] text-text-muted shrink-0">
                    {formatMb(item.bytes)}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function SystemEngineThresholdsCard({
  isVi,
  settings,
  onChange,
}: {
  isVi: boolean;
  settings: SystemMaintenanceSettings;
  onChange: (next: SystemMaintenanceSettings) => void;
}) {
  return (
    <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-3 text-xs">
      <h3 className="text-sm font-semibold">
        {isVi ? "Ngưỡng cảnh báo & Lưu giữ Kiểm toán" : "Warning Thresholds & Audit Retention"}
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="space-y-1">
          <span className="font-medium text-text-secondary block">
            {isVi ? "Lưu lịch sử Audit (ngày)" : "Audit retention (days)"}
          </span>
          <input
            type="number"
            min={7}
            max={365}
            value={settings.autoPruneAuditDays}
            onChange={(e) =>
              onChange({
                ...settings,
                autoPruneAuditDays: Math.max(7, Math.min(365, Math.trunc(Number(e.target.value) || 30))),
              })
            }
            className="w-full rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1.5 font-mono"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-text-secondary block">
            {isVi ? "Số bản ghi Audit tối đa" : "Max audit entries"}
          </span>
          <input
            type="number"
            min={50}
            max={5000}
            step={50}
            value={settings.maxAuditEntries}
            onChange={(e) =>
              onChange({
                ...settings,
                maxAuditEntries: Math.max(50, Math.min(5000, Math.trunc(Number(e.target.value) || 500))),
              })
            }
            className="w-full rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1.5 font-mono"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-text-secondary block">
            {isVi ? "Cảnh báo tổng lưu trữ (MiB)" : "Storage warning (MiB)"}
          </span>
          <input
            type="number"
            min={50}
            max={10240}
            step={50}
            value={settings.storageWarningThresholdMb}
            onChange={(e) =>
              onChange({
                ...settings,
                storageWarningThresholdMb: Math.max(50, Math.min(10240, Math.trunc(Number(e.target.value) || 500))),
              })
            }
            className="w-full rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1.5 font-mono"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-text-secondary block">
            {isVi ? "Cảnh báo SQLite WAL (MiB)" : "WAL warning (MiB)"}
          </span>
          <input
            type="number"
            min={4}
            max={512}
            step={4}
            value={settings.walWarningThresholdMb}
            onChange={(e) =>
              onChange({
                ...settings,
                walWarningThresholdMb: Math.max(4, Math.min(512, Math.trunc(Number(e.target.value) || 32))),
              })
            }
            className="w-full rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1.5 font-mono"
          />
        </label>
      </div>
    </section>
  );
}
