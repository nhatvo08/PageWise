"use client";

import React, { useMemo, useState } from "react";
import { RotateCcw, Zap } from "lucide-react";
import { aiTaskRegistry, type AiTaskConfigOverride, type AiTaskId } from "@/core";
import {
  ensureBuiltinAiTasksRegistered,
  type AppSettingsValues,
  type ProviderRow,
} from "@/features/settings";
import { ChatSettingsEngineFallbackCard } from "./ChatSettingsEngineFallbackCard";
import { ExternalSettingsLinkBar } from "./ExternalSettingsLinkBar";

ensureBuiltinAiTasksRegistered();

const CHAT_ENGINE_TASK_IDS: readonly AiTaskId[] = [
  "standaloneChat",
  "chatSubagent",
  "chatCompaction",
  "chatFollowups",
];

interface ChatSettingsEngineTabProps {
  locale: "vi" | "en";
  providers: ProviderRow[];
  appSettings: AppSettingsValues;
  activeSessionId?: string | null;
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
  onNavigateExternal?: () => void;
}

export function ChatSettingsEngineTab({
  locale,
  providers,
  appSettings,
  activeSessionId,
  onUpdateSettings,
  onNavigateExternal,
}: ChatSettingsEngineTabProps) {
  const isVi = locale === "vi";
  const [selectedTaskId, setSelectedTaskId] = useState<AiTaskId>("standaloneChat");

  const tasks = useMemo(
    () =>
      CHAT_ENGINE_TASK_IDS.map((id) => aiTaskRegistry.get(id)).filter(
        (d): d is NonNullable<typeof d> => Boolean(d)
      ),
    []
  );

  const activeTask =
    tasks.find((t) => t.id === selectedTaskId) ?? tasks[0] ?? null;
  const currentOverride: AiTaskConfigOverride =
    (activeTask ? appSettings.aiTaskRouting[activeTask.id] : undefined) ?? {};

  const patchTaskOverride = (
    taskId: AiTaskId,
    updater: (prev: AiTaskConfigOverride) => AiTaskConfigOverride,
    immediate = true
  ) => {
    const prev = appSettings.aiTaskRouting[taskId] ?? {};
    const nextEntry = updater({ ...prev });
    const cleaned = Object.fromEntries(
      Object.entries(nextEntry).filter(([, v]) => {
        if (v === undefined || v === null || v === "") return false;
        if (typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 0) {
          return false;
        }
        return true;
      })
    ) as AiTaskConfigOverride;
    const nextMap = { ...appSettings.aiTaskRouting };
    if (Object.keys(cleaned).length === 0) {
      delete nextMap[taskId];
    } else {
      nextMap[taskId] = cleaned;
    }
    onUpdateSettings({ aiTaskRouting: nextMap }, { immediate });
  };

  const resetTaskOverride = (taskId: AiTaskId) => {
    const nextMap = { ...appSettings.aiTaskRouting };
    delete nextMap[taskId];
    onUpdateSettings({ aiTaskRouting: nextMap }, { immediate: true });
  };

  const selectedProviderForTask = useMemo(
    () =>
      currentOverride.providerId
        ? providers.find((p) => p.id === currentOverride.providerId)
        : undefined,
    [currentOverride.providerId, providers]
  );

  const defaults = activeTask?.recommendedDefaults;

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div
            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            <Zap className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span>{isVi ? "Tinh chỉnh sâu từng tác vụ AI Chat" : "Per-Task Chat AI Engine Tuning"}</span>
          </div>
          {activeTask && Object.keys(currentOverride).length > 0 && (
            <button
              type="button"
              onClick={() => resetTaskOverride(activeTask.id)}
              className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer hover:underline"
              style={{ color: "var(--danger)" }}
            >
              <RotateCcw className="h-3 w-3" />
              <span>{isVi ? "Khôi phục mặc định tác vụ" : "Reset task override"}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {tasks.map((task) => {
            const active = task.id === activeTask?.id;
            const hasOverride = Boolean(appSettings.aiTaskRouting[task.id]);
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => setSelectedTaskId(task.id)}
                className="rounded-2xl border px-3 py-2.5 text-left cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="text-xs font-semibold truncate"
                    style={{ color: active ? "var(--accent)" : "var(--text-primary)" }}
                  >
                    {isVi ? task.labelVi : task.labelEn}
                  </span>
                  {hasOverride && (
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: "var(--accent)" }}
                      title={isVi ? "Đã tùy chỉnh" : "Customized"}
                    />
                  )}
                </div>
                <div className="mt-0.5 text-[10px] font-mono truncate" style={{ color: "var(--text-muted)" }}>
                  {task.id} · {task.defaultRole}
                </div>
              </button>
            );
          })}
        </div>

        {activeTask && (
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
                  placeholder={String(appSettings.aiMaxRetries)}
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

            {activeTask.taskParams && activeTask.taskParams.length > 0 && (
              <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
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
            )}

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
        )}
      </section>

      <ChatSettingsEngineFallbackCard
        isVi={isVi}
        providers={providers}
        appSettings={appSettings}
        onUpdateSettings={onUpdateSettings}
      />

      <ExternalSettingsLinkBar
        locale={locale}
        activeSessionId={activeSessionId}
        currentChatTab="engine"
        onNavigate={onNavigateExternal}
        links={[
          { tab: "ai-routing", labelVi: "Mở toàn bộ AI Task Studio", labelEn: "Full AI Task Studio" },
          { tab: "ai", labelVi: "Nhà cung cấp & Vai trò", labelEn: "Providers & Roles" },
        ]}
      />
    </div>
  );
}
