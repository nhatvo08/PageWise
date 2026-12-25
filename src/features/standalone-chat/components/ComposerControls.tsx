"use client";

import React from "react";
import {
  AtSign, Brain, FolderOpen, FolderPlus, Globe, Link2, Loader2, Paperclip, Plus,
  SlidersHorizontal, Terminal, Upload, Wrench, X,
} from "lucide-react";
import {
  type ChatWorkspaceFileItem, type ProviderDefaultHints, type UploadableWorkspaceEntry,
} from "@/features/chat";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { StandaloneRuntimeOptions } from "../types";
import { ComposerToolsPopover } from "./ComposerToolsPopover";

interface ComposerControlsProps {
  plusMenuRef: React.RefObject<HTMLDivElement | null>;
  setPlusOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setToolsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  uploadingAttachments: boolean;
  workspaceUploading: boolean;
  plusOpen: boolean;
  locale: 'vi' | 'en';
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
  toolsMenuRef: React.RefObject<HTMLDivElement | null>;
  setToolsOpenAdvanced: React.Dispatch<React.SetStateAction<boolean>>;
  toolsOpen: boolean;
  capabilities: ModelCapabilities | undefined;
  providerDefaults: ProviderDefaultHints | undefined;
  runtimeOptions: StandaloneRuntimeOptions;
  customSystemPrompt: string;
  toolsOpenAdvanced: boolean;
  onChangeCustomSystemPrompt: (val: string) => void;
  onSaveAsDefault: (() => void) | undefined;
  thinkingActive: boolean;
  activeChipClass: 'inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition-colors';
  hasCustomParams: boolean;
}

export function ComposerControls({
  plusMenuRef, setPlusOpen, setToolsOpen, uploadingAttachments, workspaceUploading, plusOpen,
  locale, fileInputRef, onUploadWorkspaceEntries, setWorkspaceDrawerOpen, workspaceFiles,
  workspaceDrawerOpen, workspaceFileInputRef, workspaceFolderInputRef, setMentionOpen,
  onChangeRuntimeOptions, workspaceToolsActive, toolsMenuRef, setToolsOpenAdvanced, toolsOpen,
  capabilities, providerDefaults, runtimeOptions, customSystemPrompt, toolsOpenAdvanced,
  onChangeCustomSystemPrompt, onSaveAsDefault, thinkingActive, activeChipClass,
  hasCustomParams,
}: ComposerControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
      {/* "+" Add / Context Popover */}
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
                {locale === "vi"
                  ? "Tải tệp / ảnh / PDF"
                  : "Upload files / images / PDF"}
              </span>
            </button>

            {onUploadWorkspaceEntries && (
              <>
                <div
                  className="my-1 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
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
                      {locale === "vi"
                        ? "Workspace Tệp/Thư mục"
                        : "Workspace Files"}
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

                <button
                  type="button"
                  disabled={workspaceUploading}
                  onClick={() => {
                    setPlusOpen(false);
                    workspaceFileInputRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)] disabled:opacity-50"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Upload className="h-4 w-4 opacity-75" />
                  <span>
                    {locale === "vi" ? "+ Tệp / ZIP" : "+ File / ZIP"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={workspaceUploading}
                  onClick={() => {
                    setPlusOpen(false);
                    workspaceFolderInputRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)] disabled:opacity-50"
                  style={{ color: "var(--text-primary)" }}
                >
                  <FolderPlus className="h-4 w-4 opacity-75" />
                  <span>
                    {locale === "vi" ? "+ Thư mục" : "+ Folder"}
                  </span>
                </button>

                <div
                  className="my-1 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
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
                {locale === "vi"
                  ? "Gắn Tài liệu / Ghi chú (@)"
                  : "Attach Docs / Notes (@)"}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onChangeRuntimeOptions({
                  workspaceTools: !workspaceToolsActive,
                })
              }
              className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
              style={{ color: "var(--text-primary)" }}
            >
              <span className="inline-flex items-center gap-2.5">
                <Wrench
                  className="h-4 w-4"
                  style={{
                    color: workspaceToolsActive
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                />
                <span>
                  {locale === "vi"
                    ? "Công cụ Thư viện"
                    : "Workspace Tools"}
                </span>
              </span>
              <span
                className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: workspaceToolsActive
                    ? "var(--accent-soft)"
                    : "var(--bg-secondary)",
                  color: workspaceToolsActive
                    ? "var(--accent)"
                    : "var(--text-muted)",
                }}
              >
                {workspaceToolsActive ? "ON" : "OFF"}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* "Công cụ" Popover Trigger */}
      <div ref={toolsMenuRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setToolsOpen((v) => !v);
            setToolsOpenAdvanced(false);
            setPlusOpen(false);
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
          style={{
            backgroundColor: toolsOpen ? "var(--bg-secondary)" : undefined,
            color: "var(--text-secondary)",
          }}
          title={
            locale === "vi"
              ? "Bật/tắt Web, Code, URL, Suy luận & Tham số"
              : "Toggle Web, Code, URL, Thinking & Parameters"
          }
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>{locale === "vi" ? "Công cụ" : "Tools"}</span>
        </button>

        {toolsOpen && (
          <ComposerToolsPopover
            capabilities={capabilities}
            providerDefaults={providerDefaults}
            runtimeOptions={runtimeOptions}
            customSystemPrompt={customSystemPrompt}
            locale={locale}
            initialShowAdvanced={toolsOpenAdvanced}
            onChangeRuntimeOptions={onChangeRuntimeOptions}
            onChangeCustomSystemPrompt={onChangeCustomSystemPrompt}
            onSaveAsDefault={onSaveAsDefault}
            onClose={() => {
              setToolsOpen(false);
              setToolsOpenAdvanced(false);
            }}
          />
        )}
      </div>

      {/* Active Feature Chips (1-click dismiss) */}
      {thinkingActive && (
        <span
          className={activeChipClass}
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <Brain className="h-3 w-3" />
          <span>
            {locale === "vi" ? "Suy luận" : "Think"}
            {runtimeOptions.reasoningEffort &&
            runtimeOptions.reasoningEffort !== "auto"
              ? ` · ${runtimeOptions.reasoningEffort}`
              : ""}
          </span>
          <button
            type="button"
            onClick={() =>
              onChangeRuntimeOptions({ reasoningEffort: "none" })
            }
            className="ml-0.5 rounded-full p-0.5 cursor-pointer hover:opacity-70"
            aria-label={locale === "vi" ? "Tắt suy luận" : "Disable thinking"}
            title={locale === "vi" ? "Tắt suy luận" : "Disable thinking"}
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </span>
      )}

      {runtimeOptions.webSearch && (
        <span
          className={activeChipClass}
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <Globe className="h-3 w-3" />
          <span>Web</span>
          <button
            type="button"
            onClick={() => onChangeRuntimeOptions({ webSearch: false })}
            className="ml-0.5 rounded-full p-0.5 cursor-pointer hover:opacity-70"
            aria-label={locale === "vi" ? "Tắt tìm kiếm web" : "Disable web search"}
            title={locale === "vi" ? "Tắt tìm kiếm web" : "Disable web search"}
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </span>
      )}

      {runtimeOptions.urlContext && (
        <span
          className={activeChipClass}
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <Link2 className="h-3 w-3" />
          <span>URL</span>
          <button
            type="button"
            onClick={() => onChangeRuntimeOptions({ urlContext: false })}
            className="ml-0.5 rounded-full p-0.5 cursor-pointer hover:opacity-70"
            aria-label={locale === "vi" ? "Tắt đọc URL" : "Disable URL context"}
            title={locale === "vi" ? "Tắt đọc URL" : "Disable URL context"}
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </span>
      )}

      {runtimeOptions.codeExecution && (
        <span
          className={activeChipClass}
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <Terminal className="h-3 w-3" />
          <span>Code</span>
          <button
            type="button"
            onClick={() =>
              onChangeRuntimeOptions({ codeExecution: false })
            }
            className="ml-0.5 rounded-full p-0.5 cursor-pointer hover:opacity-70"
            aria-label={locale === "vi" ? "Tắt chạy mã" : "Disable code execution"}
            title={locale === "vi" ? "Tắt chạy mã" : "Disable code execution"}
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </span>
      )}

      {workspaceToolsActive && (
        <span
          className={activeChipClass}
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <Wrench className="h-3 w-3" />
          <span>{locale === "vi" ? "Thư viện" : "Workspace"}</span>
          <button
            type="button"
            onClick={() =>
              onChangeRuntimeOptions({ workspaceTools: false })
            }
            className="ml-0.5 rounded-full p-0.5 cursor-pointer hover:opacity-70"
            aria-label={locale === "vi" ? "Tắt công cụ thư viện" : "Disable workspace tools"}
            title={locale === "vi" ? "Tắt công cụ thư viện" : "Disable workspace tools"}
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </span>
      )}

      {!workspaceToolsActive && (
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
          <span>
            {locale === "vi" ? "Thư viện: TẮT" : "Workspace: OFF"}
          </span>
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
    </div>
  );
}
