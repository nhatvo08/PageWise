"use client";

import { useState } from "react";
import { AlertTriangle, Folder, Link2, Pin, Trash2, X } from "lucide-react";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import type { FolderDeleteImpact, NoteItem } from "@/contracts";

export type SmartDeleteTarget =
  | { kind: "folder"; impact: FolderDeleteImpact }
  | { kind: "note_warn"; note: NoteItem; permanent?: boolean }
  | { kind: "permanent_note"; note: NoteItem }
  | { kind: "permanent_canvas"; id: string; title: string }
  | null;

interface SmartDeleteDialogProps {
  target: SmartDeleteTarget;
  locale: "vi" | "en";
  loading?: boolean;
  onCancel: () => void;
  onConfirmFolder: (folderId: string, mode: "cascade" | "keep_children") => void;
  onConfirmNote: (note: NoteItem, permanent: boolean) => void;
  onConfirmCanvasPermanent: (canvasId: string) => void;
}

function DeleteHeader({ target, loading, onCancel, isVi }: {
  target: NonNullable<SmartDeleteTarget>;
  loading: boolean;
  onCancel: () => void;
  isVi: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="flex items-center gap-2">
        {target.kind === "folder" ? (
          <Folder className="h-4.5 w-4.5 shrink-0" style={{ color: "var(--danger)" }} />
        ) : (
          <AlertTriangle className="h-4.5 w-4.5 shrink-0" style={{ color: "var(--danger)" }} />
        )}
        <h3 className="text-sm font-bold">
          {target.kind === "folder"
            ? isVi
              ? `Xóa thư mục "${target.impact.folderName}"?`
              : `Delete folder "${target.impact.folderName}"?`
            : target.kind === "permanent_note"
              ? isVi
                ? `Xóa vĩnh viễn "${target.note.title || "Untitled"}"?`
                : `Permanently delete "${target.note.title || "Untitled"}"?`
              : target.kind === "permanent_canvas"
                ? isVi
                  ? `Xóa vĩnh viễn Canvas "${target.title}"?`
                  : `Permanently delete Canvas "${target.title}"?`
                : isVi
                  ? `Chuyển "${target.note.title || "Untitled"}" vào Thùng rác?`
                  : `Move "${target.note.title || "Untitled"}" to Trash?`}
        </h3>
      </div>
      <button
        type="button"
        disabled={loading}
        onClick={onCancel}
        className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-hover)]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function SmartDeleteDialog({
  target,
  locale,
  loading = false,
  onCancel,
  onConfirmFolder,
  onConfirmNote,
  onConfirmCanvasPermanent,
}: SmartDeleteDialogProps) {
  const isVi = locale === "vi";
  const [folderMode, setFolderMode] = useState<"cascade" | "keep_children">("cascade");

  useEscapeKey(target !== null, () => {
    if (!loading) onCancel();
  });

  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.48)" }}
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <DeleteHeader {...{ target, loading, onCancel, isVi }} />

        {target.kind === "folder" && (
          <div className="space-y-3 text-xs">
            <p style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? `Thư mục này hiện chứa ${target.impact.subfolderCount} thư mục con, ${target.impact.noteCount} ghi chú và ${target.impact.canvasCount} bảng Canvas.`
                : `This folder contains ${target.impact.subfolderCount} subfolder(s), ${target.impact.noteCount} note(s), and ${target.impact.canvasCount} canvas(es).`}
            </p>

            <div className="space-y-2">
              <label
                className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer"
                style={{
                  backgroundColor:
                    folderMode === "cascade" ? "var(--danger-soft)" : "var(--bg-primary)",
                  borderColor:
                    folderMode === "cascade" ? "var(--danger)" : "var(--border-subtle)",
                }}
              >
                <input
                  type="radio"
                  name="folderDeleteMode"
                  checked={folderMode === "cascade"}
                  onChange={() => setFolderMode("cascade")}
                  className="mt-0.5 accent-[var(--danger)]"
                />
                <div>
                  <div className="font-semibold">
                    {isVi
                      ? "Chuyển cả thư mục & toàn bộ nội dung vào Thùng rác"
                      : "Move folder & all contents to Trash"}
                  </div>
                  <div className="mt-0.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                    {isVi
                      ? "Khuyên dùng: Có thể khôi phục lại nguyên vẹn cả cây thư mục từ Thùng rác."
                      : "Recommended: Restores the entire folder tree intact from Trash."}
                  </div>
                </div>
              </label>

              <label
                className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer"
                style={{
                  backgroundColor:
                    folderMode === "keep_children" ? "var(--accent-soft)" : "var(--bg-primary)",
                  borderColor:
                    folderMode === "keep_children" ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <input
                  type="radio"
                  name="folderDeleteMode"
                  checked={folderMode === "keep_children"}
                  onChange={() => setFolderMode("keep_children")}
                  className="mt-0.5 accent-[var(--accent)]"
                />
                <div>
                  <div className="font-semibold">
                    {isVi
                      ? "Chỉ xóa vỏ thư mục, giữ lại nội dung ở thư mục cha"
                      : "Delete folder shell only, keep contents in parent"}
                  </div>
                  <div className="mt-0.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                    {isVi
                      ? "Các ghi chú và thư mục con sẽ được đẩy lên cấp cha."
                      : "Notes and subfolders will be moved up to the parent folder."}
                  </div>
                </div>
              </label>
            </div>
          </div>
        )}

        {target.kind === "note_warn" && (
          <div className="space-y-2.5 text-xs">
            <div
              className="rounded-xl border p-3 space-y-1.5"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {target.note.isPinned && (
                <div className="flex items-center gap-1.5 font-medium" style={{ color: "var(--accent)" }}>
                  <Pin className="h-3.5 w-3.5" />
                  <span>{isVi ? "Ghi chú này đang được Ghim quan trọng." : "This note is currently Pinned."}</span>
                </div>
              )}
              {(target.note.backlinkCount || 0) > 0 && (
                <div className="flex items-center gap-1.5 font-medium" style={{ color: "#d97706" }}>
                  <Link2 className="h-3.5 w-3.5" />
                  <span>
                    {isVi
                      ? `Đang có ${target.note.backlinkCount} ghi chú khác liên kết tới ghi chú này.`
                      : `${target.note.backlinkCount} other note(s) currently link to this note.`}
                  </span>
                </div>
              )}
            </div>
            <p style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? "Ghi chú sẽ được chuyển vào Thùng rác (Cài đặt Ghi chú). Khi khôi phục, mọi [[wiki-link]] sẽ tự động kết nối lại."
                : "The note will be moved to Trash (in Vault Settings). All [[wiki-links]] automatically reconnect if you restore it."}
            </p>
          </div>
        )}

        {(target.kind === "permanent_note" || target.kind === "permanent_canvas") && (
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {isVi
              ? "Xóa vĩnh viễn sẽ bỏ qua Thùng rác và không thể hoàn tác. Bạn có chắc muốn tiếp tục?"
              : "Permanent deletion bypasses Trash and cannot be undone. Are you sure?"}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {isVi ? "Hủy" : "Cancel"}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              if (target.kind === "folder") {
                onConfirmFolder(target.impact.folderId, folderMode);
              } else if (target.kind === "note_warn") {
                onConfirmNote(target.note, Boolean(target.permanent));
              } else if (target.kind === "permanent_note") {
                onConfirmNote(target.note, true);
              } else {
                onConfirmCanvasPermanent(target.id);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: "var(--danger)",
              color: "#ffffff",
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>
              {target.kind === "permanent_note" || target.kind === "permanent_canvas"
                ? isVi
                  ? "Xóa vĩnh viễn"
                  : "Delete permanently"
                : isVi
                  ? "Chuyển vào Thùng rác"
                  : "Move to Trash"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
