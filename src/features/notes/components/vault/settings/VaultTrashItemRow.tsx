"use client";

import {
  Eye,
  FileText,
  Folder,
  LayoutDashboard,
  Loader2,
  Paperclip,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { VaultTrashItem, VaultTrashItemKind } from "@/contracts";

function formatDeletedTime(ms: number, isVi: boolean): string {
  try {
    return new Intl.DateTimeFormat(isVi ? "vi-VN" : "en-US", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

function formatBytes(bytes?: number): string {
  if (!bytes) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${bytes} B`;
}

function kindIcon(kind: VaultTrashItemKind) {
  if (kind === "folder") return Folder;
  if (kind === "canvas") return LayoutDashboard;
  if (kind === "attachment") return Paperclip;
  return FileText;
}

export function VaultTrashItemRow({
  item,
  isVi,
  busy,
  selectedForPreview,
  onTogglePreview,
  onRestore,
  onPermanentDelete,
}: {
  item: VaultTrashItem;
  isVi: boolean;
  busy: boolean;
  selectedForPreview: boolean;
  onTogglePreview: () => void;
  onRestore: () => void;
  onPermanentDelete: () => void;
}) {
  const Icon = kindIcon(item.kind);
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: selectedForPreview ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <div
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: "var(--bg-secondary)", color: "var(--accent)" }}
        >
          <Icon className="h-3.5 w-3.5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-semibold">{item.title}</span>
            {item.kind === "folder" && Boolean(item.itemCount) && (
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
              >
                +{item.itemCount} {isVi ? "mục con" : "items"}
              </span>
            )}
          </div>
          <div
            className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px]"
            style={{ color: "var(--text-muted)" }}
          >
            <span className="truncate max-w-[200px]" title={item.originalPath}>
              {isVi ? "Vị trí gốc:" : "From:"} {item.originalPath}
            </span>
            <span>· {formatDeletedTime(item.deletedAt, isVi)}</span>
            {item.sizeBytes ? <span>· {formatBytes(item.sizeBytes)}</span> : null}
            {item.daysRemaining !== null && (
              <span>
                · {isVi ? `Còn ${item.daysRemaining} ngày` : `${item.daysRemaining}d left`}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {item.previewText && (
          <button
            type="button"
            onClick={onTogglePreview}
            className="rounded-lg border p-1.5 cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ borderColor: "var(--border-subtle)" }}
            title={isVi ? "Xem trước nội dung" : "Preview content"}
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onRestore}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" />}
          <span>{isVi ? "Khôi phục" : "Restore"}</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onPermanentDelete}
          className="rounded-lg border p-1.5 cursor-pointer hover:bg-[var(--danger-soft)] disabled:opacity-50"
          style={{ borderColor: "var(--border-subtle)", color: "var(--danger)" }}
          title={isVi ? "Xóa vĩnh viễn" : "Delete permanently"}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
