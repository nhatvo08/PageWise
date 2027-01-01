"use client";

import React, { useMemo } from "react";
import { Gauge, RotateCcw, Save } from "lucide-react";
import type { ExecutionMode, WorkspaceDomainId } from "@/core";
import type { ChatRuntimeOptions } from "@/features/chat";
import type { AppSettingsValues, ProviderRow } from "@/features/settings";
import type { ChatAssistantItem, ChatProjectItem } from "../../types";
import { ChatSettingsSessionControls } from "./ChatSettingsSessionControls";
import {
  EffectivePromptStackInspector,
  SessionContextCompactionCard,
  SessionWorkspaceDomainsGrid,
} from "./ChatSettingsSessionContextParts";
import { ExternalSettingsLinkBar } from "./ExternalSettingsLinkBar";

interface ChatSettingsSessionTabProps {
  locale: "vi" | "en";
  activeSessionId?: string | null;
  activeSessionTitle?: string | null;
  activeProject?: ChatProjectItem | null;
  activeAssistant?: ChatAssistantItem | null;
  activeProvider?: ProviderRow | null;
  appSettings: AppSettingsValues;
  runtimeOptions?: ChatRuntimeOptions;
  customSystemPrompt?: string;
  onChangeRuntimeOptions?: (patch: Partial<ChatRuntimeOptions>) => void;
  onChangeCustomSystemPrompt?: (value: string) => void;
  onSaveControlsAsDefault?: () => void;
  onNavigateExternal?: () => void;
}

export function ChatSettingsSessionTab({
  locale,
  activeSessionId,
  activeSessionTitle,
  activeProject,
  activeAssistant,
  activeProvider,
  appSettings,
  runtimeOptions = {},
  customSystemPrompt = "",
  onChangeRuntimeOptions,
  onChangeCustomSystemPrompt,
  onSaveControlsAsDefault,
  onNavigateExternal,
}: ChatSettingsSessionTabProps) {
  const isVi = locale === "vi";

  const executionMode: ExecutionMode =
    runtimeOptions.executionMode ??
    (runtimeOptions.autonomyMode === "autonomous" || runtimeOptions.autoApproveSafeWrites
      ? "autonomous"
      : "guided");

  const disabledSet = useMemo(
    () => new Set<WorkspaceDomainId>(runtimeOptions.disabledDomains ?? []),
    [runtimeOptions.disabledDomains]
  );

  const handleSetExecutionMode = (mode: ExecutionMode) => {
    onChangeRuntimeOptions?.({
      executionMode: mode,
      autonomyMode: mode === "autonomous" ? "autonomous" : "guided",
      autoApproveSafeWrites: mode === "autonomous",
    });
  };

  const handleToggleDomain = (id: WorkspaceDomainId) => {
    const next = new Set(disabledSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChangeRuntimeOptions?.({ disabledDomains: Array.from(next) });
  };

  const handleResetSessionParams = () => {
    onChangeRuntimeOptions?.({
      temperature: null,
      maxTokens: null,
      reasoningEffort: "auto",
      thinkingBudget: null,
      disabledDomains: [],
    });
  };

  return (
    <div className="space-y-5">
      {/* Active Session Status Strip */}
      <div
        className="rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
            <span className="text-xs font-semibold truncate">
              {activeSessionTitle ||
                (isVi ? "Phiên chat mới (chưa lưu)" : "New unsaved chat session")}
            </span>
          </div>
          <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
            {activeProvider
              ? `${activeProvider.name} · ${activeProvider.model}`
              : isVi
                ? "Đang dùng cấu hình model mặc định"
                : "Using default model configuration"}
            {activeProject ? ` · ${isVi ? "Dự án" : "Project"}: ${activeProject.name}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onChangeRuntimeOptions && (
            <button
              type="button"
              onClick={handleResetSessionParams}
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              <RotateCcw className="h-3 w-3" />
              <span>{isVi ? "Đặt lại phiên" : "Reset session"}</span>
            </button>
          )}
          {onSaveControlsAsDefault && (
            <button
              type="button"
              onClick={onSaveControlsAsDefault}
              className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
            >
              <Save className="h-3 w-3" />
              <span>{isVi ? "Lưu làm mặc định" : "Save as default"}</span>
            </button>
          )}
        </div>
      </div>

      <ChatSettingsSessionControls
        isVi={isVi}
        executionMode={executionMode}
        runtimeOptions={runtimeOptions}
        activeProvider={activeProvider}
        onSetExecutionMode={handleSetExecutionMode}
        onChangeRuntimeOptions={onChangeRuntimeOptions}
      />

      {/* Session System Prompt Override */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi ? "System Prompt riêng cho phiên này" : "Active Session System Prompt"}
          </span>
          {customSystemPrompt.trim() && onChangeCustomSystemPrompt && (
            <button
              type="button"
              onClick={() => onChangeCustomSystemPrompt("")}
              className="text-[11px] cursor-pointer hover:underline"
              style={{ color: "var(--danger)" }}
            >
              {isVi ? "Xóa ghi đè" : "Clear override"}
            </button>
          )}
        </div>
        <textarea
          rows={3}
          value={customSystemPrompt}
          disabled={!onChangeCustomSystemPrompt}
          onChange={(e) => onChangeCustomSystemPrompt?.(e.target.value)}
          placeholder={
            isVi
              ? "Nhập chỉ dẫn riêng chỉ áp dụng cho cuộc trò chuyện đang mở (xếp chồng sau Global, Trợ lý và Dự án)..."
              : "Add session-only instructions stacked on top of Global, Assistant, and Project prompts..."
          }
          className="w-full rounded-2xl border px-3 py-2.5 text-xs outline-none leading-relaxed"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
      </section>

      <SessionWorkspaceDomainsGrid
        isVi={isVi}
        disabledSet={disabledSet}
        disabled={!onChangeRuntimeOptions}
        onToggleDomain={handleToggleDomain}
        onEnableAll={
          onChangeRuntimeOptions
            ? () => onChangeRuntimeOptions({ disabledDomains: [] })
            : undefined
        }
      />

      <SessionContextCompactionCard
        locale={locale}
        activeSessionId={activeSessionId}
        activeProvider={activeProvider}
      />

      <EffectivePromptStackInspector
        locale={locale}
        appSettings={appSettings}
        activeAssistant={activeAssistant}
        activeProject={activeProject}
        customSystemPrompt={customSystemPrompt}
      />

      <ExternalSettingsLinkBar
        locale={locale}
        activeSessionId={activeSessionId}
        currentChatTab="session"
        onNavigate={onNavigateExternal}
        links={[
          { tab: "ai-routing", labelVi: "AI Task Studio", labelEn: "AI Task Studio" },
          { tab: "profile", labelVi: "Hồ sơ người học", labelEn: "Learner Profile" },
        ]}
      />
    </div>
  );
}
