"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowUp,
  Check,
  Folder,
  FolderPlus,
  HardDrive,
  Home,
  Loader2,
  X,
} from "lucide-react";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import {
  browseLocalDirectoriesApi,
  createLocalSyncSubfolderApi,
  type LocalDirBrowseClientResult,
} from "../../../vault-extras-api";

interface LocalFolderBrowserModalProps {
  open: boolean;
  locale: "vi" | "en";
  initialPath?: string;
  onClose: () => void;
  onSelect: (selectedPath: string) => void;
}

function LocalFolderNavBar({
  isVi,
  data,
  onNavigate,
  onToggleCreating,
}: {
  isVi: boolean;
  data: LocalDirBrowseClientResult | null;
  onNavigate: (dirPath: string) => void;
  onToggleCreating: () => void;
}) {
  return (
    <>
      <div
        className="flex flex-wrap items-center gap-1.5 border-b px-3.5 py-2 text-xs"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {data?.homePath && (
          <button
            type="button"
            onClick={() => onNavigate(data.homePath)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-elevated)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Home className="h-3 w-3" />
            <span>Home</span>
          </button>
        )}
        {(data?.roots || []).map((root) => (
          <button
            key={root}
            type="button"
            onClick={() => onNavigate(root)}
            className="rounded-lg border px-2 py-1 font-mono text-[11px] cursor-pointer hover:bg-[var(--bg-elevated)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {root}
          </button>
        ))}
        {data?.parentPath && (
          <button
            type="button"
            onClick={() => onNavigate(data.parentPath!)}
            className="ml-auto inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-elevated)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <ArrowUp className="h-3 w-3" />
            <span>{isVi ? "Thư mục cha" : "Up"}</span>
          </button>
        )}
      </div>

      <div
        className="flex items-center gap-2 border-b px-3.5 py-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <span
          className="flex-1 truncate font-mono text-[11.5px]"
          style={{ color: "var(--text-secondary)" }}
          title={data?.currentPath || ""}
        >
          {data?.currentPath || "..."}
        </span>
        <button
          type="button"
          onClick={onToggleCreating}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <FolderPlus className="h-3.5 w-3.5" />
          <span>{isVi ? "Thư mục mới" : "New Folder"}</span>
        </button>
      </div>
    </>
  );
}

function LocalFolderList({
  isVi,
  loading,
  directories,
  onNavigate,
}: {
  isVi: boolean;
  loading: boolean;
  directories: LocalDirBrowseClientResult["directories"];
  onNavigate: (dirPath: string) => void;
}) {
  return (
    <div className="flex-1 overflow-y-auto p-2 space-y-0.5 min-h-[220px]">
      {loading ? (
        <div
          className="flex items-center justify-center py-12 text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          <span>{isVi ? "Đang đọc thư mục..." : "Loading directories..."}</span>
        </div>
      ) : directories.length === 0 ? (
        <div className="py-10 text-center text-xs" style={{ color: "var(--text-muted)" }}>
          {isVi ? "Không có thư mục con nào trong đây." : "No subdirectories here."}
        </div>
      ) : (
        directories.map((dir) => (
          <button
            key={dir.path}
            type="button"
            onClick={() => onNavigate(dir.path)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs cursor-pointer hover:bg-[var(--bg-hover)]"
          >
            <Folder
              className="h-4 w-4 shrink-0"
              style={{ color: dir.hasObsidian ? "var(--accent)" : "var(--text-secondary)" }}
            />
            <span className="flex-1 truncate font-medium">{dir.name}</span>
            {dir.hasObsidian && (
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
              >
                Obsidian
              </span>
            )}
            {dir.mdCount > 0 && (
              <span className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                {dir.mdCount >= 50 ? "50+" : dir.mdCount} .md
              </span>
            )}
          </button>
        ))
      )}
    </div>
  );
}

export function LocalFolderBrowserModal({
  open,
  locale,
  initialPath,
  onClose,
  onSelect,
}: LocalFolderBrowserModalProps) {
  const isVi = locale === "vi";
  const [data, setData] = useState<LocalDirBrowseClientResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [submittingNew, setSubmittingNew] = useState(false);

  const loadDir = useCallback(async (dirPath?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await browseLocalDirectoriesApi(dirPath);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to browse directory");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setCreating(false);
    setNewName("");
    void loadDir(initialPath?.trim() || undefined).catch(() => {});
  }, [open, initialPath, loadDir]);

  useEscapeKey(open, onClose);
  if (!open) return null;

  const handleCreateSubfolder = async () => {
    if (!data?.currentPath || !newName.trim() || submittingNew) return;
    setSubmittingNew(true);
    setError(null);
    try {
      const created = await createLocalSyncSubfolderApi(
        data.currentPath,
        newName.trim()
      );
      setNewName("");
      setCreating(false);
      await loadDir(created.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create folder");
    } finally {
      setSubmittingNew(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.55)" }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-xl max-h-[82vh] flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <HardDrive className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>
              {isVi ? "Chọn thư mục trên máy tính" : "Browse Local Folders"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <LocalFolderNavBar
          isVi={isVi}
          data={data}
          onNavigate={(p) => void loadDir(p)}
          onToggleCreating={() => setCreating((v) => !v)}
        />

        {creating && (
          <div
            className="flex items-center gap-2 border-b px-3.5 py-2"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleCreateSubfolder();
                if (e.key === "Escape") setCreating(false);
              }}
              placeholder={isVi ? "Tên thư mục mới..." : "New folder name..."}
              className="flex-1 rounded-lg border px-2.5 py-1 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--accent)",
              }}
            />
            <button
              type="button"
              disabled={!newName.trim() || submittingNew}
              onClick={() => void handleCreateSubfolder()}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {submittingNew ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Check className="h-3 w-3" />
              )}
              <span>{isVi ? "Tạo" : "Create"}</span>
            </button>
          </div>
        )}

        {error && (
          <div
            className="border-b px-3.5 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              borderColor: "var(--danger)",
              color: "var(--danger)",
            }}
          >
            {error}
          </div>
        )}

        <LocalFolderList
          isVi={isVi}
          loading={loading}
          directories={data?.directories || []}
          onNavigate={(p) => void loadDir(p)}
        />

        {/* Footer */}
        <div
          className="flex items-center justify-end gap-2 border-t px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {isVi ? "Hủy" : "Cancel"}
          </button>
          <button
            type="button"
            disabled={!data?.currentPath}
            onClick={() => {
              if (data?.currentPath) {
                onSelect(data.currentPath);
                onClose();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Check className="h-3.5 w-3.5" />
            <span>{isVi ? "Chọn thư mục này" : "Select This Folder"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
