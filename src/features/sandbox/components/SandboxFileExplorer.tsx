"use client";

import React, { useMemo, useState } from "react";
import {
  Camera,
  ChevronDown,
  ChevronRight,
  Database,
  FileCode2,
  FileJson,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Pencil,
  Search,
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

interface TreeFolderNode {
  kind: "folder";
  name: string;
  fullPath: string;
  children: TreeNode[];
}

interface TreeFileNode {
  kind: "file";
  name: string;
  file: SandboxFileEntry;
}

type TreeNode = TreeFolderNode | TreeFileNode;

function buildFileTree(files: SandboxFileEntry[]): TreeNode[] {
  const root: TreeFolderNode = { kind: "folder", name: "", fullPath: "", children: [] };
  const folderMap = new Map<string, TreeFolderNode>([["", root]]);

  for (const file of files) {
    const parts = file.relativePath.split("/").filter(Boolean);
    let currentPath = "";
    let parent = root;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const seg = parts[i];
      currentPath = currentPath ? `${currentPath}/${seg}` : seg;
      let folder = folderMap.get(currentPath);
      if (!folder) {
        folder = { kind: "folder", name: seg, fullPath: currentPath, children: [] };
        folderMap.set(currentPath, folder);
        parent.children.push(folder);
      }
      parent = folder;
    }
    parent.children.push({
      kind: "file",
      name: parts[parts.length - 1] || file.relativePath,
      file,
    });
  }

  const sortNodes = (nodes: TreeNode[]): TreeNode[] =>
    nodes
      .map((n) => (n.kind === "folder" ? { ...n, children: sortNodes(n.children) } : n))
      .sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

  return sortNodes(root.children);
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
  const [filterText, setFilterText] = useState("");
  const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(() => new Set());

  const filteredFiles = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.relativePath.toLowerCase().includes(q));
  }, [files, filterText]);

  const treeNodes = useMemo(() => buildFileTree(filteredFiles), [filteredFiles]);

  const toggleDir = (dirPath: string) => {
    setCollapsedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) next.delete(dirPath);
      else next.add(dirPath);
      return next;
    });
  };

  const startCreateIn = (prefix = "") => {
    setNewFileName(prefix ? `${prefix}/` : "");
    setCreating(true);
  };

  const submitCreate = () => {
    const trimmed = newFileName.trim();
    if (trimmed && !trimmed.endsWith("/")) onCreateFile(trimmed);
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

  const renderNode = (node: TreeNode, depth: number): React.ReactNode => {
    const padLeft = 8 + depth * 12;
    if (node.kind === "folder") {
      const isCollapsed = collapsedDirs.has(node.fullPath) && !filterText.trim();
      return (
        <div key={`dir:${node.fullPath}`}>
          <div
            className="group flex items-center justify-between gap-1 rounded-lg py-1 pr-1.5 cursor-pointer hover:bg-[var(--bg-elevated)]"
            style={{ paddingLeft: `${padLeft}px`, color: "var(--text-secondary)" }}
            onClick={() => toggleDir(node.fullPath)}
          >
            <div className="flex items-center gap-1 min-w-0">
              {isCollapsed ? <ChevronRight className="h-3 w-3 shrink-0" /> : <ChevronDown className="h-3 w-3 shrink-0" />}
              {isCollapsed ? <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500/80" /> : <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500/80" />}
              <span className="truncate font-mono text-[11.5px] font-medium">{node.name}</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                startCreateIn(node.fullPath);
              }}
              className="hidden group-hover:inline-flex rounded p-0.5 hover:bg-[var(--bg-primary)] cursor-pointer"
              title={`${t.sandboxNewFile} in ${node.fullPath}`}
            >
              <FilePlus className="h-3 w-3" />
            </button>
          </div>
          {!isCollapsed && node.children.map((child) => renderNode(child, depth + 1))}
        </div>
      );
    }

    const { file } = node;
    const isActive = file.relativePath === activePath;
    const isDirty = dirtyPaths.has(file.relativePath);
    if (renamingPath === file.relativePath) {
      return (
        <div key={file.id} style={{ paddingLeft: `${padLeft}px` }} className="pr-1 py-0.5">
          <input
            autoFocus
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitRename();
              if (e.key === "Escape") setRenamingPath(null);
            }}
            onBlur={submitRename}
            className="w-full rounded-md border px-2 py-1 text-[11.5px] font-mono outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--accent)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      );
    }

    return (
      <div
        key={file.id}
        className="group flex items-center justify-between gap-1 rounded-lg py-1 pr-1.5 transition-colors cursor-pointer"
        style={{
          paddingLeft: `${padLeft + 12}px`,
          backgroundColor: isActive ? "var(--accent-soft)" : "transparent",
          color: isActive ? "var(--accent)" : "var(--text-primary)",
        }}
        onClick={() => onSelectFile(file.relativePath)}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <FileIcon path={file.relativePath} />
          <span className="truncate font-mono text-[11.5px]" title={file.relativePath}>
            {node.name}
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
  };

  return (
    <aside
      className="@container flex h-full w-full flex-col border-r text-xs select-none"
      style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
    >
      <div
        className="flex items-center justify-between gap-1 border-b px-2.5 py-2 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <span
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider truncate"
          style={{ color: "var(--text-muted)" }}
        >
          <FolderOpen className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden @[205px]:inline">{t.sandboxFilesTitle}</span>
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => startCreateIn("")}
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

      {files.length > 4 && (
        <div className="border-b px-2 py-1 shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
          <div
            className="flex items-center gap-1 rounded-md border px-1.5 py-0.5"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <Search className="h-3 w-3 opacity-50 shrink-0" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={locale === "vi" ? "Lọc tệp..." : "Filter files..."}
              className="w-full bg-transparent text-[11px] outline-none"
              style={{ color: "var(--text-primary)" }}
            />
          </div>
        </div>
      )}

      {creating && (
        <div className="border-b p-1.5 shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
          <input
            autoFocus
            type="text"
            value={newFileName}
            placeholder="src/script.py"
            onChange={(e) => setNewFileName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitCreate();
              if (e.key === "Escape") setCreating(false);
            }}
            onBlur={submitCreate}
            className="w-full rounded-md border px-2 py-1 text-[11.5px] font-mono outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--accent)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      )}

      <div className="flex-1 overflow-y-auto pw-chat-scroll-subtle p-1 space-y-0.5">
        {treeNodes.length === 0 ? (
          <div className="px-2 py-4 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
            {t.sandboxEmptyFiles}
          </div>
        ) : (
          treeNodes.map((node) => renderNode(node, 0))
        )}
      </div>
    </aside>
  );
});
