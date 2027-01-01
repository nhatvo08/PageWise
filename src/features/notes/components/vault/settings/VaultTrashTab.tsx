"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Loader2,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { VaultTrashItem, VaultTrashItemKind } from "@/contracts";
import {
  emptyVaultTrashApi,
  fetchVaultTrashApi,
  permanentDeleteTrashItemApi,
  restoreAllTrashApi,
  restoreTrashItemApi,
} from "../../../vault-extras-api";
import { VaultTrashItemRow } from "./VaultTrashItemRow";

interface VaultTrashTabProps {
  locale: "vi" | "en";
  retentionDays: number;
  onChangeRetentionDays: (days: number) => void;
  onVaultMutated: () => void;
}

function VaultTrashHeaderBar(props: {
  isVi: boolean;
  retentionDays: number;
  totalCount: number;
  bulkBusy: boolean;
  onChangeRetentionDays: (days: number) => void;
  onRestoreAll: () => void;
  onRequestEmpty: () => void;
}) {
  const {
    isVi,
    retentionDays,
    totalCount,
    bulkBusy,
    onChangeRetentionDays,
    onRestoreAll,
    onRequestEmpty,
  } = props;
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div>
        <h4 className="text-xs font-bold">
          {isVi ? "Thùng rác Ghi chú" : "Notes Trash"}
        </h4>
        <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
          {isVi
            ? "Các ghi chú, thư mục, canvas và tệp đính kèm đã xóa được giữ an toàn để bạn khôi phục bất cứ lúc nào."
            : "Deleted notes, folders, canvases, and attachments are kept safely here for easy recovery."}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-[11px]">
          <span style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Tự dọn sau:" : "Auto-purge:"}
          </span>
          <select
            value={retentionDays}
            onChange={(e) => onChangeRetentionDays(Number(e.target.value))}
            className="rounded-lg border px-2 py-1 text-[11px] outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <option value={7}>{isVi ? "7 ngày" : "7 days"}</option>
            <option value={30}>{isVi ? "30 ngày" : "30 days"}</option>
            <option value={90}>{isVi ? "90 ngày" : "90 days"}</option>
            <option value={0}>{isVi ? "Không tự xóa" : "Never"}</option>
          </select>
        </label>

        {totalCount > 0 && (
          <>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={onRestoreAll}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)] disabled:opacity-50"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <RotateCcw className="h-3 w-3" />
              <span>{isVi ? "Khôi phục tất cả" : "Restore all"}</span>
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={onRequestEmpty}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              <Trash2 className="h-3 w-3" />
              <span>{isVi ? "Dọn sạch thùng rác" : "Empty trash"}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function VaultTrashPreviewBox({
  item,
  isVi,
  onClose,
}: {
  item: VaultTrashItem;
  isVi: boolean;
  onClose: () => void;
}) {
  return (
    <div
      className="rounded-xl border p-3.5 space-y-2"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--accent)",
      }}
    >
      <div className="flex items-center justify-between text-xs font-semibold">
        <span>
          {isVi ? "Xem trước:" : "Preview:"} {item.title}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-[11px] underline cursor-pointer"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Đóng" : "Close"}
        </button>
      </div>
      <pre
        className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg p-2.5 text-[11px] font-mono"
        style={{
          backgroundColor: "var(--bg-secondary)",
          color: "var(--text-primary)",
        }}
      >
        {item.previewText}
      </pre>
    </div>
  );
}

export function VaultTrashTab({
  locale,
  retentionDays,
  onChangeRetentionDays,
  onVaultMutated,
}: VaultTrashTabProps) {
  const isVi = locale === "vi";
  const [kindFilter, setKindFilter] = useState<VaultTrashItemKind | "all">("all");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<VaultTrashItem[]>([]);
  const [counts, setCounts] = useState({
    all: 0,
    note: 0,
    folder: 0,
    canvas: 0,
    attachment: 0,
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [previewItem, setPreviewItem] = useState<VaultTrashItem | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [confirmPermItem, setConfirmPermItem] = useState<VaultTrashItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTrash = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchVaultTrashApi({
        kind: kindFilter,
        q: query.trim() || undefined,
      });
      setItems(res.items);
      setCounts(res.counts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load trash");
    } finally {
      setLoading(false);
    }
  }, [kindFilter, query]);

  useEffect(() => {
    const timer = setTimeout(() => void loadTrash(), 120);
    return () => clearTimeout(timer);
  }, [loadTrash]);

  const handleRestore = async (item: VaultTrashItem) => {
    setBusyId(item.id);
    setError(null);
    try {
      await restoreTrashItemApi(item.kind, item.id, true);
      if (previewItem?.id === item.id) setPreviewItem(null);
      await loadTrash();
      onVaultMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restore failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleRestoreAll = async () => {
    setBulkBusy(true);
    setError(null);
    try {
      await restoreAllTrashApi();
      setPreviewItem(null);
      await loadTrash();
      onVaultMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restore all failed");
    } finally {
      setBulkBusy(false);
    }
  };

  const handlePermanentDelete = async (item: VaultTrashItem) => {
    setBusyId(item.id);
    setConfirmPermItem(null);
    setError(null);
    try {
      await permanentDeleteTrashItemApi(item.kind, item.id);
      if (previewItem?.id === item.id) setPreviewItem(null);
      await loadTrash();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleEmptyTrash = async () => {
    setBulkBusy(true);
    setConfirmEmpty(false);
    setError(null);
    try {
      await emptyVaultTrashApi();
      setPreviewItem(null);
      await loadTrash();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Empty trash failed");
    } finally {
      setBulkBusy(false);
    }
  };

  const filters: Array<{ id: VaultTrashItemKind | "all"; label: string; count: number }> = [
    { id: "all", label: isVi ? "Tất cả" : "All", count: counts.all },
    { id: "note", label: isVi ? "Ghi chú" : "Notes", count: counts.note },
    { id: "folder", label: isVi ? "Thư mục" : "Folders", count: counts.folder },
    { id: "canvas", label: "Canvas", count: counts.canvas },
    { id: "attachment", label: isVi ? "Tệp đính kèm" : "Attachments", count: counts.attachment },
  ];

  return (
    <div className="space-y-4">
      <VaultTrashHeaderBar
        isVi={isVi}
        retentionDays={retentionDays}
        totalCount={counts.all}
        bulkBusy={bulkBusy}
        onChangeRetentionDays={onChangeRetentionDays}
        onRestoreAll={() => void handleRestoreAll()}
        onRequestEmpty={() => setConfirmEmpty(true)}
      />

      {/* Filter pills & search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {filters.map((f) => {
            const active = kindFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setKindFilter(f.id)}
                className="rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {f.label} ({f.count})
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[180px]">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isVi ? "Tìm trong thùng rác..." : "Search trash..."}
            className="w-full rounded-lg border pl-8 pr-2.5 py-1 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>
      </div>

      {error && (
        <div
          className="rounded-lg border px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          {error}
        </div>
      )}

      {/* Trash list */}
      {loading ? (
        <div className="flex items-center justify-center py-10 text-xs" style={{ color: "var(--text-muted)" }}>
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          <span>{isVi ? "Đang tải thùng rác..." : "Loading trash..."}</span>
        </div>
      ) : items.length === 0 ? (
        <div
          className="rounded-xl border border-dashed py-12 text-center text-xs"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
        >
          <Trash2 className="mx-auto mb-2 h-6 w-6 opacity-40" />
          <p>{isVi ? "Thùng rác đang trống." : "Trash is empty."}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <VaultTrashItemRow
              key={`${item.kind}:${item.id}`}
              item={item}
              isVi={isVi}
              busy={busyId === item.id}
              selectedForPreview={previewItem?.id === item.id}
              onTogglePreview={() =>
                setPreviewItem((cur) => (cur?.id === item.id ? null : item))
              }
              onRestore={() => void handleRestore(item)}
              onPermanentDelete={() => setConfirmPermItem(item)}
            />
          ))}
        </div>
      )}

      {previewItem && (
        <VaultTrashPreviewBox
          item={previewItem}
          isVi={isVi}
          onClose={() => setPreviewItem(null)}
        />
      )}

      <ConfirmDialog
        open={confirmEmpty}
        title={isVi ? "Dọn sạch toàn bộ Thùng rác?" : "Empty entire Trash?"}
        description={
          isVi
            ? `Hành động này sẽ xóa vĩnh viễn ${counts.all} mục (gồm cả tệp đính kèm trên ổ đĩa) và không thể hoàn tác.`
            : `This will permanently delete all ${counts.all} items (including attachment files on disk) and cannot be undone.`
        }
        confirmLabel={isVi ? "Xóa vĩnh viễn tất cả" : "Delete all permanently"}
        cancelLabel={isVi ? "Hủy" : "Cancel"}
        danger
        loading={bulkBusy}
        onCancel={() => setConfirmEmpty(false)}
        onConfirm={() => void handleEmptyTrash()}
      />

      <ConfirmDialog
        open={confirmPermItem !== null}
        title={
          isVi
            ? `Xóa vĩnh viễn "${confirmPermItem?.title}"?`
            : `Permanently delete "${confirmPermItem?.title}"?`
        }
        description={
          isVi
            ? "Mục này sẽ bị xóa khỏi cơ sở dữ liệu và không thể khôi phục."
            : "This item will be permanently removed and cannot be recovered."
        }
        confirmLabel={isVi ? "Xóa vĩnh viễn" : "Delete permanently"}
        cancelLabel={isVi ? "Hủy" : "Cancel"}
        danger
        onCancel={() => setConfirmPermItem(null)}
        onConfirm={() => {
          if (confirmPermItem) void handlePermanentDelete(confirmPermItem);
        }}
      />
    </div>
  );
}
