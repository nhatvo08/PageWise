"use client";

import React, { useRef, useState } from "react";
import { ChevronDown, ChevronRight, FolderOpen, FolderPlus, Loader2, Upload, X } from "lucide-react";
import type { ChatWorkspaceFileItem } from "../types";
import { fileListToWorkspaceEntries, type UploadableWorkspaceEntry } from "../hooks/useWorkspaceFiles";
import { WorkspaceFileList } from "./WorkspaceFileList";

interface WorkspaceFilesBarProps {
  files: ChatWorkspaceFileItem[];
  uploading: boolean;
  notice?: string | null;
  projectId?: string | null;
  locale: "vi" | "en";
  compact?: boolean;
  onUploadEntries: (entries: UploadableWorkspaceEntry[]) => void;
  onOpenFile?: (file: ChatWorkspaceFileItem) => void;
  onRemoveFile: (id: string) => void;
  onPinToProject?: (fileId: string, projectId: string) => void;
  onClearNotice?: () => void;
}

export const WorkspaceFilesBar = React.memo(function WorkspaceFilesBar({
  files,
  uploading,
  notice,
  projectId,
  locale,
  compact = false,
  onUploadEntries,
  onOpenFile,
  onRemoveFile,
  onPinToProject,
  onClearNotice,
}: WorkspaceFilesBarProps) {
  const isVi = locale === "vi";
  const [expanded, setExpanded] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className={compact ? "mb-1.5" : "mb-2"}>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            onUploadEntries(fileListToWorkspaceEntries(e.target.files));
            setExpanded(true);
          }
          e.target.value = "";
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            onUploadEntries(fileListToWorkspaceEntries(e.target.files));
            setExpanded(true);
          }
          e.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium cursor-pointer transition-colors hover:opacity-90"
          style={{
            backgroundColor:
              files.length > 0 ? "var(--accent-soft)" : "var(--bg-secondary)",
            borderColor:
              files.length > 0 ? "var(--accent)" : "var(--border-subtle)",
            color:
              files.length > 0 ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          {uploading ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <FolderOpen className="h-3 w-3" />
          )}
          <span>
            {files.length > 0
              ? isVi
                ? `Workspace · ${files.length} tệp`
                : `Workspace · ${files.length} file${files.length > 1 ? "s" : ""}`
              : isVi
                ? "Workspace Tệp/Thư mục"
                : "Workspace Files"}
          </span>
          {files.length > 0 &&
            (expanded ? (
              <ChevronDown className="h-3 w-3 opacity-75" />
            ) : (
              <ChevronRight className="h-3 w-3 opacity-75" />
            ))}
        </button>

        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 rounded-full border px-2 py-1 cursor-pointer hover:opacity-90 disabled:opacity-50"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={
            isVi
              ? "Tải lên đa định dạng (Code, Office, PDF, XLSX, PPTX, EPUB, ZIP...)"
              : "Upload files (Code, Office, PDF, XLSX, PPTX, EPUB, ZIP...)"
          }
        >
          <Upload className="h-3 w-3" />
          <span>{isVi ? "+ Tệp / ZIP" : "+ File / ZIP"}</span>
        </button>

        <button
          type="button"
          disabled={uploading}
          onClick={() => folderInputRef.current?.click()}
          className="inline-flex items-center gap-1 rounded-full border px-2 py-1 cursor-pointer hover:opacity-90 disabled:opacity-50"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={
            isVi
              ? "Tải lên cả thư mục từ máy tính (tự bỏ qua node_modules/.git)"
              : "Upload an entire folder from your computer"
          }
        >
          <FolderPlus className="h-3 w-3" />
          <span>{isVi ? "+ Thư mục" : "+ Folder"}</span>
        </button>

        {notice && (
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px]"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-muted)",
            }}
          >
            <span>{notice}</span>
            {onClearNotice && (
              <button
                type="button"
                onClick={onClearNotice}
                className="cursor-pointer opacity-70 hover:opacity-100"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </span>
        )}
      </div>

      {expanded && files.length > 0 && (
        <WorkspaceFileList
          files={files}
          projectId={projectId}
          locale={locale}
          onOpenFile={onOpenFile}
          onRemoveFile={onRemoveFile}
          onPinToProject={onPinToProject}
        />
      )}
    </div>
  );
});

interface WorkspaceFilesDrawerProps {
  files: ChatWorkspaceFileItem[];
  uploading: boolean;
  notice?: string | null;
  projectId?: string | null;
  locale: "vi" | "en";
  open: boolean;
  onToggleOpen: () => void;
  onTriggerUploadFiles: () => void;
  onTriggerUploadFolder: () => void;
  onOpenFile?: (file: ChatWorkspaceFileItem) => void;
  onRemoveFile: (id: string) => void;
  onPinToProject?: (fileId: string, projectId: string) => void;
  onClearNotice?: () => void;
}

export const WorkspaceFilesDrawer = React.memo(function WorkspaceFilesDrawer({
  files,
  uploading,
  notice,
  projectId,
  locale,
  open,
  onToggleOpen,
  onTriggerUploadFiles,
  onTriggerUploadFolder,
  onOpenFile,
  onRemoveFile,
  onPinToProject,
  onClearNotice,
}: WorkspaceFilesDrawerProps) {
  const isVi = locale === "vi";
  if (!open && files.length === 0 && !uploading && !notice) return null;

  return (
    <div className="mb-2 px-0.5">
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <button
          type="button"
          onClick={onToggleOpen}
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium cursor-pointer transition-colors hover:opacity-90"
          style={{
            backgroundColor:
              files.length > 0 || open ? "var(--accent-soft)" : "var(--bg-secondary)",
            borderColor:
              files.length > 0 || open ? "var(--accent)" : "var(--border-subtle)",
            color:
              files.length > 0 || open ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          {uploading ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <FolderOpen className="h-3 w-3" />
          )}
          <span>
            {files.length > 0
              ? isVi
                ? `Workspace · ${files.length} tệp`
                : `Workspace · ${files.length} file${files.length > 1 ? "s" : ""}`
              : isVi
                ? "Workspace Tệp/Thư mục"
                : "Workspace Files"}
          </span>
          {open ? (
            <ChevronDown className="h-3 w-3 opacity-75" />
          ) : (
            <ChevronRight className="h-3 w-3 opacity-75" />
          )}
        </button>

        {open && (
          <>
            <button
              type="button"
              disabled={uploading}
              onClick={onTriggerUploadFiles}
              className="inline-flex items-center gap-1 rounded-full border px-2 py-1 cursor-pointer hover:opacity-90 disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Upload className="h-3 w-3" />
              <span>{isVi ? "+ Tệp / ZIP" : "+ File / ZIP"}</span>
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={onTriggerUploadFolder}
              className="inline-flex items-center gap-1 rounded-full border px-2 py-1 cursor-pointer hover:opacity-90 disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <FolderPlus className="h-3 w-3" />
              <span>{isVi ? "+ Thư mục" : "+ Folder"}</span>
            </button>
          </>
        )}

        {notice && (
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px]"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-muted)",
            }}
          >
            <span>{notice}</span>
            {onClearNotice && (
              <button
                type="button"
                onClick={onClearNotice}
                className="cursor-pointer opacity-70 hover:opacity-100"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </span>
        )}
      </div>

      {open &&
        (files.length > 0 ? (
          <WorkspaceFileList
            files={files}
            projectId={projectId}
            locale={locale}
            onOpenFile={onOpenFile}
            onRemoveFile={onRemoveFile}
            onPinToProject={onPinToProject}
          />
        ) : (
          <div
            className="mt-1.5 rounded-xl border border-dashed px-3 py-2 text-[11px]"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            {isVi
              ? "Chưa có tệp nào trong Workspace phiên này. Chọn \"+ Tệp / ZIP\", \"+ Thư mục\" hoặc kéo thả trực tiếp vào ô chat để AI đọc, phân tích và xử lý."
              : "No files in this session's Workspace yet. Choose \"+ File / ZIP\", \"+ Folder\", or drag & drop files here for AI to inspect and analyze."}
          </div>
        ))}
    </div>
  );
});
