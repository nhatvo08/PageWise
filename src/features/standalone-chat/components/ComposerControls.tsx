"use client";

import React from "react";
import { SlidersHorizontal, Sparkles } from "lucide-react";
import {
  type ChatWorkspaceFileItem, type ProviderDefaultHints, type UploadableWorkspaceEntry,
} from "@/features/chat";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { StandaloneRuntimeOptions } from "../types";
import { ActiveFeatureChips, PlusMenuPopover } from "./ComposerControlsParts";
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
  slashPickerOpen?: boolean;
  onToggleSlashPicker?: () => void;
}

export function ComposerControls({
  plusMenuRef, setPlusOpen, setToolsOpen, uploadingAttachments, workspaceUploading, plusOpen,
  locale, fileInputRef, onUploadWorkspaceEntries, setWorkspaceDrawerOpen, workspaceFiles,
  workspaceDrawerOpen, workspaceFileInputRef, workspaceFolderInputRef, setMentionOpen,
  onChangeRuntimeOptions, workspaceToolsActive, toolsMenuRef, setToolsOpenAdvanced, toolsOpen,
  capabilities, providerDefaults, runtimeOptions, customSystemPrompt, toolsOpenAdvanced,
  onChangeCustomSystemPrompt, onSaveAsDefault, thinkingActive, activeChipClass,
  hasCustomParams, slashPickerOpen = false, onToggleSlashPicker,
}: ComposerControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
      <PlusMenuPopover
        plusMenuRef={plusMenuRef}
        setPlusOpen={setPlusOpen}
        setToolsOpen={setToolsOpen}
        uploadingAttachments={uploadingAttachments}
        workspaceUploading={workspaceUploading}
        plusOpen={plusOpen}
        locale={locale}
        fileInputRef={fileInputRef}
        onUploadWorkspaceEntries={onUploadWorkspaceEntries}
        setWorkspaceDrawerOpen={setWorkspaceDrawerOpen}
        workspaceFiles={workspaceFiles}
        workspaceDrawerOpen={workspaceDrawerOpen}
        workspaceFileInputRef={workspaceFileInputRef}
        workspaceFolderInputRef={workspaceFolderInputRef}
        setMentionOpen={setMentionOpen}
        onChangeRuntimeOptions={onChangeRuntimeOptions}
        workspaceToolsActive={workspaceToolsActive}
      />

      {onToggleSlashPicker && (
        <button
          type="button"
          onClick={onToggleSlashPicker}
          className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
          style={{
            backgroundColor: slashPickerOpen ? "var(--accent-soft)" : undefined,
            color: slashPickerOpen ? "var(--accent)" : "var(--text-secondary)",
          }}
          title={
            locale === "vi"
              ? "Chọn nhanh Skills & Lệnh (/)"
              : "Quick Skills & Commands picker (/)"
          }
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="font-mono">/</span>
          <span>Skills</span>
        </button>
      )}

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

      <ActiveFeatureChips
        locale={locale}
        thinkingActive={thinkingActive}
        runtimeOptions={runtimeOptions}
        workspaceToolsActive={workspaceToolsActive}
        activeChipClass={activeChipClass}
        hasCustomParams={hasCustomParams}
        onChangeRuntimeOptions={onChangeRuntimeOptions}
        setToolsOpenAdvanced={setToolsOpenAdvanced}
        setToolsOpen={setToolsOpen}
      />
    </div>
  );
}
