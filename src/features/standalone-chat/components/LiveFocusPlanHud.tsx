"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  PanelRightOpen,
  Sparkles,
} from "lucide-react";
import { resolveExecutionMode, type MissionControlTabId } from "@/core";
import type {
  ChatInteractivePlanPart,
  ChatMessagePart,
  ChatRuntimeOptions,
  ChatSubAgentPart,
  ChatTaskPlanPart,
  ChatToolInvocationPart,
} from "@/features/chat";
import { translations } from "@/lib/i18n/translations";
import type { StandaloneMessageItem } from "../types";

export interface LiveFocusPlanHudProps {
  messages: StandaloneMessageItem[];
  streaming: boolean;
  runtimeOptions: ChatRuntimeOptions;
  checkpointCount: number;
  locale: "vi" | "en";
  missionOpen: boolean;
  onOpenMissionControl: (tab?: MissionControlTabId) => void;
}

export const LiveFocusPlanHud = React.memo(function LiveFocusPlanHud({
  messages,
  streaming,
  runtimeOptions,
  checkpointCount,
  locale,
  missionOpen,
  onOpenMissionControl,
}: LiveFocusPlanHudProps) {
  const t = translations[locale];
  const isVi = locale === "vi";
  const [stepsExpanded, setStepsExpanded] = useState(false);

  const mode = resolveExecutionMode(runtimeOptions);

  const hud = useMemo(() => {
    const lastAssistant = [...messages]
      .reverse()
      .find((m) => m.role === "assistant");
    const parts: ChatMessagePart[] = lastAssistant?.parts ?? [];

    const taskPlan = [...parts]
      .reverse()
      .find((p): p is ChatTaskPlanPart => p.type === "task-plan");
    const interactivePlan = [...parts]
      .reverse()
      .find((p): p is ChatInteractivePlanPart => p.type === "plan-proposal");
    const runningTool = [...parts]
      .reverse()
      .find(
        (p): p is ChatToolInvocationPart =>
          p.type === "tool-invocation" && p.status === "running"
      );
    const runningSubagent = [...parts]
      .reverse()
      .find(
        (p): p is ChatSubAgentPart =>
          p.type === "subagent" && p.status === "running"
      );
    const subagentCount = parts.filter((p) => p.type === "subagent").length;
    const hasPendingHitl = parts.some(
      (p) =>
        (p.type === "approval-prompt" && p.status === "pending") ||
        (p.type === "ask-question" && p.status === "pending") ||
        (p.type === "plan-proposal" && p.plan.status === "pending")
    );
    const hasToolActivity = parts.some(
      (p) =>
        p.type === "tool-invocation" ||
        p.type === "subagent" ||
        p.type === "task-plan" ||
        p.type === "plan-proposal"
    );

    const steps =
      taskPlan?.steps ??
      interactivePlan?.plan.steps.map((s) => ({
        title: s.title,
        status: s.status === "skipped" ? "done" : s.status,
      })) ??
      [];
    const doneCount = steps.filter((s) => s.status === "done").length;

    let focusText = "";
    let defaultTab: MissionControlTabId = "trace";
    if (runningSubagent) {
      focusText = isVi
        ? `Sub-agent (${runningSubagent.role}): ${runningSubagent.activeTool || "đang xử lý..."}`
        : `Sub-agent (${runningSubagent.role}): ${runningSubagent.activeTool || "working..."}`;
      defaultTab = "subagents";
    } else if (runningTool) {
      focusText = `${runningTool.label}...`;
      defaultTab = "trace";
    } else if (hasPendingHitl) {
      focusText = isVi ? "Đang chờ bạn xác nhận / trả lời" : "Awaiting your decision";
      defaultTab = interactivePlan ? "plan" : "trace";
    } else if (streaming) {
      focusText = isVi ? "Đang tổng hợp phản hồi..." : "Synthesizing response...";
    } else if (steps.length > 0) {
      focusText = taskPlan?.title || interactivePlan?.plan.title || t.chatMissionTabPlan;
      defaultTab = "plan";
    } else if (subagentCount > 0) {
      focusText = isVi
        ? `${subagentCount} Sub-agent đã chạy`
        : `${subagentCount} sub-agent run(s)`;
      defaultTab = "subagents";
    } else if (checkpointCount > 0) {
      focusText = isVi
        ? `${checkpointCount} mốc trạng thái sẵn sàng Rewind`
        : `${checkpointCount} rewind checkpoint(s) available`;
      defaultTab = "changes";
    }

    const visible =
      streaming ||
      hasPendingHitl ||
      hasToolActivity ||
      checkpointCount > 0 ||
      mode === "plan";

    return {
      visible,
      focusText: focusText || (mode === "plan" ? t.chatModePlanHint : t.chatMissionControlTitle),
      steps,
      doneCount,
      defaultTab,
    };
  }, [checkpointCount, isVi, messages, mode, streaming, t]);

  if (!hud.visible) return null;

  const pct =
    hud.steps.length > 0
      ? Math.round((hud.doneCount / hud.steps.length) * 100)
      : streaming
        ? 45
        : 100;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-1.5">
      <div
        className="rounded-2xl border px-3 py-1.5 text-[11px] backdrop-blur-xs transition-colors"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: streaming ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {streaming ? (
              <span
                className="pw-thinking-dot inline-block h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: "var(--accent)" }}
              />
            ) : (
              <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
            )}
            <span
              className="truncate font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              {hud.focusText}
            </span>
            {hud.steps.length > 0 && (
              <button
                type="button"
                onClick={() => setStepsExpanded((v) => !v)}
                className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-mono text-[10px] cursor-pointer shrink-0"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  color: "var(--text-secondary)",
                }}
              >
                <span>
                  {hud.doneCount}/{hud.steps.length}
                </span>
                {stepsExpanded ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenMissionControl(hud.defaultTab)}
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer shrink-0 transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
            style={{
              backgroundColor: missionOpen ? "var(--accent-soft)" : "var(--bg-secondary)",
              borderColor: missionOpen ? "var(--accent)" : "var(--border-subtle)",
              color: missionOpen ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            {missionOpen ? (
              <Activity className="h-3 w-3" />
            ) : (
              <PanelRightOpen className="h-3 w-3" />
            )}
            <span className="hidden sm:inline">{t.chatMissionControlTitle}</span>
          </button>
        </div>

        {hud.steps.length > 0 && (
          <div
            className="mt-1.5 h-1 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          >
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${Math.max(5, pct)}%`, backgroundColor: "var(--accent)" }}
            />
          </div>
        )}

        {stepsExpanded && hud.steps.length > 0 && (
          <div className="mt-2 pt-1.5 border-t space-y-1" style={{ borderColor: "var(--border-subtle)" }}>
            {hud.steps.map((s, idx) => (
              <div key={idx} className="flex items-center gap-1.5 text-[11px]">
                {s.status === "done" ? (
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />
                ) : s.status === "in_progress" ? (
                  <span
                    className="pw-thinking-dot inline-block h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                ) : (
                  <Circle className="h-3 w-3 shrink-0 opacity-40" />
                )}
                <span
                  className="truncate"
                  style={{
                    color: s.status === "done" ? "var(--text-muted)" : "var(--text-primary)",
                    textDecoration: s.status === "done" ? "line-through" : undefined,
                  }}
                >
                  {s.title}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
