"use client";

import React, { useState } from "react";
import {
  Camera,
  Database,
  FileCode2,
  FileJson,
  FilePlus,
  FileText,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Pencil,
  Trash2,
} from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import type { SandboxFileEntry } from "../schemas";

interface SandboxFileExplorerProps {
  files: SandboxFileEntry[];
  activePath: string | null;
  dirtyPaths: Set<string>;
  locale: "vi" | "en";
  onSelectFile: (relPath: string) => void;
  onCreateFile: (relPath: string) => void;
  onRenameFile: (oldPath: string, newPath: string) => void;
  onDeleteFile: (relPath: string) => void;
  onCreateSnapshot: () => void;
}

function FileIcon({ path }: { path: string }) {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (["html", "htm", "tsx", "jsx"].includes(ext)) return <Globe className="h-3.5 w-3.5 shrink-0 text-sky-500" />;
  if (["sql", "sqlite", "db", "csv", "xlsx"].includes(ext)) return <Database className="h-3.5 w-3.5 shrink-0 text-amber-500" />;
  if (["json", "yaml", "yml"].includes(ext)) return <FileJson className="h-3.5 w-3.5 shrink-0 text-emerald-500" />;
  if (["png", "jpg", "jpeg", "svg", "webp"].includes(ext)) return <ImageIcon className="h-3.5 w-3.5 shrink-0 text-purple-500" />;
  if (["py", "js", "ts", "css", "sh"].includes(ext)) return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />;
  return <FileText className="h-3.5 w-3.5 shrink-0 opacity-65" />;
}

export const SandboxFileExplorer = React.memo(function SandboxFileExplorer({
  files,
  activePath,
  dirtyPaths,
  locale,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onDeleteFile,
  onCreateSnapshot,
}: SandboxFileExplorerProps) {
  const t = translations[locale];
  const [creating, setCreating] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const submitCreate = () => {
    const trimmed = newFileName.trim();
    if (!trimmed) {
      setCreating(false);
      return;
    }
    onCreateFile(trimmed);
    setNewFileName("");
    setCreating(false);
  };

  const submitRename = () => {
    const trimmed = renameValue.trim();
    if (renamingPath && trimmed && trimmed !== renamingPath) {
      onRenameFile(renamingPath, trimmed);
    }
    setRenamingPath(null);
    setRenameValue("");
  };

  return (
    <aside
      className="flex h-full w-48 shrink-0 flex-col border-r text-xs select-none"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div
        className="flex items-center justify-between gap-1 border-b px-2.5 py-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <span
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider truncate"
          style={{ color: "var(--text-muted)" }}
        >
          <FolderOpen className="h-3.5 w-3.5 shrink-0" />
          {t.sandboxFilesTitle}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="rounded-md p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
            style={{ color: "var(--text-secondary)" }}
            title={t.sandboxNewFile}
            aria-label={t.sandboxNewFile}
          >
            <FilePlus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onCreateSnapshot}
            className="rounded-md p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
            style={{ color: "var(--text-secondary)" }}
            title={t.sandboxSaveSnapshot}
            aria-label={t.sandboxSaveSnapshot}
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {creating && (
        <div className="border-b p-1.5" style={{ borderColor: "var(--border-subtle)" }}>
          <input
            autoFocus
            type="text"
            value={newFileName}
            placeholder="script.py / app.tsx"
            onChange={(e) => setNewFileName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitCreate();
              if (e.key === "Escape") setCreating(false);
            }}
            onBlur={submitCreate}
            className="w-full rounded-md border px-2 py-1 text-[11.5px] outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--accent)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      )}

      <div className="flex-1 overflow-y-auto pw-chat-scroll-subtle p-1.5 space-y-0.5">
        {files.length === 0 ? (
          <div className="px-2 py-4 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
            {t.sandboxEmptyFiles}
          </div>
        ) : (
          files.map((file) => {
            const isActive = file.relativePath === activePath;
            const isDirty = dirtyPaths.has(file.relativePath);
            if (renamingPath === file.relativePath) {
              return (
                <input
                  key={file.id}
                  autoFocus
                  type="text"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submitRename();
                    if (e.key === "Escape") setRenamingPath(null);
                  }}
                  onBlur={submitRename}
                  className="w-full rounded-md border px-2 py-1 text-[11.5px] outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--accent)",
                    color: "var(--text-primary)",
                  }}
                />
              );
            }

            return (
              <div
                key={file.id}
                className="group flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 transition-colors cursor-pointer"
                style={{
                  backgroundColor: isActive ? "var(--accent-soft)" : "transparent",
                  color: isActive ? "var(--accent)" : "var(--text-primary)",
                }}
                onClick={() => onSelectFile(file.relativePath)}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <FileIcon path={file.relativePath} />
                  <span className="truncate font-mono text-[11.5px]" title={file.relativePath}>
                    {file.relativePath}
                  </span>
                  {isDirty && (
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: "var(--accent)" }}
                      title="Unsaved changes"
                    />
                  )}
                </div>

                {file.scope === "session" && (
                  <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenamingPath(file.relativePath);
                        setRenameValue(file.relativePath);
                      }}
                      className="rounded p-0.5 hover:bg-[var(--bg-elevated)] cursor-pointer"
                      title={t.sandboxRename}
                    >
                      <Pencil className="h-3 w-3 opacity-75" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteFile(file.relativePath);
                      }}
                      className="rounded p-0.5 hover:bg-[var(--bg-elevated)] cursor-pointer"
                      style={{ color: "var(--danger)" }}
                      title={t.sandboxDelete}
                    >
                      <Trash2 className="h-3 w-3 opacity-80" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
});
