"use client";

import React, { useMemo } from "react";
import {
  Brain,
  Gauge,
  Layers,
  RotateCcw,
  Save,
  ShieldCheck,
  Zap,
} from "lucide-react";
import type { ExecutionMode, WorkspaceDomainId } from "@/core";
import type { ChatRuntimeOptions } from "@/features/chat";
import type { AppSettingsValues, ProviderRow } from "@/features/settings";
import type { ReasoningEffortOption } from "@/lib/ai/provider-options";
import type { ChatAssistantItem, ChatProjectItem } from "../../types";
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

const REASONING_LEVELS: Array<{ id: ReasoningEffortOption; vi: string; en: string }> = [
  { id: "auto", vi: "Tự động", en: "Auto" },
  { id: "none", vi: "Tắt", en: "Off" },
  { id: "minimal", vi: "Tối thiểu", en: "Minimal" },
  { id: "low", vi: "Thấp", en: "Low" },
  { id: "medium", vi: "Trung bình", en: "Medium" },
  { id: "high", vi: "Cao", en: "High" },
];

const EXECUTION_MODES: Array<{
  id: ExecutionMode;
  vi: string;
  en: string;
  descVi: string;
  descEn: string;
}> = [
  {
    id: "guided",
    vi: "Có hướng dẫn (Guided)",
    en: "Guided",
    descVi: "Hỏi xác nhận trước các thao tác ghi/sửa quan trọng.",
    descEn: "Ask approval before important workspace mutations.",
  },
  {
    id: "plan",
    vi: "Lập kế hoạch (Plan)",
    en: "Plan Mode",
    descVi: "Ưu tiên phân tích và trình bày kế hoạch trước khi thực thi.",
    descEn: "Analyze and propose a structured plan before executing edits.",
  },
  {
    id: "autonomous",
    vi: "Tự chủ (Autonomous)",
    en: "Autonomous",
    descVi: "Tự động duyệt các thao tác an toàn để hoàn thành chuỗi bước nhanh hơn.",
    descEn: "Auto-approve safe additions to run multi-step flows seamlessly.",
  },
];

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

      {/* Execution & Autonomy Mode */}
      <section className="space-y-2">
        <div
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          <Zap className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{isVi ? "Chế độ thực thi & Tự chủ (Execution Mode)" : "Execution & Autonomy Mode"}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {EXECUTION_MODES.map((m) => {
            const active = executionMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={!onChangeRuntimeOptions}
                onClick={() => handleSetExecutionMode(m.id)}
                className="rounded-2xl border p-3 text-left transition-colors cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <div
                  className="text-xs font-semibold flex items-center gap-1.5"
                  style={{ color: active ? "var(--accent)" : "var(--text-primary)" }}
                >
                  {m.id === "autonomous" ? (
                    <Zap className="h-3.5 w-3.5 shrink-0" />
                  ) : m.id === "plan" ? (
                    <Layers className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{isVi ? m.vi : m.en}</span>
                </div>
                <p className="mt-1 text-[10.5px] leading-snug" style={{ color: "var(--text-muted)" }}>
                  {isVi ? m.descVi : m.descEn}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Sampling & Thinking Overrides */}
      <section className="space-y-2.5">
        <div
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          <Brain className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{isVi ? "Tham số sinh văn bản & Suy luận cho phiên này" : "Per-Session Sampling & Reasoning"}</span>
        </div>

        <div
          className="rounded-2xl border p-3.5 space-y-3"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium">Temperature</span>
                <span className="font-mono text-[11px]" style={{ color: "var(--accent)" }}>
                  {runtimeOptions.temperature ?? activeProvider?.temperature ?? "auto"}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={runtimeOptions.temperature ?? activeProvider?.temperature ?? 0.4}
                disabled={!onChangeRuntimeOptions}
                onChange={(e) =>
                  onChangeRuntimeOptions?.({ temperature: Number(e.target.value) })
                }
                className="w-full accent-[var(--accent)]"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium block">Max Output Tokens</span>
              <input
                type="number"
                min={256}
                max={128000}
                step={256}
                placeholder={String(activeProvider?.maxTokens ?? 4096)}
                value={runtimeOptions.maxTokens ?? ""}
                disabled={!onChangeRuntimeOptions}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  onChangeRuntimeOptions?.({
                    maxTokens: raw ? Math.max(256, Math.min(128000, Number(raw))) : null,
                  });
                }}
                className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium block">Thinking Budget (tokens)</span>
              <input
                type="number"
                min={0}
                max={65536}
                step={512}
                placeholder={isVi ? "Tự động" : "Auto"}
                value={runtimeOptions.thinkingBudget ?? ""}
                disabled={!onChangeRuntimeOptions}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  onChangeRuntimeOptions?.({
                    thinkingBudget: raw ? Math.max(0, Math.min(65536, Number(raw))) : null,
                  });
                }}
                className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium block">
              {isVi ? "Mức suy luận (Reasoning Effort)" : "Reasoning Effort"}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {REASONING_LEVELS.map((lv) => {
                const active = (runtimeOptions.reasoningEffort ?? "auto") === lv.id;
                return (
                  <button
                    key={lv.id}
                    type="button"
                    disabled={!onChangeRuntimeOptions}
                    onClick={() => onChangeRuntimeOptions?.({ reasoningEffort: lv.id })}
                    className="rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? "var(--accent-soft)" : "var(--bg-secondary)",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {isVi ? lv.vi : lv.en}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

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
