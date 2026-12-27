"use client";

import { WorkspaceUploadButtons } from "@/components/shared/WorkspaceUploadButtons";

import React from "react";
import {
  AtSign, Brain, FolderOpen, Globe, Link2, Loader2, Paperclip, Plus,
  Terminal, Wrench, X,
} from "lucide-react";
import {
  type ChatWorkspaceFileItem, type UploadableWorkspaceEntry,
} from "@/features/chat";
import type { StandaloneRuntimeOptions } from "../types";

interface PlusMenuPopoverProps {
  plusMenuRef: React.RefObject<HTMLDivElement | null>;
  setPlusOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setToolsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  uploadingAttachments: boolean;
  workspaceUploading: boolean;
  plusOpen: boolean;
  locale: "vi" | "en";
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onUploadWorkspaceEntries: ((entries: UploadableWorkspaceEntry[]) => void) | undefined;
  setWorkspaceDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  workspaceFiles: ChatWorkspaceFileItem[];
  workspaceDrawerOpen: boolean;
  workspaceFileInputRef: React.RefObject<HTMLInputElement | null>;
  workspaceFolderInputRef: React.RefObject<HTMLInputElement | null>;
  setMentionOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onChangeRuntimeOptions: (patch: Partial<StandaloneRuntimeOptions>) => void;
  workspaceToolsActive: boolean;
}

export function PlusMenuPopover({
  plusMenuRef,
  setPlusOpen,
  setToolsOpen,
  uploadingAttachments,
  workspaceUploading,
  plusOpen,
  locale,
  fileInputRef,
  onUploadWorkspaceEntries,
  setWorkspaceDrawerOpen,
  workspaceFiles,
  workspaceDrawerOpen,
  workspaceFileInputRef,
  workspaceFolderInputRef,
  setMentionOpen,
  onChangeRuntimeOptions,
  workspaceToolsActive,
}: PlusMenuPopoverProps) {
  return (
    <div ref={plusMenuRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setPlusOpen((v) => !v);
          setToolsOpen(false);
        }}
        disabled={uploadingAttachments || workspaceUploading}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
        style={{
          backgroundColor: plusOpen ? "var(--bg-secondary)" : undefined,
          color: "var(--text-secondary)",
        }}
        title={
          locale === "vi"
            ? "Đính kèm tệp, Workspace Tệp/Thư mục, @PageWise, Thư viện"
            : "Attach files, Workspace Files/Folders, @PageWise, Tools"
        }
      >
        {uploadingAttachments || workspaceUploading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Plus className="h-4 w-4" />
        )}
      </button>

      {plusOpen && (
        <div
          className="absolute bottom-full left-0 mb-2 z-40 w-64 rounded-2xl border p-1.5 shadow-xl space-y-0.5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => {
              setPlusOpen(false);
              fileInputRef.current?.click();
            }}
            className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
            style={{ color: "var(--text-primary)" }}
          >
            <Paperclip className="h-4 w-4 opacity-75" />
            <span>
              {locale === "vi" ? "Tải tệp / ảnh / PDF" : "Upload files / images / PDF"}
            </span>
          </button>

          {onUploadWorkspaceEntries && (
            <>
              <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
              <button
                type="button"
                onClick={() => {
                  setPlusOpen(false);
                  setWorkspaceDrawerOpen((v) => !v);
                }}
                className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                style={{ color: "var(--text-primary)" }}
              >
                <span className="inline-flex items-center gap-2.5">
                  <FolderOpen
                    className="h-4 w-4"
                    style={{
                      color:
                        workspaceFiles.length > 0 || workspaceDrawerOpen
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  />
                  <span>
                    {locale === "vi" ? "Workspace Tệp/Thư mục" : "Workspace Files"}
                  </span>
                </span>
                {workspaceFiles.length > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    {workspaceFiles.length}
                  </span>
                )}
              </button>

              <WorkspaceUploadButtons
                disabled={workspaceUploading}
                onPick={(kind) => {
                  setPlusOpen(false);
                  const input = kind === "file" ? workspaceFileInputRef : workspaceFolderInputRef;
                  input.current?.click();
                }}
              />

              <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setPlusOpen(false);
              setMentionOpen(true);
            }}
            className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
            style={{ color: "var(--text-primary)" }}
          >
            <AtSign className="h-4 w-4 opacity-75" />
            <span>
              {locale === "vi" ? "Gắn Tài liệu / Ghi chú (@)" : "Attach Docs / Notes (@)"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeRuntimeOptions({ workspaceTools: !workspaceToolsActive })}
            className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
            style={{ color: "var(--text-primary)" }}
          >
            <span className="inline-flex items-center gap-2.5">
              <Wrench
                className="h-4 w-4"
                style={{
                  color: workspaceToolsActive ? "var(--accent)" : "var(--text-secondary)",
                }}
              />
              <span>{locale === "vi" ? "Công cụ Thư viện" : "Workspace Tools"}</span>
            </span>
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                backgroundColor: workspaceToolsActive
                  ? "var(--accent-soft)"
                  : "var(--bg-secondary)",
                color: workspaceToolsActive ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {workspaceToolsActive ? "ON" : "OFF"}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

interface DismissibleChipProps {
  icon: React.ReactNode;
  label: string;
  chipClass: string;
  dismissLabel: string;
  onDismiss: () => void;
}

function DismissibleChip({
  icon,
  label,
  chipClass,
  dismissLabel,
  onDismiss,
}: DismissibleChipProps) {
  return (
    <span
      className={chipClass}
      style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
    >
      {icon}
      <span>{label}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="ml-0.5 rounded-full p-0.5 cursor-pointer hover:opacity-70"
        aria-label={dismissLabel}
        title={dismissLabel}
      >
        <X className="h-2.5 w-2.5" />
      </button>
    </span>
  );
}

interface ActiveFeatureChipsProps {
  locale: "vi" | "en";
  thinkingActive: boolean;
  runtimeOptions: StandaloneRuntimeOptions;
  workspaceToolsActive: boolean;
  activeChipClass: string;
  hasCustomParams: boolean;
  onChangeRuntimeOptions: (patch: Partial<StandaloneRuntimeOptions>) => void;
  setToolsOpenAdvanced: React.Dispatch<React.SetStateAction<boolean>>;
  setToolsOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export function ActiveFeatureChips({
  locale,
  thinkingActive,
  runtimeOptions,
  workspaceToolsActive,
  activeChipClass,
  hasCustomParams,
  onChangeRuntimeOptions,
  setToolsOpenAdvanced,
  setToolsOpen,
}: ActiveFeatureChipsProps) {
  const thinkSuffix =
    runtimeOptions.reasoningEffort && runtimeOptions.reasoningEffort !== "auto"
      ? ` · ${runtimeOptions.reasoningEffort}`
      : "";

  return (
    <>
      {thinkingActive && (
        <DismissibleChip
          icon={<Brain className="h-3 w-3" />}
          label={`${locale === "vi" ? "Suy luận" : "Think"}${thinkSuffix}`}
          chipClass={activeChipClass}
          dismissLabel={locale === "vi" ? "Tắt suy luận" : "Disable thinking"}
          onDismiss={() => onChangeRuntimeOptions({ reasoningEffort: "none" })}
        />
      )}

      {runtimeOptions.webSearch && (
        <DismissibleChip
          icon={<Globe className="h-3 w-3" />}
          label="Web"
          chipClass={activeChipClass}
          dismissLabel={locale === "vi" ? "Tắt tìm kiếm web" : "Disable web search"}
          onDismiss={() => onChangeRuntimeOptions({ webSearch: false })}
        />
      )}

      {runtimeOptions.urlContext && (
        <DismissibleChip
          icon={<Link2 className="h-3 w-3" />}
          label="URL"
          chipClass={activeChipClass}
          dismissLabel={locale === "vi" ? "Tắt đọc URL" : "Disable URL context"}
          onDismiss={() => onChangeRuntimeOptions({ urlContext: false })}
        />
      )}

      {runtimeOptions.codeExecution && (
        <DismissibleChip
          icon={<Terminal className="h-3 w-3" />}
          label="Code"
          chipClass={activeChipClass}
          dismissLabel={locale === "vi" ? "Tắt chạy mã" : "Disable code execution"}
          onDismiss={() => onChangeRuntimeOptions({ codeExecution: false })}
        />
      )}

      {workspaceToolsActive ? (
        <DismissibleChip
          icon={<Wrench className="h-3 w-3" />}
          label={locale === "vi" ? "Thư viện" : "Workspace"}
          chipClass={activeChipClass}
          dismissLabel={locale === "vi" ? "Tắt công cụ thư viện" : "Disable workspace tools"}
          onDismiss={() => onChangeRuntimeOptions({ workspaceTools: false })}
        />
      ) : (
        <button
          type="button"
          onClick={() => onChangeRuntimeOptions({ workspaceTools: true })}
          title={
            locale === "vi"
              ? "AI chưa truy cập được thư viện/ghi chú. Bấm để bật."
              : "AI cannot access your library/notes. Click to enable."
          }
          className={`${activeChipClass} cursor-pointer hover:opacity-80`}
          style={{
            backgroundColor: "var(--bg-secondary)",
            color: "var(--text-muted)",
          }}
        >
          <Wrench className="h-3 w-3" />
          <span>{locale === "vi" ? "Thư viện: TẮT" : "Workspace: OFF"}</span>
        </button>
      )}

      {hasCustomParams && (
        <button
          type="button"
          onClick={() => {
            setToolsOpenAdvanced(true);
            setToolsOpen(true);
          }}
          className={`${activeChipClass} cursor-pointer hover:opacity-80`}
          style={{
            backgroundColor: "var(--bg-secondary)",
            color: "var(--text-secondary)",
          }}
        >
          <span>{locale === "vi" ? "Tham số tùy chỉnh" : "Custom params"}</span>
        </button>
      )}
    </>
  );
}
