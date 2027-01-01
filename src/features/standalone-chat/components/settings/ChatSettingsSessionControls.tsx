"use client";

import React from "react";
import { Brain, Layers, ShieldCheck, Zap } from "lucide-react";
import type { ExecutionMode } from "@/core";
import type { ChatRuntimeOptions } from "@/features/chat";
import type { ProviderRow } from "@/features/settings";
import type { ReasoningEffortOption } from "@/lib/ai/provider-options";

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

export function ChatSettingsSessionControls({
  isVi,
  executionMode,
  runtimeOptions,
  activeProvider,
  onSetExecutionMode,
  onChangeRuntimeOptions,
}: {
  isVi: boolean;
  executionMode: ExecutionMode;
  runtimeOptions: ChatRuntimeOptions;
  activeProvider?: ProviderRow | null;
  onSetExecutionMode: (mode: ExecutionMode) => void;
  onChangeRuntimeOptions?: (patch: Partial<ChatRuntimeOptions>) => void;
}) {
  return (
    <>
      <section className="space-y-2">
        <div
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          <Zap className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>
            {isVi
              ? "Chế độ thực thi & Tự chủ (Execution Mode)"
              : "Execution & Autonomy Mode"}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {EXECUTION_MODES.map((m) => {
            const active = executionMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={!onChangeRuntimeOptions}
                onClick={() => onSetExecutionMode(m.id)}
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

      <section className="space-y-2.5">
        <div
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          <Brain className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>
            {isVi
              ? "Tham số sinh văn bản & Suy luận cho phiên này"
              : "Per-Session Sampling & Reasoning"}
          </span>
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
    </>
  );
}
