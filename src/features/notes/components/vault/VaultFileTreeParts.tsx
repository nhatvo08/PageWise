"use client";

import { Check, Trash2, X } from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";

export function VaultBulkSelectBar({
  count,
  isVi,
  onTrash,
  onClear,
}: {
  count: number;
  isVi: boolean;
  onTrash: () => void;
  onClear: () => void;
}) {
  if (count <= 0) return null;
  return (
    <div
      className="flex items-center justify-between gap-1.5 border-b px-2.5 py-1.5 text-[11px] shrink-0"
      style={{
        backgroundColor: "var(--accent-soft)",
        borderColor: "var(--accent)",
        color: "var(--accent)",
      }}
    >
      <span className="font-semibold">
        {count} {isVi ? "đã chọn" : "selected"}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onTrash}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold cursor-pointer"
          style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
        >
          <Trash2 className="h-3 w-3" />
          <span>{isVi ? "Thùng rác" : "Trash"}</span>
        </button>
        <button
          type="button"
          onClick={onClear}
          className="rounded p-0.5 cursor-pointer hover:opacity-75"
          title={isVi ? "Bỏ chọn" : "Clear selection"}
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

export type PendingTreeDelete =
  | { kind: "folder"; id: string; name: string }
  | { kind: "canvas"; id: string; title: string }
  | null;

export function formatTreeErrorMessage(
  err: unknown,
  locale: "vi" | "en",
  fallbackVi: string,
  fallbackEn: string
): string {
  if (err instanceof Error && err.message) return err.message;
  return locale === "vi" ? fallbackVi : fallbackEn;
}

export function dispatchVaultTreeDrop(
  dataTransfer: DataTransfer,
  targetFolderId: string | null,
  handlers: {
    onMoveFolder: (id: string, parentId: string | null) => Promise<void>;
    onMoveNoteToFolder: (noteId: string, folderId: string | null) => Promise<void>;
    onMoveCanvasToFolder: (canvasId: string, folderId: string | null) => Promise<void>;
    onError: (err: unknown, fallbackVi: string, fallbackEn: string) => void;
  }
) {
  const draggedFolderId = dataTransfer.getData("application/x-pw-folder");
  if (draggedFolderId) {
    if (draggedFolderId !== targetFolderId) {
      void handlers.onMoveFolder(draggedFolderId, targetFolderId).catch((err) =>
        handlers.onError(err, "Không thể di chuyển thư mục", "Failed to move folder")
      );
    }
    return;
  }
  const noteId = dataTransfer.getData("application/x-pw-note");
  if (noteId) {
    void handlers.onMoveNoteToFolder(noteId, targetFolderId).catch((err) =>
      handlers.onError(err, "Không thể di chuyển ghi chú", "Failed to move note")
    );
    return;
  }
  const canvasId = dataTransfer.getData("application/x-pw-canvas");
  if (canvasId) {
    void handlers.onMoveCanvasToFolder(canvasId, targetFolderId).catch((err) =>
      handlers.onError(err, "Không thể di chuyển Canvas", "Failed to move canvas")
    );
  }
}

export function filterAndSortVaultNotes(
  notes: NoteItem[],
  scopeFilter: string
): NoteItem[] {
  return notes
    .filter((n) => {
      if (scopeFilter === "standalone") return n.documentId === null;
      if (scopeFilter === "pinned") return n.isPinned;
      if (scopeFilter !== "all") return n.documentId === scopeFilter;
      return true;
    })
    .sort(
      (a, b) =>
        Number(b.isPinned) - Number(a.isPinned) || b.updatedAt - a.updatedAt
    );
}

interface VaultScopeFilterBarProps {
  scopeFilter: string;
  onChangeScope: (next: string) => void;
  notes: NoteItem[];
  documents: VaultDocSummary[];
  locale: "vi" | "en";
  t: ReturnType<typeof useApp>["t"];
}

export function VaultScopeFilterBar({
  scopeFilter,
  onChangeScope,
  notes,
  documents,
  locale,
  t,
}: VaultScopeFilterBarProps) {
  return (
    <div
      className="border-b px-2 py-1.5 shrink-0"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <select
        aria-label={locale === "vi" ? "Lọc phạm vi ghi chú" : "Filter notes scope"}
        value={scopeFilter}
        onChange={(e) => onChangeScope(e.target.value)}
        className="w-full min-w-0 truncate rounded-lg border px-2 py-1 text-[11px] outline-none cursor-pointer"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        <option value="all">
          {t("filterAll")} ({notes.length})
        </option>
        <option value="standalone">
          {t("vaultStandaloneLabel")} (
          {notes.filter((n) => n.documentId === null).length})
        </option>
        <option value="pinned">
          {t("filterPinnedOnly")} ({notes.filter((n) => n.isPinned).length})
        </option>
        {documents.length > 0 && (
          <optgroup label={locale === "vi" ? "Theo tài liệu" : "By document"}>
            {documents.map((d) => (
              <option key={d.id} value={d.id}>
                📖 {d.title}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </div>
  );
}

export function VaultTreeErrorBanner({
  treeError,
  onDismiss,
}: {
  treeError: string;
  onDismiss: () => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-1.5 border-b px-2.5 py-1.5 text-[11px] shrink-0"
      style={{
        backgroundColor: "var(--danger-soft)",
        borderColor: "var(--danger)",
        color: "var(--danger)",
      }}
    >
      <span className="truncate">{treeError}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 cursor-pointer hover:opacity-75"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}

export function VaultRootFolderInput({
  value,
  placeholder,
  onChange,
  onSubmit,
  onCancel,
}: {
  value: string;
  placeholder: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex items-center gap-1 border-b px-2.5 py-1.5">
      <input
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSubmit();
          if (e.key === "Escape") onCancel();
        }}
        placeholder={placeholder}
        className="flex-1 rounded border px-1.5 py-0.5 text-xs outline-none"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--accent)",
        }}
      />
      <button
        type="button"
        onClick={onSubmit}
        className="cursor-pointer"
        style={{ color: "var(--accent)" }}
      >
        <Check className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

interface VaultDeleteConfirmDialogProps {
  pendingDelete: PendingTreeDelete;
  deletingTarget: boolean;
  locale: "vi" | "en";
  t: ReturnType<typeof useApp>["t"];
  onCancel: () => void;
  onConfirm: () => void;
}

export function VaultDeleteConfirmDialog({
  pendingDelete,
  deletingTarget,
  locale,
  t,
  onCancel,
  onConfirm,
}: VaultDeleteConfirmDialogProps) {
  const title =
    pendingDelete?.kind === "folder"
      ? locale === "vi"
        ? `Xóa thư mục "${pendingDelete.name}"?`
        : `Delete folder "${pendingDelete.name}"?`
      : pendingDelete?.kind === "canvas"
        ? locale === "vi"
          ? `Xóa bảng Canvas "${pendingDelete.title}"?`
          : `Delete canvas "${pendingDelete.title}"?`
        : "";

  const description =
    pendingDelete?.kind === "folder"
      ? locale === "vi"
        ? "Các ghi chú bên trong sẽ được giữ lại ở thư mục cha."
        : "Notes inside will be preserved in the parent folder."
      : undefined;

  return (
    <ConfirmDialog
      open={pendingDelete !== null}
      title={title}
      description={description}
      confirmLabel={t("delete")}
      cancelLabel={t("cancel")}
      danger
      loading={deletingTarget}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
