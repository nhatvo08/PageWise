"use client";

import React, { useEffect, useState } from "react";
import { Brain, ChevronDown, Globe, Link2, SlidersHorizontal, Terminal, X } from "lucide-react";
import type { ProviderDefaultHints } from "@/features/chat";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import { AI_PARAM_LIMITS, type ReasoningEffortOption } from "@/lib/ai/provider-options";
import type { StandaloneRuntimeOptions } from "../types";
import { ToggleRow } from "./ToggleRow";
import { ComposerPopover } from "./ComposerPopover";

interface ComposerToolsPopoverProps {
  capabilities?: ModelCapabilities;
  providerDefaults?: ProviderDefaultHints;
  runtimeOptions: StandaloneRuntimeOptions;
  customSystemPrompt: string;
  locale: "vi" | "en";
  initialShowAdvanced?: boolean;
  onChangeRuntimeOptions: (patch: Partial<StandaloneRuntimeOptions>) => void;
  onChangeCustomSystemPrompt: (value: string) => void;
  onSaveAsDefault?: () => void;
  onClose: () => void;
}

const EFFORT_LEVELS: ReasoningEffortOption[] = [
  "auto",
  "minimal",
  "low",
  "medium",
  "high",
];

export const ComposerToolsPopover = React.memo(function ComposerToolsPopover({
  capabilities,
  providerDefaults,
  runtimeOptions,
  customSystemPrompt,
  locale,
  initialShowAdvanced = false,
  onChangeRuntimeOptions,
  onChangeCustomSystemPrompt,
  onSaveAsDefault,
  onClose,
}: ComposerToolsPopoverProps) {
  const [showAdvanced, setShowAdvanced] = useState(initialShowAdvanced);
  const advancedToggle = React.useRef<HTMLButtonElement>(null);
  React.useLayoutEffect(() => {
    const toggle = advancedToggle.current;
    if (showAdvanced && toggle?.offsetParent) toggle.offsetParent.scrollTop = toggle.offsetTop - 8;
  }, [showAdvanced]);
  const [maxTokensDraft, setMaxTokensDraft] = useState<string>(
    runtimeOptions.maxTokens != null ? String(runtimeOptions.maxTokens) : ""
  );
  const [thinkingBudgetDraft, setThinkingBudgetDraft] = useState<string>(
    runtimeOptions.thinkingBudget != null
      ? String(runtimeOptions.thinkingBudget)
      : ""
  );

  useEffect(() => {
    setMaxTokensDraft(
      runtimeOptions.maxTokens != null ? String(runtimeOptions.maxTokens) : ""
    );
  }, [runtimeOptions.maxTokens]);

  useEffect(() => {
    setThinkingBudgetDraft(
      runtimeOptions.thinkingBudget != null
        ? String(runtimeOptions.thinkingBudget)
        : ""
    );
  }, [runtimeOptions.thinkingBudget]);

  const handleMaxTokensChange = (raw: string) => {
    setMaxTokensDraft(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      onChangeRuntimeOptions({ maxTokens: null });
      return;
    }
    const parsed = Number(trimmed);
    if (
      Number.isFinite(parsed) &&
      parsed >= AI_PARAM_LIMITS.MIN_MAX_TOKENS &&
      parsed <= AI_PARAM_LIMITS.MAX_MAX_TOKENS
    ) {
      onChangeRuntimeOptions({ maxTokens: Math.round(parsed) });
    }
  };

  const handleMaxTokensBlur = () => {
    const trimmed = maxTokensDraft.trim();
    if (!trimmed) {
      onChangeRuntimeOptions({ maxTokens: null });
      setMaxTokensDraft("");
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      onChangeRuntimeOptions({ maxTokens: null });
      setMaxTokensDraft("");
      return;
    }
    const clamped = Math.max(
      AI_PARAM_LIMITS.MIN_MAX_TOKENS,
      Math.min(AI_PARAM_LIMITS.MAX_MAX_TOKENS, Math.round(parsed))
    );
    onChangeRuntimeOptions({ maxTokens: clamped });
    setMaxTokensDraft(String(clamped));
  };

  const handleThinkingBudgetChange = (raw: string) => {
    setThinkingBudgetDraft(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      onChangeRuntimeOptions({ thinkingBudget: null });
      return;
    }
    const parsed = Number(trimmed);
    if (
      Number.isFinite(parsed) &&
      parsed >= AI_PARAM_LIMITS.MIN_THINKING_BUDGET &&
      parsed <= AI_PARAM_LIMITS.MAX_THINKING_BUDGET
    ) {
      onChangeRuntimeOptions({ thinkingBudget: Math.round(parsed) });
    }
  };

  const handleThinkingBudgetBlur = () => {
    const trimmed = thinkingBudgetDraft.trim();
    if (!trimmed) {
      onChangeRuntimeOptions({ thinkingBudget: null });
      setThinkingBudgetDraft("");
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      onChangeRuntimeOptions({ thinkingBudget: null });
      setThinkingBudgetDraft("");
      return;
    }
    const clamped = Math.max(
      AI_PARAM_LIMITS.MIN_THINKING_BUDGET,
      Math.min(AI_PARAM_LIMITS.MAX_THINKING_BUDGET, Math.round(parsed))
    );
    onChangeRuntimeOptions({ thinkingBudget: clamped });
    setThinkingBudgetDraft(String(clamped));
  };

  const canReasoning = capabilities?.supportsReasoning ?? false;
  const isWebNative = capabilities?.supportsNativeWebSearch ?? false;
  const isUrlNative = capabilities?.supportsNativeUrlContext ?? false;
  const isCodeNative = capabilities?.supportsNativeCodeExecution ?? false;
  const thinkingActive =
    canReasoning && runtimeOptions.reasoningEffort !== "none";

  return (
    <ComposerPopover className="w-[300px] sm:w-[330px] p-2 space-y-1.5">
      <div className="flex items-center justify-between px-2 py-1">
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {locale === "vi" ? "Công cụ & Năng lực" : "Tools & Capabilities"}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={locale === "vi" ? "Đóng công cụ" : "Close tools"}
          className="rounded-lg p-1 cursor-pointer opacity-60 hover:opacity-100"
          style={{ color: "var(--text-secondary)" }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-0.5">
        {canReasoning && (
          <div>
            <ToggleRow
              icon={<Brain className="h-4 w-4" />}
              label={locale === "vi" ? "Suy luận sâu (Think)" : "Deep Thinking"}
              active={thinkingActive}
              onToggle={() =>
                onChangeRuntimeOptions({
                  reasoningEffort: thinkingActive ? "none" : "auto",
                })
              }
            />
            {thinkingActive && (
              <div className="flex flex-wrap gap-1 px-2.5 pb-1.5 pt-0.5">
                {EFFORT_LEVELS.map((lvl) => {
                  const active = (runtimeOptions.reasoningEffort ?? "auto") === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() =>
                        onChangeRuntimeOptions({ reasoningEffort: lvl })
                      }
                      className="rounded-full px-2 py-0.5 text-[10.5px] font-medium capitalize cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-secondary)",
                        color: active ? "var(--accent)" : "var(--text-secondary)",
                      }}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <ToggleRow
          icon={<Globe className="h-4 w-4" />}
          label={locale === "vi" ? "Tìm kiếm Web" : "Web Search"}
          badge={
            isWebNative
              ? "Native"
              : locale === "vi"
                ? "PageWise Safe Search"
                : "PageWise Safe Search"
          }
          active={Boolean(runtimeOptions.webSearch)}
          onToggle={() =>
            onChangeRuntimeOptions({ webSearch: !runtimeOptions.webSearch })
          }
        />

        <ToggleRow
          icon={<Link2 className="h-4 w-4" />}
          label={locale === "vi" ? "Đọc nội dung URL" : "URL Context"}
          badge={
            isUrlNative
              ? "Native"
              : locale === "vi"
                ? "PageWise Safe Fetch"
                : "PageWise Safe Fetch"
          }
          active={Boolean(runtimeOptions.urlContext)}
          onToggle={() =>
            onChangeRuntimeOptions({ urlContext: !runtimeOptions.urlContext })
          }
        />

        <ToggleRow
          icon={<Terminal className="h-4 w-4" />}
          label={locale === "vi" ? "Chạy mã (Code Sandbox)" : "Code Sandbox"}
          badge={isCodeNative ? "Native Sandbox" : "JavaScript Sandbox"}
          active={Boolean(runtimeOptions.codeExecution)}
          onToggle={() =>
            onChangeRuntimeOptions({
              codeExecution: !runtimeOptions.codeExecution,
            })
          }
        />
      </div>

      {/* Expandable Advanced Parameters */}
      <div
        className="border-t pt-1.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          ref={advancedToggle}
          onClick={() => setShowAdvanced((v) => !v)}
          aria-expanded={showAdvanced}
          className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              {locale === "vi"
                ? "Tham số & System Prompt"
                : "Parameters & System Prompt"}
            </span>
          </span>
          <ChevronDown
            className="h-3.5 w-3.5 transition-transform"
            style={{ transform: showAdvanced ? "rotate(180deg)" : undefined }}
          />
        </button>

        {showAdvanced && (
          <div className="px-2.5 pt-2 pb-1 space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label
                  className="text-[11px] font-medium flex justify-between"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <span>Temp</span>
                  <span className="font-mono text-[10.5px]">
                    {runtimeOptions.temperature !== null &&
                    runtimeOptions.temperature !== undefined
                      ? runtimeOptions.temperature.toFixed(2)
                      : providerDefaults?.temperature !== undefined
                        ? `Auto (${providerDefaults.temperature.toFixed(1)})`
                        : "Auto"}
                  </span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={capabilities?.providerType === "anthropic" ? 1 : 2}
                  step={0.05}
                  value={
                    runtimeOptions.temperature ??
                    providerDefaults?.temperature ??
                    0.4
                  }
                  onChange={(e) =>
                    onChangeRuntimeOptions({
                      temperature: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[var(--accent)]"
                />
              </div>

              <div className="space-y-1">
                <label
                  className="text-[11px] font-medium block"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Max Tokens
                </label>
                <input
                  type="number"
                  min={AI_PARAM_LIMITS.MIN_MAX_TOKENS}
                  max={AI_PARAM_LIMITS.MAX_MAX_TOKENS}
                  step={256}
                  placeholder={
                    providerDefaults?.maxTokens
                      ? `Auto (${providerDefaults.maxTokens})`
                      : "Auto"
                  }
                  value={maxTokensDraft}
                  onChange={(e) => handleMaxTokensChange(e.target.value)}
                  onBlur={handleMaxTokensBlur}
                  className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>
            </div>

            {canReasoning && (
              <div className="space-y-1">
                <label
                  className="text-[11px] font-medium block"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Thinking Budget
                </label>
                <input
                  type="number"
                  min={AI_PARAM_LIMITS.MIN_THINKING_BUDGET}
                  max={AI_PARAM_LIMITS.MAX_THINKING_BUDGET}
                  step={1024}
                  placeholder={
                    providerDefaults?.thinkingBudget !== null &&
                    providerDefaults?.thinkingBudget !== undefined
                      ? `Auto (${providerDefaults.thinkingBudget})`
                      : "Auto"
                  }
                  value={thinkingBudgetDraft}
                  onChange={(e) => handleThinkingBudgetChange(e.target.value)}
                  onBlur={handleThinkingBudgetBlur}
                  className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>
            )}

            <div className="space-y-1">
              <label
                className="text-[11px] font-medium block"
                style={{ color: "var(--text-secondary)" }}
              >
                {locale === "vi"
                  ? "System Prompt riêng phiên này"
                  : "Session System Prompt"}
              </label>
              <textarea
                rows={2}
                maxLength={4000}
                value={customSystemPrompt}
                onChange={(e) => onChangeCustomSystemPrompt(e.target.value)}
                placeholder={
                  locale === "vi"
                    ? "VD: Trả lời ngắn gọn kèm ví dụ code..."
                    : "e.g. Reply concisely with examples..."
                }
                className="w-full resize-none rounded-lg border px-2 py-1.5 text-[11.5px] outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>

            <div className="flex items-center justify-between pt-0.5">
              {onSaveAsDefault ? (
                <button
                  type="button"
                  onClick={onSaveAsDefault}
                  className="text-[11px] font-medium underline cursor-pointer hover:opacity-80"
                  style={{ color: "var(--accent)" }}
                >
                  {locale === "vi" ? "Lưu làm mặc định" : "Save as default"}
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => {
                  onChangeRuntimeOptions({
                    temperature: null,
                    maxTokens: null,
                    reasoningEffort: "auto",
                    thinkingBudget: null,
                  });
                  onChangeCustomSystemPrompt("");
                }}
                className="text-[11px] underline cursor-pointer opacity-75 hover:opacity-100"
                style={{ color: "var(--text-muted)" }}
              >
                {locale === "vi" ? "Đặt lại" : "Reset"}
              </button>
            </div>
          </div>
        )}
      </div>
    </ComposerPopover>
  );
});
