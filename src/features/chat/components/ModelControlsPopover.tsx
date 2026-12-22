"use client";

import React, { useEffect, useRef, useState } from "react";
import { Brain, Globe, Link2, SlidersHorizontal, Terminal } from "lucide-react";
import { AI_PARAM_LIMITS, type ReasoningEffortOption } from "@/lib/ai/provider-options";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ChatRuntimeOptions } from "../types";
import { ModelParameters } from "./ModelParameters";

export interface ProviderDefaultHints {
  temperature?: number;
  maxTokens?: number;
  reasoningEffort?: ReasoningEffortOption;
  thinkingBudget?: number | null;
}

interface ModelControlsPopoverProps {
  capabilities?: ModelCapabilities;
  runtimeOptions: ChatRuntimeOptions;
  customSystemPrompt: string;
  locale: "vi" | "en";
  variant?: "document" | "standalone";
  providerDefaults?: ProviderDefaultHints;
  onChangeRuntimeOptions: (patch: Partial<ChatRuntimeOptions>) => void;
  onChangeCustomSystemPrompt: (value: string) => void;
  onSaveAsDefault?: () => void;
}

export const ModelControlsPopover = React.memo(function ModelControlsPopover({
  capabilities,
  runtimeOptions,
  customSystemPrompt,
  locale,
  variant = "document",
  providerDefaults,
  onChangeRuntimeOptions,
  onChangeCustomSystemPrompt,
  onSaveAsDefault,
}: ModelControlsPopoverProps) {
  const [openParams, setOpenParams] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openParams) return;
    const onPointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpenParams(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenParams(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openParams]);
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

  const isWebNative = capabilities?.supportsNativeWebSearch ?? false;
  const isCodeNative = capabilities?.supportsNativeCodeExecution ?? false;
  const canReasoning = capabilities?.supportsReasoning ?? false;
  const isUrlNative = capabilities?.supportsNativeUrlContext ?? false;

  const thinkingActive =
    canReasoning && runtimeOptions.reasoningEffort !== "none";
  const hasCustomParams =
    (runtimeOptions.temperature !== null &&
      runtimeOptions.temperature !== undefined) ||
    (runtimeOptions.maxTokens !== null &&
      runtimeOptions.maxTokens !== undefined) ||
    (runtimeOptions.reasoningEffort !== undefined &&
      runtimeOptions.reasoningEffort !== "auto") ||
    (runtimeOptions.thinkingBudget !== null &&
      runtimeOptions.thinkingBudget !== undefined) ||
    Boolean(runtimeOptions.autoApproveSafeWrites) ||
    (variant === "document" &&
      (runtimeOptions.followPage === false ||
        runtimeOptions.agenticTools === false)) ||
    Boolean(customSystemPrompt.trim());

  const pillClass =
    "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";

  const activeStyle = {
    backgroundColor: "var(--accent-soft)",
    borderColor: "var(--accent)",
    color: "var(--accent)",
  };
  const idleStyle = {
    backgroundColor: "var(--bg-primary)",
    borderColor: "var(--border-subtle)",
    color: "var(--text-secondary)",
  };

  return (
    <div ref={popoverRef} className="relative">
      <div className="flex flex-wrap items-center gap-1">
        {canReasoning && (
          <button
            type="button"
            onClick={() =>
              onChangeRuntimeOptions({
                reasoningEffort:
                  runtimeOptions.reasoningEffort === "none" ? "auto" : "none",
              })
            }
            className={pillClass}
            style={thinkingActive ? activeStyle : idleStyle}
            title={
              locale === "vi"
                ? "Bật/tắt suy luận sâu (Thinking)"
                : "Toggle deep thinking / reasoning"
            }
          >
            <Brain className="h-3 w-3" />
            <span>
              {locale === "vi" ? "Suy luận" : "Think"}
              {thinkingActive &&
              runtimeOptions.reasoningEffort &&
              runtimeOptions.reasoningEffort !== "auto"
                ? ` (${runtimeOptions.reasoningEffort})`
                : ""}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            onChangeRuntimeOptions({ webSearch: !runtimeOptions.webSearch })
          }
          className={pillClass}
          style={runtimeOptions.webSearch ? activeStyle : idleStyle}
          title={
            isWebNative
              ? locale === "vi"
                ? "Tìm kiếm Web gốc (Native Web Search)"
                : "Native Web Search / Grounding"
              : locale === "vi"
                ? "Tìm kiếm Web an toàn qua PageWise (Safe Search Fallback)"
                : "Search the web safely via PageWise Safe Search fallback"
          }
        >
          <Globe className="h-3 w-3" />
          <span>Web</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onChangeRuntimeOptions({ urlContext: !runtimeOptions.urlContext })
          }
          className={pillClass}
          style={runtimeOptions.urlContext ? activeStyle : idleStyle}
          title={
            isUrlNative
              ? locale === "vi"
                ? "Đọc nội dung URL gốc (Native URL Context)"
                : "Native URL Context / Web Fetch"
              : locale === "vi"
                ? "Đọc nội dung URL an toàn qua PageWise (Safe Fetch Fallback)"
                : "Read URLs safely via PageWise Safe Fetch fallback"
          }
        >
          <Link2 className="h-3 w-3" />
          <span>URL</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onChangeRuntimeOptions({
              codeExecution: !runtimeOptions.codeExecution,
            })
          }
          className={pillClass}
          style={runtimeOptions.codeExecution ? activeStyle : idleStyle}
          title={
            isCodeNative
              ? locale === "vi"
                ? "Chạy code trực tiếp trên sandbox của model"
                : "Run code natively in model sandbox"
              : locale === "vi"
                ? "Chạy code JavaScript trong sandbox của PageWise (JS Sandbox Fallback)"
                : "Run JavaScript code in PageWise isolated sandbox fallback"
          }
        >
          <Terminal className="h-3 w-3" />
          <span>Code</span>
        </button>

        <button
          type="button"
          onClick={() => setOpenParams((v) => !v)}
          className={pillClass}
          style={openParams || hasCustomParams ? activeStyle : idleStyle}
          title={
            locale === "vi"
              ? "Chỉnh nhanh tham số model & System Prompt cho phiên chat"
              : "Quick model parameters & session System Prompt"
          }
        >
          <SlidersHorizontal className="h-3 w-3" />
          <span>{locale === "vi" ? "Tham số" : "Params"}</span>
        </button>
      </div>

      {openParams && (
        <ModelParameters {...{
          locale, setOpenParams, canReasoning, onChangeRuntimeOptions, runtimeOptions,
          activeStyle, idleStyle, providerDefaults, capabilities, maxTokensDraft,
          handleMaxTokensChange, handleMaxTokensBlur, thinkingBudgetDraft,
          handleThinkingBudgetChange, handleThinkingBudgetBlur, customSystemPrompt,
          onChangeCustomSystemPrompt, variant, onSaveAsDefault,
        }} />
      )}
    </div>
  );
});
