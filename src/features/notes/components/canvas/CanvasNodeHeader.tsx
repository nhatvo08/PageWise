"use client";

import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  Globe,
  Highlighter,
  Image as ImageIcon,
  Lock,
  Pencil,
} from "lucide-react";
import type { JsonCanvasNode, NoteItem } from "@/contracts";

interface CanvasNodeHeaderProps {
  node: JsonCanvasNode;
  linkedNote?: NoteItem | null;
  isGroup: boolean;
  isImage: boolean;
  isHighlight: boolean;
  isLocked: boolean;
  isCollapsed: boolean;
  headerTitle: string;
  onUpdateNode: (patch: Partial<JsonCanvasNode>, recordHistory?: boolean) => void;
  onPushHistorySnapshot?: () => void;
  onStartEdit: () => void;
  onOpenNote?: (note: NoteItem) => void;
}

export function CanvasNodeHeader({
  node,
  linkedNote,
  isGroup,
  isImage,
  isHighlight,
  isLocked,
  isCollapsed,
  headerTitle,
  onUpdateNode,
  onPushHistorySnapshot,
  onStartEdit,
  onOpenNote,
}: CanvasNodeHeaderProps) {
  return (
    <div
      className="relative z-10 flex items-center justify-between gap-1.5 border-b px-2.5 py-1.5 text-[11px] font-semibold"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        {!isGroup && !isLocked && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onUpdateNode({ pwCollapsed: !isCollapsed });
            }}
            className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            {isCollapsed ? (
              <ChevronRight className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        )}
        {isImage ? (
          <ImageIcon className="h-3.5 w-3.5 shrink-0" />
        ) : isHighlight ? (
          <Highlighter className="h-3.5 w-3.5 shrink-0 text-amber-500" />
        ) : node.pwDocId && !node.pwNoteId ? (
          <BookOpen className="h-3.5 w-3.5 shrink-0" />
        ) : node.type === "file" ? (
          <FileText className="h-3.5 w-3.5 shrink-0" />
        ) : node.type === "link" ? (
          <Globe className="h-3.5 w-3.5 shrink-0" />
        ) : null}

        {isGroup ? (
          <input
            value={node.label || ""}
            readOnly={isLocked}
            disabled={isLocked}
            onPointerDown={(e) => e.stopPropagation()}
            onFocus={() => {
              if (!isLocked) onPushHistorySnapshot?.();
            }}
            onChange={(e) => onUpdateNode({ label: e.target.value }, false)}
            className="min-w-0 flex-1 bg-transparent font-bold outline-none disabled:cursor-default"
            placeholder="Group"
          />
        ) : (
          <span className="truncate">{headerTitle}</span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        {isLocked && <Lock className="h-3 w-3 text-amber-500" />}
        {linkedNote && !isLocked && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onStartEdit();
            }}
            title="Edit note inline"
            className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Pencil className="h-3 w-3" />
          </button>
        )}
        {linkedNote && onOpenNote && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onOpenNote(linkedNote);
            }}
            title="Open full note"
            className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ExternalLink className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}
