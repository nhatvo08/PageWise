"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Brain,
  Globe,
  Link2,
  SlidersHorizontal,
  Terminal,
  X,
} from "lucide-react";
import {
  AI_PARAM_LIMITS,
  type ReasoningEffortOption,
} from "@/lib/ai/provider-options";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ChatRuntimeOptions } from "../types";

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

const EFFORT_LEVELS: ReasoningEffortOption[] = [
  "auto",
  "none",
  "minimal",
  "low",
  "medium",
  "high",
];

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
        <div
          className="absolute bottom-full left-0 right-0 mb-2 z-30 rounded-xl border p-3 shadow-xl space-y-2.5 text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
          }}
        >
          <div className="flex items-center justify-between">
            <span
              className="font-semibold text-[11.5px]"
              style={{ color: "var(--text-primary)" }}
            >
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
            <div className="space-y-1">
              <label
                className="text-[11px] font-medium block"
                style={{ color: "var(--text-secondary)" }}
              >
                {locale === "vi"
                  ? "Mức độ suy luận (Reasoning Effort)"
                  : "Reasoning Effort"}
              </label>
              <div className="flex flex-wrap gap-1">
                {EFFORT_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() =>
                      onChangeRuntimeOptions({ reasoningEffort: lvl })
                    }
                    className="rounded-md border px-2 py-0.5 text-[10.5px] capitalize cursor-pointer"
                    style={
                      (runtimeOptions.reasoningEffort ?? "auto") === lvl
                        ? activeStyle
                        : idleStyle
                    }
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label
                className="text-[11px] font-medium flex justify-between"
                style={{ color: "var(--text-secondary)" }}
              >
                <span>Temperature</span>
                <span className="font-mono">
                  {runtimeOptions.temperature !== null &&
                  runtimeOptions.temperature !== undefined
                    ? runtimeOptions.temperature.toFixed(2)
                    : providerDefaults?.temperature !== undefined
                      ? `Auto (${providerDefaults.temperature.toFixed(2)})`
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
                {locale === "vi"
                  ? `Thinking Budget (Think Tokens, 0–${AI_PARAM_LIMITS.MAX_THINKING_BUDGET.toLocaleString("en-US")})`
                  : `Thinking Budget (Think Tokens, 0–${AI_PARAM_LIMITS.MAX_THINKING_BUDGET.toLocaleString("en-US")})`}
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
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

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
                      onChange={(e) =>
                        onChangeRuntimeOptions({ followPage: e.target.checked })
                      }
                      className="accent-[var(--accent)]"
                    />
                    <span>
                      {locale === "vi" ? "Theo trang đang đọc" : "Follow active page"}
                    </span>
                  </label>
                  <label
                    className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <input
                      type="checkbox"
                      checked={runtimeOptions.agenticTools !== false}
                      onChange={(e) =>
                        onChangeRuntimeOptions({ agenticTools: e.target.checked })
                      }
                      className="accent-[var(--accent)]"
                    />
                    <span>
                      {locale === "vi" ? "Công cụ AI (Agentic Tools)" : "Agentic tools"}
                    </span>
                  </label>
                  <label
                    className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(runtimeOptions.autoPageVision)}
                      onChange={(e) =>
                        onChangeRuntimeOptions({ autoPageVision: e.target.checked })
                      }
                      className="accent-[var(--accent)]"
                    />
                    <span>
                      {locale === "vi"
                        ? "Tự động kèm ảnh trang PDF"
                        : "Auto-attach PDF page image"}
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
                  onChange={(e) =>
                    onChangeRuntimeOptions({
                      autoApproveSafeWrites: e.target.checked,
                    })
                  }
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
                  {locale === "vi"
                    ? "Lưu làm mặc định (/settings)"
                    : "Save as default (/settings)"}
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
                    autoPageVision: false,
                    followPage: true,
                    agenticTools: true,
                    autoApproveSafeWrites: false,
                  });
                  onChangeCustomSystemPrompt("");
                }}
                className="text-[10.5px] underline cursor-pointer opacity-75 hover:opacity-100"
                style={{ color: "var(--text-muted)" }}
              >
                {locale === "vi" ? "Đặt lại mặc định" : "Reset defaults"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
