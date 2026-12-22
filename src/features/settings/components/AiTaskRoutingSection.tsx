"use client";

import React from "react";
import { ArrowDown, ArrowUp, GitBranch, Plus, RotateCcw, Trash2 } from "lucide-react";
import {
  AI_TASK_CATALOG,
  type AiTaskId,
  type AiTaskRoutingEntry,
} from "../ai-routing-types";
import type { AppSettingsValues, ProviderRow, SaveIndicatorState } from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";

export interface AiTaskRoutingSectionProps {
  locale: "vi" | "en";
  providers: ProviderRow[];
  appSettings: AppSettingsValues;
  saveStatus: SaveIndicatorState;
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

export function AiTaskRoutingSection({
  locale,
  providers,
  appSettings,
  saveStatus,
  onUpdate,
}: AiTaskRoutingSectionProps) {
  const isVi = locale === "vi";
  const routing = appSettings.aiTaskRouting;
  const fallbackChain = appSettings.aiFallbackChain;

  const updateTask = (
    taskId: AiTaskId,
    patch: Partial<AiTaskRoutingEntry>,
    immediate = false
  ) => {
    const current = routing[taskId] ?? {};
    const merged: AiTaskRoutingEntry = { ...current, ...patch };
    const clean: AiTaskRoutingEntry = {};
    if (merged.providerId?.trim()) clean.providerId = merged.providerId.trim();
    if (merged.model?.trim()) clean.model = merged.model.trim();
    if (typeof merged.temperature === "number" && Number.isFinite(merged.temperature)) {
      clean.temperature = merged.temperature;
    }
    if (typeof merged.maxTokens === "number" && Number.isFinite(merged.maxTokens)) {
      clean.maxTokens = merged.maxTokens;
    }
    const next = { ...routing };
    if (Object.keys(clean).length === 0) {
      delete next[taskId];
    } else {
      next[taskId] = clean;
    }
    onUpdate({ aiTaskRouting: next }, { immediate });
  };

  const resetTask = (taskId: AiTaskId) => {
    const next = { ...routing };
    delete next[taskId];
    onUpdate({ aiTaskRouting: next }, { immediate: true });
  };

  const addFallback = (providerId: string) => {
    if (!providerId || fallbackChain.includes(providerId)) return;
    onUpdate({ aiFallbackChain: [...fallbackChain, providerId] }, { immediate: true });
  };

  const moveFallback = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= fallbackChain.length) return;
    const next = [...fallbackChain];
    [next[index], next[target]] = [next[target], next[index]];
    onUpdate({ aiFallbackChain: next }, { immediate: true });
  };

  const removeFallback = (providerId: string) => {
    onUpdate(
      { aiFallbackChain: fallbackChain.filter((id) => id !== providerId) },
      { immediate: true }
    );
  };

  const availableForFallback = providers.filter(
    (p) => !fallbackChain.includes(p.id)
  );

  return (
    <div className="space-y-5">
      {/* Retry / Timeout & Fallback Chain */}
      <section
        className="rounded-xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <GitBranch
              className="h-4 w-4 mt-0.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <div>
              <h2 className="text-sm font-semibold">
                {isVi ? "Chuỗi Fallback & Độ tin cậy" : "Fallback Chain & Reliability"}
              </h2>
              <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                {isVi
                  ? "Khi provider chính lỗi hoặc quá hạn mức, hệ thống sẽ thử lần lượt các provider dự phòng bên dưới."
                  : "When the primary provider fails or rate-limits, requests fall through this ordered backup chain."}
              </p>
            </div>
          </div>
          <SaveStatusBadge status={saveStatus} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Số lần thử lại tối đa (Retries)" : "Max retries before fallback"}
            </span>
            <input
              type="number"
              min={0}
              max={5}
              value={appSettings.aiMaxRetries}
              onChange={(e) =>
                onUpdate({
                  aiMaxRetries: Math.max(0, Math.min(5, Math.trunc(Number(e.target.value) || 0))),
                })
              }
              className="w-full rounded-lg border px-3 py-1.5 text-xs font-mono outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Timeout yêu cầu mặc định (giây)" : "Default request timeout (s)"}
            </span>
            <input
              type="number"
              min={10}
              max={300}
              step={5}
              value={appSettings.aiRequestTimeoutSec}
              onChange={(e) =>
                onUpdate({
                  aiRequestTimeoutSec: Math.max(
                    10,
                    Math.min(300, Math.trunc(Number(e.target.value) || 60))
                  ),
                })
              }
              className="w-full rounded-lg border px-3 py-1.5 text-xs font-mono outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </label>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold">
              {isVi
                ? `Thứ tự Fallback (${fallbackChain.length})`
                : `Fallback order (${fallbackChain.length})`}
            </span>
            {availableForFallback.length > 0 && (
              <div className="flex items-center gap-1.5">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      addFallback(e.target.value);
                      e.target.value = "";
                    }
                  }}
                  className="rounded-lg border px-2.5 py-1 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <option value="">
                    {isVi ? "+ Thêm provider dự phòng..." : "+ Add fallback provider..."}
                  </option>
                  {availableForFallback.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.model})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {fallbackChain.length === 0 ? (
            <div
              className="rounded-lg border border-dashed px-3.5 py-3 text-xs flex items-center gap-2"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>
                {isVi
                  ? "Chưa có provider dự phòng nào. Thêm ít nhất 1 provider để tự động failover."
                  : "No fallback providers configured yet. Add one above for automatic failover."}
              </span>
            </div>
          ) : (
            <div className="space-y-1.5">
              {fallbackChain.map((id, idx) => {
                const prov = providers.find((p) => p.id === id);
                return (
                  <div
                    key={id}
                    className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        #{idx + 1}
                      </span>
                      <span className="font-medium truncate">
                        {prov ? `${prov.name} (${prov.model})` : `${id} (missing)`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveFallback(idx, -1)}
                        className="rounded p-1 cursor-pointer disabled:opacity-30 hover:bg-[var(--bg-secondary)]"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === fallbackChain.length - 1}
                        onClick={() => moveFallback(idx, 1)}
                        className="rounded p-1 cursor-pointer disabled:opacity-30 hover:bg-[var(--bg-secondary)]"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFallback(id)}
                        className="rounded p-1 cursor-pointer hover:bg-[var(--danger-soft)]"
                        style={{ color: "var(--danger)" }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Per-Task Routing Matrix */}
      <section
        className="rounded-xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div>
          <h2 className="text-sm font-semibold">
            {isVi ? "Ma trận định tuyến theo tác vụ (12 tác vụ)" : "Per-Task AI Routing Matrix (12 tasks)"}
          </h2>
          <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
            {isVi
              ? "Để trống để tự kế thừa vai trò gốc (Chat / Fast / Vision). Có thể ghi đè model, temperature hoặc maxTokens riêng cho từng tác vụ."
              : "Leave fields blank to inherit the core role default (Chat / Fast / Vision). Override model, temperature, or maxTokens per task."}
          </p>
        </div>

        <div className="space-y-2">
          {AI_TASK_CATALOG.map((task) => {
            const entry = routing[task.id] ?? {};
            const hasOverride = Object.keys(entry).length > 0;
            return (
              <div
                key={task.id}
                className="rounded-lg border p-3 space-y-2.5"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: hasOverride
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold">
                        {isVi ? task.labelVi : task.labelEn}
                      </span>
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          color: "var(--text-muted)",
                        }}
                      >
                        {task.defaultRole}
                      </span>
                    </div>
                    <p
                      className="text-[11px] mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {isVi ? task.descVi : task.descEn}
                    </p>
                  </div>
                  {hasOverride && (
                    <button
                      type="button"
                      onClick={() => resetTask(task.id)}
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] cursor-pointer hover:bg-[var(--bg-secondary)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <select
                    value={entry.providerId ?? ""}
                    onChange={(e) =>
                      updateTask(task.id, { providerId: e.target.value }, true)
                    }
                    className="rounded-lg border px-2 py-1.5 text-[11.5px] outline-none"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <option value="">
                      {isVi
                        ? `Theo vai trò (${task.defaultRole})`
                        : `Inherit (${task.defaultRole})`}
                    </option>
                    {providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  <input
                    value={entry.model ?? ""}
                    onChange={(e) => updateTask(task.id, { model: e.target.value })}
                    placeholder={isVi ? "Ghi đè model ID..." : "Model override..."}
                    className="rounded-lg border px-2.5 py-1.5 text-[11.5px] font-mono outline-none"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />

                  <input
                    type="number"
                    min={0}
                    max={2}
                    step={0.05}
                    value={entry.temperature ?? ""}
                    onChange={(e) =>
                      updateTask(task.id, {
                        temperature: e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder={isVi ? "Temperature (0–2)" : "Temp (0–2)"}
                    className="rounded-lg border px-2.5 py-1.5 text-[11.5px] font-mono outline-none"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />

                  <input
                    type="number"
                    min={128}
                    max={131072}
                    step={256}
                    value={entry.maxTokens ?? ""}
                    onChange={(e) =>
                      updateTask(task.id, {
                        maxTokens: e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder={isVi ? "Max tokens" : "Max tokens"}
                    className="rounded-lg border px-2.5 py-1.5 text-[11.5px] font-mono outline-none"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
