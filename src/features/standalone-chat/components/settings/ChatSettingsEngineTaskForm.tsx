"use client";

import React from "react";
import type { AiTaskConfigOverride, AiTaskId, aiTaskRegistry } from "@/core";
import type { ProviderRow } from "@/features/settings";

type ResolvedAiTask = NonNullable<ReturnType<typeof aiTaskRegistry.get>>;

interface ChatSettingsEngineTaskFormProps {
  isVi: boolean;
  activeTask: ResolvedAiTask;
  currentOverride: AiTaskConfigOverride;
  providers: ProviderRow[];
  selectedProviderForTask?: ProviderRow;
  aiMaxRetries: number;
  patchTaskOverride: (
    taskId: AiTaskId,
    updater: (prev: AiTaskConfigOverride) => AiTaskConfigOverride,
    immediate?: boolean
  ) => void;
}

function TaskSpecificParamsGrid({
  isVi,
  activeTask,
  currentOverride,
  patchTaskOverride,
}: Pick<
  ChatSettingsEngineTaskFormProps,
  "isVi" | "activeTask" | "currentOverride" | "patchTaskOverride"
>) {
  if (!activeTask.taskParams || activeTask.taskParams.length === 0) return null;

  return (
    <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
      <div
        className="text-[11px] font-semibold uppercase tracking-wider"
        style={{ color: "var(--text-muted)" }}
      >
        {isVi ? "Tham số chuyên sâu của tác vụ" : "Task-Specific Parameters"}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {activeTask.taskParams.map((spec) => {
          const val = currentOverride.taskParams?.[spec.key] ?? spec.defaultValue;
          if (spec.type === "boolean") {
            return (
              <label
                key={spec.key}
                className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs cursor-pointer"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
              >
                <span className="font-medium">{isVi ? spec.labelVi : spec.labelEn}</span>
                <input
                  type="checkbox"
                  checked={Boolean(val)}
                  onChange={(e) =>
                    patchTaskOverride(activeTask.id, (prev) => ({
                      ...prev,
                      taskParams: {
                        ...(prev.taskParams ?? {}),
                        [spec.key]: e.target.checked,
                      },
                    }))
                  }
                  className="accent-[var(--accent)]"
                />
              </label>
            );
          }
          if (spec.type === "number") {
            return (
              <label key={spec.key} className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{isVi ? spec.labelVi : spec.labelEn}</span>
                  <span className="font-mono text-[11px]" style={{ color: "var(--accent)" }}>
                    {String(val)}
                  </span>
                </div>
                <input
                  type="number"
                  min={spec.min}
                  max={spec.max}
                  step={spec.step ?? 1}
                  value={Number(val)}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (!Number.isFinite(n)) return;
                    patchTaskOverride(activeTask.id, (prev) => ({
                      ...prev,
                      taskParams: {
                        ...(prev.taskParams ?? {}),
                        [spec.key]: n,
                      },
                    }));
                  }}
                  className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
                />
              </label>
            );
          }
          return null;
        })}
      </div>
    </div>
  );
}

export function ChatSettingsEngineTaskForm({
  isVi,
  activeTask,
  currentOverride,
  providers,
  selectedProviderForTask,
  aiMaxRetries,
  patchTaskOverride,
}: ChatSettingsEngineTaskFormProps) {
  const defaults = activeTask.recommendedDefaults;

  return (
    <div
      className="rounded-2xl border p-4 space-y-4"
      style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
    >
      <div>
        <div className="text-xs font-semibold">
          {isVi ? activeTask.labelVi : activeTask.labelEn}
        </div>
        <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
          {isVi ? activeTask.descVi : activeTask.descEn}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1 text-xs">
          <span className="font-medium block">
            {isVi ? "Provider riêng cho tác vụ" : "Task Provider Override"}
          </span>
          <select
            value={currentOverride.providerId ?? ""}
            onChange={(e) =>
              patchTaskOverride(activeTask.id, (prev) => ({
                ...prev,
                providerId: e.target.value || undefined,
                model: e.target.value ? prev.model : undefined,
              }))
            }
            className="w-full rounded-xl border px-2.5 py-2 text-xs outline-none"
            style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
          >
            <option value="">
              {isVi
                ? `Mặc định theo vai trò (${activeTask.defaultRole})`
                : `Default by role (${activeTask.defaultRole})`}
            </option>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.model})
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-medium block">
            {isVi ? "Model ID ghi đè (tùy chọn)" : "Model ID Override (optional)"}
          </span>
          <input
            type="text"
            list={`chat-engine-models-${activeTask.id}`}
            value={currentOverride.model ?? ""}
            placeholder={selectedProviderForTask?.model || (isVi ? "Theo provider" : "Follow provider")}
            onChange={(e) =>
              patchTaskOverride(
                activeTask.id,
                (prev) => ({ ...prev, model: e.target.value || undefined }),
                false
              )
            }
            className="w-full rounded-xl border px-2.5 py-2 text-xs font-mono outline-none"
            style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
          />
          {selectedProviderForTask?.models?.length ? (
            <datalist id={`chat-engine-models-${activeTask.id}`}>
              {selectedProviderForTask.models.map((m) => (
                <option key={m.id} value={m.id} />
              ))}
            </datalist>
          ) : null}
        </label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1 text-xs">
          <span className="font-medium block">Temperature</span>
          <input
            type="number"
            min={0}
            max={2}
            step={0.05}
            placeholder={String(defaults?.temperature ?? 0.4)}
            value={currentOverride.temperature ?? ""}
            onChange={(e) => {
              const raw = e.target.value.trim();
              patchTaskOverride(activeTask.id, (prev) => ({
                ...prev,
                temperature: raw ? Math.min(2, Math.max(0, Number(raw))) : undefined,
              }));
            }}
            className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
            style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
          />
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-medium block">Max Tokens</span>
          <input
            type="number"
            min={128}
            max={128000}
            step={256}
            placeholder={String(defaults?.maxTokens ?? 4096)}
            value={currentOverride.maxTokens ?? ""}
            onChange={(e) => {
              const raw = e.target.value.trim();
              patchTaskOverride(activeTask.id, (prev) => ({
                ...prev,
                maxTokens: raw ? Math.max(128, Math.min(128000, Number(raw))) : undefined,
              }));
            }}
            className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
            style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
          />
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-medium block">Timeout (s)</span>
          <input
            type="number"
            min={0}
            max={3600}
            step={5}
            placeholder={String(defaults?.timeoutSec ?? 60)}
            value={
              currentOverride.timeoutMs !== undefined && currentOverride.timeoutMs !== null
                ? Math.round(currentOverride.timeoutMs / 1000)
                : ""
            }
            onChange={(e) => {
              const raw = e.target.value.trim();
              patchTaskOverride(activeTask.id, (prev) => ({
                ...prev,
                timeoutMs:
                  raw === ""
                    ? undefined
                    : Number(raw) <= 0
                      ? 0
                      : Math.max(5, Math.min(3600, Number(raw))) * 1000,
              }));
            }}
            className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
            style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
          />
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-medium block">Max Retries</span>
          <input
            type="number"
            min={0}
            max={5}
            step={1}
            placeholder={String(aiMaxRetries)}
            value={currentOverride.maxRetries ?? ""}
            onChange={(e) => {
              const raw = e.target.value.trim();
              patchTaskOverride(activeTask.id, (prev) => ({
                ...prev,
                maxRetries: raw ? Math.max(0, Math.min(5, Math.trunc(Number(raw)))) : undefined,
              }));
            }}
            className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
            style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
          />
        </label>
      </div>

      <TaskSpecificParamsGrid
        isVi={isVi}
        activeTask={activeTask}
        currentOverride={currentOverride}
        patchTaskOverride={patchTaskOverride}
      />

      <label className="space-y-1 text-xs block">
        <span className="font-medium block">
          {isVi ? "Tiền tố System Prompt riêng cho tác vụ" : "Task System Prompt Prefix"}
        </span>
        <textarea
          rows={2}
          value={currentOverride.systemPromptPrefix ?? ""}
          onChange={(e) =>
            patchTaskOverride(
              activeTask.id,
              (prev) => ({
                ...prev,
                systemPromptPrefix: e.target.value || undefined,
              }),
              false
            )
          }
          placeholder={
            isVi
              ? "Thêm chỉ dẫn chèn đầu System Prompt cho riêng tác vụ này..."
              : "Optional instructions prepended specifically for this task..."
          }
          className="w-full rounded-xl border px-2.5 py-2 text-xs outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />
      </label>
    </div>
  );
}
