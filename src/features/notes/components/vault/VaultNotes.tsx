"use client";

import { FileText, Pin, BookOpen, Trash2, CalendarDays } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem } from "@/contracts";

interface VaultNotesProps {
  childNotes: NoteItem[];
  activeTabKey: string | null;
  selectedKeys?: Set<string>;
  setDragOverFolder: React.Dispatch<React.SetStateAction<string | null>>;
  parentId: string | null;
  handleDropOnFolder: (e: React.DragEvent, targetFolderId: string | null) => void;
  onOpenNote: (note: NoteItem) => void;
  onToggleSelect?: (key: string) => void;
  onContextMenuNote?: (e: React.MouseEvent, note: NoteItem) => void;
  depth: number;
  onDeleteNote: (note: NoteItem, shiftKey?: boolean) => void;
  t: ReturnType<typeof useApp>["t"];
}

export function VaultNotes({
  childNotes, activeTabKey, selectedKeys, setDragOverFolder, parentId, handleDropOnFolder,
  onOpenNote, onToggleSelect, onContextMenuNote, depth, onDeleteNote, t,
}: VaultNotesProps) {
  return (
    <>
      {childNotes.map((note) => {
        const active = activeTabKey === `note:${note.id}`;
        const isSelected = Boolean(selectedKeys?.has(`note:${note.id}`));
        return (
          <div
            key={note.id}
            draggable
            onDragStart={(e) =>
              e.dataTransfer.setData("application/x-pw-note", note.id)
            }
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOverFolder(parentId ?? "__root__");
            }}
            onDrop={(e) => handleDropOnFolder(e, parentId)}
            onContextMenu={(e) => {
              if (!onContextMenuNote) return;
              e.preventDefault();
              e.stopPropagation();
              onContextMenuNote(e, note);
            }}
            onClick={(e) => {
              if ((e.ctrlKey || e.metaKey) && onToggleSelect) {
                e.preventDefault();
                e.stopPropagation();
                onToggleSelect(`note:${note.id}`);
                return;
              }
              onOpenNote(note);
            }}
            className="group flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              paddingLeft: `${depth * 14 + 14}px`,
              backgroundColor: isSelected
                ? "color-mix(in srgb, var(--accent) 22%, transparent)"
                : active
                  ? "var(--accent-soft)"
                  : undefined,
              color: active ? "var(--accent)" : "var(--text-primary)",
            }}
          >
            {note.dailyDate ? (
              <CalendarDays className="h-3.5 w-3.5 shrink-0 opacity-75" />
            ) : (
              <FileText className="h-3.5 w-3.5 shrink-0 opacity-65" />
            )}
            <span className="flex-1 truncate">
              {note.title.trim() || "Untitled"}
            </span>
            {note.isPinned && (
              <Pin
                className="h-2.5 w-2.5 shrink-0"
                style={{ color: "var(--accent)" }}
              />
            )}
            {note.documentId && (
              <span title={note.documentTitle || "Linked document"}>
                <BookOpen
                  className="h-2.5 w-2.5 shrink-0 opacity-60"
                  style={{ color: "var(--text-muted)" }}
                />
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteNote(note, e.shiftKey);
              }}
              className="hidden rounded p-0.5 group-hover:block cursor-pointer hover:bg-[var(--bg-elevated)]"
              style={{ color: "var(--danger)" }}
              title={t("delete")}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        );
      })}
    </>
  );
}
