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
import { ChatSettingsEngineTaskForm } from "./ChatSettingsEngineTaskForm";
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
          <ChatSettingsEngineTaskForm
            isVi={isVi}
            activeTask={activeTask}
            currentOverride={currentOverride}
            providers={providers}
            selectedProviderForTask={selectedProviderForTask}
            aiMaxRetries={appSettings.aiMaxRetries}
            patchTaskOverride={patchTaskOverride}
          />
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
