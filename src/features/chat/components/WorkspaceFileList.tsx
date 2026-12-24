"use client";

import {
  FileCode2, FileSpreadsheet, FileText, Image as ImageIcon, Music, Pin, Presentation, Trash2,
} from "lucide-react";
import type { ChatWorkspaceFileItem } from "../types";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function FileKindIcon({ kind }: { kind: ChatWorkspaceFileItem["kind"] }) {
  const cls = "h-3.5 w-3.5 shrink-0";
  switch (kind) {
    case "code":
    case "data":
      return <FileCode2 className={cls} />;
    case "spreadsheet":
      return <FileSpreadsheet className={cls} />;
    case "presentation":
      return <Presentation className={cls} />;
    case "image":
      return <ImageIcon className={cls} />;
    case "audio":
      return <Music className={cls} />;
    default:
      return <FileText className={cls} />;
  }
}

export function WorkspaceFileList({
  files,
  projectId,
  locale,
  onOpenFile,
  onRemoveFile,
  onPinToProject,
}: {
  files: ChatWorkspaceFileItem[];
  projectId?: string | null;
  locale: "vi" | "en";
  onOpenFile?: (file: ChatWorkspaceFileItem) => void;
  onRemoveFile: (id: string) => void;
  onPinToProject?: (fileId: string, projectId: string) => void;
}) {
  const isVi = locale === "vi";
  return (
    <div
      className="mt-1.5 max-h-48 overflow-y-auto pw-chat-scroll-subtle rounded-xl border p-1.5 space-y-1 text-[11px]"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {files.map((f) => {
        const metaBadges: string[] = [formatSize(f.size)];
        if (f.metadata.lineCount) metaBadges.push(`${f.metadata.lineCount}L`);
        if (f.metadata.pageCount) metaBadges.push(`${f.metadata.pageCount}p`);
        if (f.metadata.slideCount) metaBadges.push(`${f.metadata.slideCount} slides`);
        if (f.metadata.sheetNames?.length) {
          metaBadges.push(`${f.metadata.sheetNames.length} sheet(s)`);
        }
        return (
          <div
            key={f.id}
            className="group flex items-center justify-between gap-2 rounded-lg px-2 py-1 hover:bg-[var(--bg-secondary)]"
          >
            <button
              type="button"
              disabled={!onOpenFile}
              onClick={() => onOpenFile?.(f)}
              className={`flex items-center gap-1.5 min-w-0 flex-1 text-left ${
                onOpenFile ? "cursor-pointer" : "cursor-default"
              }`}
              title={
                onOpenFile
                  ? isVi
                    ? `${f.relativePath} — Bấm để mở trong Artifact Studio`
                    : `${f.relativePath} — Click to open in Artifact Studio`
                  : f.relativePath
              }
            >
              <span style={{ color: "var(--accent)" }}>
                <FileKindIcon kind={f.kind} />
              </span>
              <span
                className="truncate font-mono text-[11px] group-hover:underline"
                style={{ color: "var(--text-primary)" }}
              >
                {f.relativePath}
              </span>
              {f.scope === "project" && (
                <span
                  className="rounded px-1 py-0.5 text-[9.5px] font-semibold shrink-0"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  Project
                </span>
              )}
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className="text-[10px] font-mono hidden sm:inline"
                style={{ color: "var(--text-muted)" }}
              >
                {metaBadges.join(" · ")}
              </span>
              {projectId && f.scope === "session" && onPinToProject && (
                <button
                  type="button"
                  onClick={() => onPinToProject(f.id, projectId)}
                  className="p-0.5 rounded cursor-pointer opacity-70 hover:opacity-100"
                  style={{ color: "var(--accent)" }}
                  title={
                    isVi
                      ? "Ghim vào Project Knowledge (dùng chung cho mọi chat trong Project)"
                      : "Pin to Project Knowledge"
                  }
                >
                  <Pin className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onRemoveFile(f.id)}
                className="p-0.5 rounded cursor-pointer opacity-60 hover:opacity-100"
                style={{ color: "var(--danger)" }}
                title={isVi ? "Xóa khỏi Workspace" : "Remove from Workspace"}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
