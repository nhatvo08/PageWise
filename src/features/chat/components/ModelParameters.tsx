"use client";

import React from "react";
import { X } from "lucide-react";
import { AI_PARAM_LIMITS, type ReasoningEffortOption } from "@/lib/ai/provider-options";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ChatRuntimeOptions } from "../types";
import type { ProviderDefaultHints } from "./ModelControlsPopover";

const EFFORT_LEVELS: ReasoningEffortOption[] = [
  "auto",
  "none",
  "minimal",
  "low",
  "medium",
  "high",
];

interface PillStyle {
  backgroundColor: string;
  borderColor: string;
  color: string;
}

interface ModelParametersProps {
  locale: 'vi' | 'en';
  setOpenParams: React.Dispatch<React.SetStateAction<boolean>>;
  canReasoning: boolean;
  onChangeRuntimeOptions: (patch: Partial<ChatRuntimeOptions>) => void;
  runtimeOptions: ChatRuntimeOptions;
  activeStyle: PillStyle;
  idleStyle: PillStyle;
  providerDefaults: ProviderDefaultHints | undefined;
  capabilities: ModelCapabilities | undefined;
  maxTokensDraft: string;
  handleMaxTokensChange: (raw: string) => void;
  handleMaxTokensBlur: () => void;
  thinkingBudgetDraft: string;
  handleThinkingBudgetChange: (raw: string) => void;
  handleThinkingBudgetBlur: () => void;
  customSystemPrompt: string;
  onChangeCustomSystemPrompt: (value: string) => void;
  variant: 'document' | 'standalone';
  onSaveAsDefault: (() => void) | undefined;
}

function ReasoningEffortSection({
  locale, currentEffort, activeStyle, idleStyle, onSelect,
}: {
  locale: 'vi' | 'en';
  currentEffort: ReasoningEffortOption;
  activeStyle: PillStyle;
  idleStyle: PillStyle;
  onSelect: (lvl: ReasoningEffortOption) => void;
}) {
  return (
    <div className="space-y-1">
      <label className="text-[11px] font-medium block" style={{ color: "var(--text-secondary)" }}>
        {locale === "vi" ? "Mức độ suy luận (Reasoning Effort)" : "Reasoning Effort"}
      </label>
      <div className="flex flex-wrap gap-1">
        {EFFORT_LEVELS.map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => onSelect(lvl)}
            className="rounded-md border px-2 py-0.5 text-[10.5px] capitalize cursor-pointer"
            style={currentEffort === lvl ? activeStyle : idleStyle}
          >
            {lvl}
          </button>
        ))}
      </div>
    </div>
  );
}

function TemperatureMaxTokensGrid({
  runtimeOptions, providerDefaults, capabilities, maxTokensDraft,
  handleMaxTokensChange, handleMaxTokensBlur, onChangeRuntimeOptions,
}: Pick<
  ModelParametersProps,
  | "runtimeOptions"
  | "providerDefaults"
  | "capabilities"
  | "maxTokensDraft"
  | "handleMaxTokensChange"
  | "handleMaxTokensBlur"
  | "onChangeRuntimeOptions"
>) {
  const temperatureDisplay =
    runtimeOptions.temperature !== null && runtimeOptions.temperature !== undefined
      ? runtimeOptions.temperature.toFixed(2)
      : providerDefaults?.temperature !== undefined
        ? `Auto (${providerDefaults.temperature.toFixed(2)})`
        : "Auto";

  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="space-y-1">
        <label
          className="text-[11px] font-medium flex justify-between"
          style={{ color: "var(--text-secondary)" }}
        >
          <span>Temperature</span>
          <span className="font-mono">{temperatureDisplay}</span>
        </label>
        <input
          type="range"
          min={0}
          max={capabilities?.providerType === "anthropic" ? 1 : 2}
          step={0.05}
          value={runtimeOptions.temperature ?? providerDefaults?.temperature ?? 0.4}
          onChange={(e) => onChangeRuntimeOptions({ temperature: Number(e.target.value) })}
          className="w-full accent-[var(--accent)]"
        />
      </div>

      <div className="space-y-1">
        <label className="text-[11px] font-medium block" style={{ color: "var(--text-secondary)" }}>
          Max Tokens
        </label>
        <input
          type="number"
          min={AI_PARAM_LIMITS.MIN_MAX_TOKENS}
          max={AI_PARAM_LIMITS.MAX_MAX_TOKENS}
          step={256}
          placeholder={providerDefaults?.maxTokens ? `Auto (${providerDefaults.maxTokens})` : "Auto"}
          value={maxTokensDraft}
          onChange={(e) => handleMaxTokensChange(e.target.value)}
          onBlur={handleMaxTokensBlur}
          className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        />
      </div>
    </div>
  );
}

function ThinkingBudgetField({
  providerDefaults, thinkingBudgetDraft, handleThinkingBudgetChange, handleThinkingBudgetBlur,
}: Pick<
  ModelParametersProps,
  | "providerDefaults"
  | "thinkingBudgetDraft"
  | "handleThinkingBudgetChange"
  | "handleThinkingBudgetBlur"
>) {
  const placeholder =
    providerDefaults?.thinkingBudget !== null && providerDefaults?.thinkingBudget !== undefined
      ? `Auto (${providerDefaults.thinkingBudget})`
      : "Auto";

  return (
    <div className="space-y-1">
      <label className="text-[11px] font-medium block" style={{ color: "var(--text-secondary)" }}>
        {`Thinking Budget (Think Tokens, 0–${AI_PARAM_LIMITS.MAX_THINKING_BUDGET.toLocaleString("en-US")})`}
      </label>
      <input
        type="number"
        min={AI_PARAM_LIMITS.MIN_THINKING_BUDGET}
        max={AI_PARAM_LIMITS.MAX_THINKING_BUDGET}
        step={1024}
        placeholder={placeholder}
        value={thinkingBudgetDraft}
        onChange={(e) => handleThinkingBudgetChange(e.target.value)}
        onBlur={handleThinkingBudgetBlur}
        className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
      />
    </div>
  );
}

function BehaviorTogglesFooter({
  locale, variant, runtimeOptions, onChangeRuntimeOptions, onChangeCustomSystemPrompt, onSaveAsDefault,
}: Pick<
  ModelParametersProps,
  | "locale"
  | "variant"
  | "runtimeOptions"
  | "onChangeRuntimeOptions"
  | "onChangeCustomSystemPrompt"
  | "onSaveAsDefault"
>) {
  const handleReset = () => {
    onChangeRuntimeOptions({
      temperature: null,
      maxTokens: null,
      reasoningEffort: "auto",
      thinkingBudget: null,
      autoPageVision: false,
      followPage: true,
      agenticTools: true,
      autoApproveSafeWrites: false,
    });
    onChangeCustomSystemPrompt("");
  };

  return (
    <div className="space-y-1.5 pt-0.5 border-t" style={{ borderColor: "var(--border-subtle)" }}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1.5">
        {variant === "document" && (
          <>
            <label
              className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <input
                type="checkbox"
                checked={runtimeOptions.followPage !== false}
                onChange={(e) => onChangeRuntimeOptions({ followPage: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              <span>{locale === "vi" ? "Theo trang đang đọc" : "Follow active page"}</span>
            </label>
            <label
              className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <input
                type="checkbox"
                checked={runtimeOptions.agenticTools !== false}
                onChange={(e) => onChangeRuntimeOptions({ agenticTools: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              <span>{locale === "vi" ? "Công cụ AI (Agentic Tools)" : "Agentic tools"}</span>
            </label>
            <label
              className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <input
                type="checkbox"
                checked={Boolean(runtimeOptions.autoPageVision)}
                onChange={(e) => onChangeRuntimeOptions({ autoPageVision: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              <span>
                {locale === "vi" ? "Tự động kèm ảnh trang PDF" : "Auto-attach PDF page image"}
              </span>
            </label>
          </>
        )}

        <label
          className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
          title={
            locale === "vi"
              ? "Tự động lưu các thẻ tạo mới an toàn (ghi chú mới, flashcard, bookmark, highlight). Sửa/Xóa luôn hỏi xác nhận."
              : "Auto-approve safe new creations (new notes, flashcards, bookmarks, highlights). Edits and deletes always ask."
          }
        >
          <input
            type="checkbox"
            checked={Boolean(runtimeOptions.autoApproveSafeWrites)}
            onChange={(e) => onChangeRuntimeOptions({ autoApproveSafeWrites: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          <span>
            {locale === "vi"
              ? "Tự duyệt thao tác thêm mới an toàn"
              : "Auto-approve safe additions"}
          </span>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        {variant === "standalone" && onSaveAsDefault ? (
          <button
            type="button"
            onClick={onSaveAsDefault}
            className="text-[10.5px] font-medium underline cursor-pointer hover:opacity-80"
            style={{ color: "var(--accent)" }}
          >
            {locale === "vi" ? "Lưu làm mặc định (/settings)" : "Save as default (/settings)"}
          </button>
        ) : (
          <span />
        )}

        <button
          type="button"
          onClick={handleReset}
          className="text-[10.5px] underline cursor-pointer opacity-75 hover:opacity-100"
          style={{ color: "var(--text-muted)" }}
        >
          {locale === "vi" ? "Đặt lại mặc định" : "Reset defaults"}
        </button>
      </div>
    </div>
  );
}

export function ModelParameters({
  locale, setOpenParams, canReasoning, onChangeRuntimeOptions, runtimeOptions, activeStyle,
  idleStyle, providerDefaults, capabilities, maxTokensDraft, handleMaxTokensChange,
  handleMaxTokensBlur, thinkingBudgetDraft, handleThinkingBudgetChange,
  handleThinkingBudgetBlur, customSystemPrompt, onChangeCustomSystemPrompt, variant,
  onSaveAsDefault,
}: ModelParametersProps) {
  return (
    <div
      className="absolute bottom-full left-0 right-0 mb-2 z-30 rounded-xl border p-3 shadow-xl space-y-2.5 text-xs"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div className="flex items-center justify-between">
        <span className="font-semibold text-[11.5px]" style={{ color: "var(--text-primary)" }}>
          {locale === "vi"
            ? "Tham số phiên chat & System Prompt"
            : "Session Model Parameters & System Prompt"}
        </span>
        <button
          type="button"
          onClick={() => setOpenParams(false)}
          className="p-0.5 cursor-pointer opacity-70 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {canReasoning && (
        <ReasoningEffortSection
          locale={locale}
          currentEffort={runtimeOptions.reasoningEffort ?? "auto"}
          activeStyle={activeStyle}
          idleStyle={idleStyle}
          onSelect={(lvl) => onChangeRuntimeOptions({ reasoningEffort: lvl })}
        />
      )}

      <TemperatureMaxTokensGrid
        runtimeOptions={runtimeOptions}
        providerDefaults={providerDefaults}
        capabilities={capabilities}
        maxTokensDraft={maxTokensDraft}
        handleMaxTokensChange={handleMaxTokensChange}
        handleMaxTokensBlur={handleMaxTokensBlur}
        onChangeRuntimeOptions={onChangeRuntimeOptions}
      />

      {canReasoning && (
        <ThinkingBudgetField
          providerDefaults={providerDefaults}
          thinkingBudgetDraft={thinkingBudgetDraft}
          handleThinkingBudgetChange={handleThinkingBudgetChange}
          handleThinkingBudgetBlur={handleThinkingBudgetBlur}
        />
      )}

      <div className="space-y-1">
        <label className="text-[11px] font-medium block" style={{ color: "var(--text-secondary)" }}>
          {locale === "vi"
            ? "Custom System Prompt (riêng phiên này)"
            : "Custom System Prompt (session-specific)"}
        </label>
        <textarea
          rows={2}
          maxLength={4000}
          value={customSystemPrompt}
          onChange={(e) => onChangeCustomSystemPrompt(e.target.value)}
          placeholder={
            locale === "vi"
              ? "VD: Luôn trả lời ngắn gọn kèm ví dụ code TypeScript và bảng so sánh..."
              : "e.g. Always reply concisely with TypeScript examples and comparison tables..."
          }
          className="w-full resize-none rounded-lg border px-2 py-1.5 text-[11.5px] outline-none"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        />
      </div>

      <BehaviorTogglesFooter
        locale={locale}
        variant={variant}
        runtimeOptions={runtimeOptions}
        onChangeRuntimeOptions={onChangeRuntimeOptions}
        onChangeCustomSystemPrompt={onChangeCustomSystemPrompt}
        onSaveAsDefault={onSaveAsDefault}
      />
    </div>
  );
}
