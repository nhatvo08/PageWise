"use client";

import { useEffect, useRef } from "react";
import {
  CopyPlus,
  FilePlus2,
  FolderPlus,
  Paperclip,
  Pencil,
  Pin,
  Trash2,
} from "lucide-react";
import type { NoteCanvasItem, NoteFolderItem, NoteItem } from "@/contracts";

export type VaultContextMenuState =
  | { x: number; y: number; kind: "note"; note: NoteItem }
  | { x: number; y: number; kind: "folder"; folder: NoteFolderItem }
  | { x: number; y: number; kind: "canvas"; canvas: NoteCanvasItem }
  | null;

interface VaultTreeContextMenuProps {
  menu: VaultContextMenuState;
  locale: "vi" | "en";
  onClose: () => void;
  onDuplicateNote: (note: NoteItem) => void;
  onTogglePinNote: (note: NoteItem) => void;
  onDeleteNote: (note: NoteItem, permanent?: boolean) => void;
  onCreateNoteInFolder: (folderId: string) => void;
  onCreateSubfolder: (parentId: string) => void;
  onUploadDocToFolder: (folderId: string) => void;
  onRenameFolder: (folder: NoteFolderItem) => void;
  onDeleteFolder: (folder: NoteFolderItem) => void;
  onRenameCanvas: (canvas: NoteCanvasItem) => void;
  onDeleteCanvas: (canvas: NoteCanvasItem, permanent?: boolean) => void;
}

export function VaultTreeContextMenu({
  menu,
  locale,
  onClose,
  onDuplicateNote,
  onTogglePinNote,
  onDeleteNote,
  onCreateNoteInFolder,
  onCreateSubfolder,
  onUploadDocToFolder,
  onRenameFolder,
  onDeleteFolder,
  onRenameCanvas,
  onDeleteCanvas,
}: VaultTreeContextMenuProps) {
  const isVi = locale === "vi";
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menu) return;
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const left = Math.min(menu.x, (typeof window !== "undefined" ? window.innerWidth : 1000) - 220);
  const top = Math.min(menu.y, (typeof window !== "undefined" ? window.innerHeight : 700) - 260);

  const btnCls =
    "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs cursor-pointer hover:bg-[var(--bg-hover)] transition-colors";

  return (
    <div
      ref={ref}
      className="fixed z-50 w-52 rounded-xl border p-1 shadow-xl"
      style={{
        left: Math.max(8, left),
        top: Math.max(8, top),
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      {menu.kind === "note" && (
        <>
          <button
            type="button"
            className={btnCls}
            onClick={() => {
              onTogglePinNote(menu.note);
              onClose();
            }}
          >
            <Pin className="h-3.5 w-3.5 opacity-75" />
            <span>
              {menu.note.isPinned
                ? isVi
                  ? "Bỏ ghim"
                  : "Unpin note"
                : isVi
                  ? "Ghim ghi chú"
                  : "Pin note"}
            </span>
          </button>
          <button
            type="button"
            className={btnCls}
            onClick={() => {
              onDuplicateNote(menu.note);
              onClose();
            }}
          >
            <CopyPlus className="h-3.5 w-3.5 opacity-75" />
            <span>{isVi ? "Nhân bản ghi chú" : "Duplicate note"}</span>
          </button>
          <div className="my-1 h-px" style={{ backgroundColor: "var(--border-subtle)" }} />
          <button
            type="button"
            className={btnCls}
            style={{ color: "var(--danger)" }}
            onClick={() => {
              onDeleteNote(menu.note, false);
              onClose();
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{isVi ? "Chuyển vào Thùng rác" : "Move to Trash"}</span>
          </button>
          <button
            type="button"
            className={btnCls}
            style={{ color: "var(--danger)" }}
            onClick={() => {
              onDeleteNote(menu.note, true);
              onClose();
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{isVi ? "Xóa vĩnh viễn..." : "Delete permanently..."}</span>
          </button>
        </>
      )}

      {menu.kind === "folder" && (
        <>
          <button
            type="button"
            className={btnCls}
            onClick={() => {
              onCreateNoteInFolder(menu.folder.id);
              onClose();
            }}
          >
            <FilePlus2 className="h-3.5 w-3.5 opacity-75" />
            <span>{isVi ? "Tạo ghi chú mới" : "New note here"}</span>
          </button>
          <button
            type="button"
            className={btnCls}
            onClick={() => {
              onUploadDocToFolder(menu.folder.id);
              onClose();
            }}
          >
            <Paperclip className="h-3.5 w-3.5 opacity-75" />
            <span>{isVi ? "Tải tài liệu tạo ghi chú" : "Upload document as note"}</span>
          </button>
          <button
            type="button"
            className={btnCls}
            onClick={() => {
              onCreateSubfolder(menu.folder.id);
              onClose();
            }}
          >
            <FolderPlus className="h-3.5 w-3.5 opacity-75" />
            <span>{isVi ? "Tạo thư mục con" : "New subfolder"}</span>
          </button>
          <button
            type="button"
            className={btnCls}
            onClick={() => {
              onRenameFolder(menu.folder);
              onClose();
            }}
          >
            <Pencil className="h-3.5 w-3.5 opacity-75" />
            <span>{isVi ? "Đổi tên thư mục" : "Rename folder"}</span>
          </button>
          <div className="my-1 h-px" style={{ backgroundColor: "var(--border-subtle)" }} />
          <button
            type="button"
            className={btnCls}
            style={{ color: "var(--danger)" }}
            onClick={() => {
              onDeleteFolder(menu.folder);
              onClose();
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{isVi ? "Xóa thư mục..." : "Delete folder..."}</span>
          </button>
        </>
      )}

      {menu.kind === "canvas" && (
        <>
          <button
            type="button"
            className={btnCls}
            onClick={() => {
              onRenameCanvas(menu.canvas);
              onClose();
            }}
          >
            <Pencil className="h-3.5 w-3.5 opacity-75" />
            <span>{isVi ? "Đổi tên Canvas" : "Rename canvas"}</span>
          </button>
          <div className="my-1 h-px" style={{ backgroundColor: "var(--border-subtle)" }} />
          <button
            type="button"
            className={btnCls}
            style={{ color: "var(--danger)" }}
            onClick={() => {
              onDeleteCanvas(menu.canvas, false);
              onClose();
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{isVi ? "Chuyển vào Thùng rác" : "Move to Trash"}</span>
          </button>
          <button
            type="button"
            className={btnCls}
            style={{ color: "var(--danger)" }}
            onClick={() => {
              onDeleteCanvas(menu.canvas, true);
              onClose();
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{isVi ? "Xóa vĩnh viễn..." : "Delete permanently..."}</span>
          </button>
        </>
      )}
    </div>
  );
}
