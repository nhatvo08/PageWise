"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Database,
  Download,
  FileJson,
  FileText,
  Loader2,
  Trash2,
} from "lucide-react";
import {
  fetchStandaloneChatDataApi,
  type StandaloneChatDataResponse,
} from "../../api";

interface ChatSettingsDataTabProps {
  locale: "vi" | "en";
  onExportAll: (format: "json" | "md") => Promise<void>;
  onBulkDelete: (scope: "unpinned" | "all") => Promise<{ deletedCount: number }>;
}

type DataStats = StandaloneChatDataResponse["stats"] | null;

function DataStatsSection({
  isVi,
  loading,
  stats,
}: {
  isVi: boolean;
  loading: boolean;
  stats: DataStats;
}) {
  const cards = [
    { label: isVi ? "Hội thoại" : "Chats", value: stats?.totalSessions ?? 0 },
    { label: isVi ? "Đã ghim" : "Pinned", value: stats?.pinnedSessions ?? 0 },
    { label: isVi ? "Tin nhắn" : "Messages", value: stats?.totalMessages ?? 0 },
    { label: isVi ? "Dự án" : "Projects", value: stats?.projectCount ?? 0 },
  ];

  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-1.5">
        <Database className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Tổng quan dữ liệu Chat ngoài" : "Standalone Chat Overview"}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border p-3 text-center"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="text-lg font-bold tabular-nums"
              style={{ color: "var(--text-primary)" }}
            >
              {loading ? "—" : card.value}
            </div>
            <div
              className="text-[11px] mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              {card.label}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function DataExportSection({
  isVi,
  exporting,
  totalSessions,
  onExport,
}: {
  isVi: boolean;
  exporting: "json" | "md" | null;
  totalSessions: number;
  onExport: (format: "json" | "md") => void;
}) {
  const options = [
    {
      format: "json" as const,
      Icon: FileJson,
      title: isVi ? "Xuất toàn bộ (.json)" : "Export All (.json)",
      desc: isVi
        ? "Đầy đủ metadata, dự án và toàn bộ tin nhắn"
        : "Full structured backup with metadata & messages",
    },
    {
      format: "md" as const,
      Icon: FileText,
      title: isVi ? "Xuất toàn bộ (.md)" : "Export All (.md)",
      desc: isVi
        ? "Tài liệu Markdown dễ đọc và lưu trữ lâu dài"
        : "Clean Markdown archive ready for reading",
    },
  ];

  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-1.5">
        <Download className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Sao lưu & Xuất lịch sử" : "Backup & Export History"}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {options.map(({ format, Icon, title, desc }) => (
          <button
            key={format}
            type="button"
            disabled={exporting !== null || totalSessions === 0}
            onClick={() => onExport(format)}
            className="flex items-center gap-3 rounded-2xl border p-3.5 text-left cursor-pointer transition-colors hover:bg-[var(--bg-secondary)] disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {exporting === format ? (
              <Loader2 className="h-5 w-5 animate-spin shrink-0" />
            ) : (
              <Icon className="h-5 w-5 shrink-0" style={{ color: "var(--accent)" }} />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold">{title}</div>
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {desc}
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

function DataCleanupSection({
  isVi,
  unpinnedCount,
  totalSessions,
  deleting,
  confirmScope,
  onSelectScope,
  onCancel,
  onConfirmDelete,
}: {
  isVi: boolean;
  unpinnedCount: number;
  totalSessions: number;
  deleting: boolean;
  confirmScope: "unpinned" | "all" | null;
  onSelectScope: (scope: "unpinned" | "all") => void;
  onCancel: () => void;
  onConfirmDelete: () => void;
}) {
  const confirmText =
    confirmScope === "unpinned"
      ? isVi
        ? `Xác nhận xóa vĩnh viễn ${unpinnedCount} hội thoại chưa ghim?`
        : `Permanently delete ${unpinnedCount} unpinned chat(s)?`
      : isVi
        ? `Xác nhận xóa vĩnh viễn TOÀN BỘ ${totalSessions} hội thoại (kể cả đã ghim)?`
        : `Permanently delete ALL ${totalSessions} standalone chats (including pinned)?`;

  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-1.5">
        <AlertTriangle className="h-3.5 w-3.5" style={{ color: "var(--danger)" }} />
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--danger)" }}
        >
          {isVi ? "Dọn dẹp lịch sử chat ngoài" : "Cleanup Standalone History"}
        </span>
      </div>

      <div
        className="rounded-2xl border p-3.5 space-y-3"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {isVi
            ? "Thao tác xóa chỉ áp dụng cho các hội thoại Chat AI ở ngoài, KHÔNG ảnh hưởng đến hội thoại trong Tài liệu (/reader), Ghi chú hay Dự án."
            : "Cleanup only affects standalone AI chats and will NOT touch Document chats (/reader), Notes, or Projects."}
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={unpinnedCount === 0 || deleting}
            onClick={() => onSelectScope("unpinned")}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors hover:bg-[var(--danger-soft)] disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--danger)",
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>
              {isVi
                ? `Xóa hội thoại chưa ghim (${unpinnedCount})`
                : `Delete unpinned chats (${unpinnedCount})`}
            </span>
          </button>

          <button
            type="button"
            disabled={totalSessions === 0 || deleting}
            onClick={() => onSelectScope("all")}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>
              {isVi
                ? `Xóa toàn bộ lịch sử (${totalSessions})`
                : `Clear all history (${totalSessions})`}
            </span>
          </button>
        </div>

        {confirmScope && (
          <div
            className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            style={{
              backgroundColor: "var(--danger-soft)",
              borderColor: "var(--danger)",
            }}
          >
            <span className="text-xs font-medium" style={{ color: "var(--danger)" }}>
              {confirmText}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={deleting}
                onClick={onCancel}
                className="rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  color: "var(--text-primary)",
                }}
              >
                {isVi ? "Hủy" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={onConfirmDelete}
                className="inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer text-white"
                style={{ backgroundColor: "var(--danger)" }}
              >
                {deleting && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>{isVi ? "Xác nhận xóa" : "Confirm Delete"}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function ChatSettingsDataTab({
  locale,
  onExportAll,
  onBulkDelete,
}: ChatSettingsDataTabProps) {
  const isVi = locale === "vi";
  const [stats, setStats] = useState<DataStats>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<"json" | "md" | null>(null);
  const [confirmScope, setConfirmScope] = useState<"unpinned" | "all" | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchStandaloneChatDataApi(false);
      setStats(res.stats);
    } catch {
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const handleExport = async (format: "json" | "md") => {
    setExporting(format);
    try {
      await onExportAll(format);
    } finally {
      setExporting(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmScope) return;
    setDeleting(true);
    try {
      await onBulkDelete(confirmScope);
      setConfirmScope(null);
      await loadStats();
    } finally {
      setDeleting(false);
    }
  };

  const totalSessions = stats?.totalSessions ?? 0;
  const unpinnedCount = stats
    ? Math.max(0, stats.totalSessions - stats.pinnedSessions)
    : 0;

  return (
    <div className="space-y-6">
      <DataStatsSection isVi={isVi} loading={loading} stats={stats} />
      <DataExportSection
        isVi={isVi}
        exporting={exporting}
        totalSessions={totalSessions}
        onExport={(format) => void handleExport(format)}
      />
      <DataCleanupSection
        isVi={isVi}
        unpinnedCount={unpinnedCount}
        totalSessions={totalSessions}
        deleting={deleting}
        confirmScope={confirmScope}
        onSelectScope={setConfirmScope}
        onCancel={() => setConfirmScope(null)}
        onConfirmDelete={() => void handleConfirmDelete()}
      />
    </div>
  );
}
