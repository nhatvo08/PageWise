"use client";

import React, { useEffect, useRef, useState } from "react";
import { Brain, Globe, Link2, SlidersHorizontal, Terminal } from "lucide-react";
import type { ReasoningEffortOption } from "@/lib/ai/provider-options";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ChatRuntimeOptions } from "../types";
import { useNumericParamDrafts } from "../hooks/useNumericParamDrafts";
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

type CapabilityToolKind = "web" | "url" | "code";

const CAPABILITY_TOOLTIPS: Record<
  CapabilityToolKind,
  { native: Record<"vi" | "en", string>; fallback: Record<"vi" | "en", string> }
> = {
  web: {
    native: {
      vi: "Tìm kiếm Web gốc (Native Web Search)",
      en: "Native Web Search / Grounding",
    },
    fallback: {
      vi: "Tìm kiếm Web an toàn qua PageWise (Safe Search Fallback)",
      en: "Search the web safely via PageWise Safe Search fallback",
    },
  },
  url: {
    native: {
      vi: "Đọc nội dung URL gốc (Native URL Context)",
      en: "Native URL Context / Web Fetch",
    },
    fallback: {
      vi: "Đọc nội dung URL an toàn qua PageWise (Safe Fetch Fallback)",
      en: "Read URLs safely via PageWise Safe Fetch fallback",
    },
  },
  code: {
    native: {
      vi: "Chạy code trực tiếp trên sandbox của model",
      en: "Run code natively in model sandbox",
    },
    fallback: {
      vi: "Chạy code JavaScript trong sandbox của PageWise (JS Sandbox Fallback)",
      en: "Run JavaScript code in PageWise isolated sandbox fallback",
    },
  },
};

const PILL_CLASS =
  "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";

const ACTIVE_STYLE = {
  backgroundColor: "var(--accent-soft)",
  borderColor: "var(--accent)",
  color: "var(--accent)",
};

const IDLE_STYLE = {
  backgroundColor: "var(--bg-primary)",
  borderColor: "var(--border-subtle)",
  color: "var(--text-secondary)",
};

function hasCustomRuntimeParams(
  runtimeOptions: ChatRuntimeOptions,
  variant: "document" | "standalone",
  customSystemPrompt: string
): boolean {
  if (runtimeOptions.temperature !== null && runtimeOptions.temperature !== undefined) return true;
  if (runtimeOptions.maxTokens !== null && runtimeOptions.maxTokens !== undefined) return true;
  if (runtimeOptions.reasoningEffort !== undefined && runtimeOptions.reasoningEffort !== "auto") {
    return true;
  }
  if (runtimeOptions.thinkingBudget !== null && runtimeOptions.thinkingBudget !== undefined) {
    return true;
  }
  if (runtimeOptions.autoApproveSafeWrites) return true;
  if (
    variant === "document" &&
    (runtimeOptions.followPage === false || runtimeOptions.agenticTools === false)
  ) {
    return true;
  }
  return Boolean(customSystemPrompt.trim());
}

function getThinkingButtonLabel(
  locale: "vi" | "en",
  thinkingActive: boolean,
  effort: ReasoningEffortOption | undefined
): string {
  const base = locale === "vi" ? "Suy luận" : "Think";
  if (thinkingActive && effort && effort !== "auto") {
    return `${base} (${effort})`;
  }
  return base;
}

function getCapabilityTooltip(
  kind: CapabilityToolKind,
  isNative: boolean,
  locale: "vi" | "en"
): string {
  return CAPABILITY_TOOLTIPS[kind][isNative ? "native" : "fallback"][locale];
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

  const {
    maxTokensDraft,
    handleMaxTokensChange,
    handleMaxTokensBlur,
    thinkingBudgetDraft,
    handleThinkingBudgetChange,
    handleThinkingBudgetBlur,
  } = useNumericParamDrafts(runtimeOptions, onChangeRuntimeOptions);

  const isWebNative = capabilities?.supportsNativeWebSearch ?? false;
  const isCodeNative = capabilities?.supportsNativeCodeExecution ?? false;
  const canReasoning = capabilities?.supportsReasoning ?? false;
  const isUrlNative = capabilities?.supportsNativeUrlContext ?? false;

  const thinkingActive = canReasoning && runtimeOptions.reasoningEffort !== "none";
  const hasCustomParams = hasCustomRuntimeParams(runtimeOptions, variant, customSystemPrompt);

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
            className={PILL_CLASS}
            style={thinkingActive ? ACTIVE_STYLE : IDLE_STYLE}
            title={
              locale === "vi"
                ? "Bật/tắt suy luận sâu (Thinking)"
                : "Toggle deep thinking / reasoning"
            }
          >
            <Brain className="h-3 w-3" />
            <span>
              {getThinkingButtonLabel(locale, thinkingActive, runtimeOptions.reasoningEffort)}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onChangeRuntimeOptions({ webSearch: !runtimeOptions.webSearch })}
          className={PILL_CLASS}
          style={runtimeOptions.webSearch ? ACTIVE_STYLE : IDLE_STYLE}
          title={getCapabilityTooltip("web", isWebNative, locale)}
        >
          <Globe className="h-3 w-3" />
          <span>Web</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeRuntimeOptions({ urlContext: !runtimeOptions.urlContext })}
          className={PILL_CLASS}
          style={runtimeOptions.urlContext ? ACTIVE_STYLE : IDLE_STYLE}
          title={getCapabilityTooltip("url", isUrlNative, locale)}
        >
          <Link2 className="h-3 w-3" />
          <span>URL</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onChangeRuntimeOptions({ codeExecution: !runtimeOptions.codeExecution })
          }
          className={PILL_CLASS}
          style={runtimeOptions.codeExecution ? ACTIVE_STYLE : IDLE_STYLE}
          title={getCapabilityTooltip("code", isCodeNative, locale)}
        >
          <Terminal className="h-3 w-3" />
          <span>Code</span>
        </button>

        <button
          type="button"
          onClick={() => setOpenParams((v) => !v)}
          className={PILL_CLASS}
          style={openParams || hasCustomParams ? ACTIVE_STYLE : IDLE_STYLE}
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
        <ModelParameters
          {...{
            locale,
            setOpenParams,
            canReasoning,
            onChangeRuntimeOptions,
            runtimeOptions,
            activeStyle: ACTIVE_STYLE,
            idleStyle: IDLE_STYLE,
            providerDefaults,
            capabilities,
            maxTokensDraft,
            handleMaxTokensChange,
            handleMaxTokensBlur,
            thinkingBudgetDraft,
            handleThinkingBudgetChange,
            handleThinkingBudgetBlur,
            customSystemPrompt,
            onChangeCustomSystemPrompt,
            variant,
            onSaveAsDefault,
          }}
        />
      )}
    </div>
  );
});
