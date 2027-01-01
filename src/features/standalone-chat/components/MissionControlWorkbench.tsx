"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Bot,
  ClipboardList,
  Layers,
  RefreshCw,
  RotateCcw,
  Terminal,
  X,
} from "lucide-react";
import type {
  MissionControlTabId,
  SubagentRunRecord,
  TurnCheckpointSummary,
} from "@/core";
import {
  InteractivePlanCard,
  SubagentTranscriptView,
  TaskPlanCard,
  type ChatInteractivePlanPart,
  type ChatTaskPlanPart,
} from "@/features/chat";
import { translations } from "@/lib/i18n/translations";
import type { StandaloneMessageItem } from "../types";
import { MissionControlTraceTab } from "./MissionControlTraceTab";

export interface MissionControlWorkbenchProps {
  activeTab: MissionControlTabId;
  onSelectTab: (tab: MissionControlTabId) => void;
  onClose: () => void;
  sessionId: string | null;
  projectId: string | null;
  contextWindow?: number | null;
  locale: "vi" | "en";
  messages: StandaloneMessageItem[];
  checkpoints: TurnCheckpointSummary[];
  onRequestRewind: (checkpointId: string) => void;
  artifactsPaneNode: React.ReactNode;
  sandboxPaneNode: React.ReactNode;
  artifactsCount: number;
  sandboxFileCount: number;
}

function MissionChangesTab({
  isVi,
  checkpoints,
  onRequestRewind,
}: {
  isVi: boolean;
  checkpoints: TurnCheckpointSummary[];
  onRequestRewind: (checkpointId: string) => void;
}) {
  return (
    <div className="p-3.5 space-y-2.5 overflow-y-auto pw-chat-scroll h-full text-xs">
      {checkpoints.length === 0 ? (
        <p className="text-center py-8" style={{ color: "var(--text-muted)" }}>
          {isVi
            ? "Chưa có mốc trạng thái (Turn Checkpoint) nào được chụp trong phiên này."
            : "No turn checkpoints captured in this session yet."}
        </p>
      ) : (
        checkpoints.map((cp) => (
          <div
            key={cp.id}
            className="rounded-xl border p-3 space-y-2"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                {new Date(cp.createdAt).toLocaleTimeString()}
              </span>
              <button
                type="button"
                onClick={() => onRequestRewind(cp.id)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                style={{ backgroundColor: "var(--accent)", color: "#fff" }}
              >
                <RotateCcw className="h-3 w-3" />
                <span>Rewind</span>
              </button>
            </div>
            {cp.touchedTargets.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {cp.touchedTargets.map((target) => (
                  <span
                    key={target}
                    className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {target}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

function MissionSubagentsTab({
  title,
  isVi,
  locale,
  sessionId,
  projectId,
  subagents,
  selectedSubId,
  onSelectSubId,
  onReload,
}: {
  title: string;
  isVi: boolean;
  locale: "vi" | "en";
  sessionId: string | null;
  projectId: string | null;
  subagents: SubagentRunRecord[];
  selectedSubId: string | null;
  onSelectSubId: (id: string) => void;
  onReload: () => void;
}) {
  return (
    <div className="p-3.5 space-y-3 overflow-y-auto pw-chat-scroll h-full text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold">
          {title} ({subagents.length})
        </span>
        <button
          type="button"
          onClick={onReload}
          className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>
      {subagents.length === 0 ? (
        <p className="text-center py-8" style={{ color: "var(--text-muted)" }}>
          {isVi
            ? "Chưa có Sub-agent nào chạy trong phiên này."
            : "No sub-agents have run in this session yet."}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {subagents.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSubId(s.id)}
                className="rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer"
                style={{
                  backgroundColor:
                    selectedSubId === s.id ? "var(--accent-soft)" : "var(--bg-secondary)",
                  borderColor:
                    selectedSubId === s.id ? "var(--accent)" : "var(--border-subtle)",
                  color: selectedSubId === s.id ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                {s.role} ({s.agentType})
              </button>
            ))}
          </div>
          {selectedSubId && (
            <SubagentTranscriptView
              subagentId={selectedSubId}
              sessionId={sessionId}
              projectId={projectId}
              locale={locale}
              onApplied={onReload}
            />
          )}
        </>
      )}
    </div>
  );
}

export function MissionControlWorkbench({
  activeTab,
  onSelectTab,
  onClose,
  sessionId,
  projectId,
  contextWindow,
  locale,
  messages,
  checkpoints,
  onRequestRewind,
  artifactsPaneNode,
  sandboxPaneNode,
  artifactsCount,
  sandboxFileCount,
}: MissionControlWorkbenchProps) {
  const t = translations[locale];
  const isVi = locale === "vi";
  const [subagents, setSubagents] = useState<SubagentRunRecord[]>([]);
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);

  const loadSubagents = useCallback(async () => {
    if (!sessionId) {
      setSubagents([]);
      return;
    }
    try {
      const res = await fetch(
        `/api/chat/subagents?sessionId=${encodeURIComponent(sessionId)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as { runs?: SubagentRunRecord[] };
        if (Array.isArray(data.runs)) {
          setSubagents(data.runs);
          if (!selectedSubId && data.runs[0]) setSelectedSubId(data.runs[0].id);
        }
      }
    } catch {
      // non-fatal
    }
  }, [selectedSubId, sessionId]);

  useEffect(() => {
    if (activeTab === "subagents") {
      void loadSubagents();
    }
  }, [activeTab, loadSubagents]);

  // Extract latest plans across assistant messages
  const planParts: Array<ChatTaskPlanPart | ChatInteractivePlanPart> = [];
  for (const m of messages) {
    if (m.role !== "assistant" || !m.parts) continue;
    for (const p of m.parts) {
      if (p.type === "task-plan" || p.type === "plan-proposal") {
        planParts.push(p);
      }
    }
  }

  const tabs: Array<{
    id: MissionControlTabId;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: "plan", label: t.chatMissionTabPlan, icon: <ClipboardList className="h-3.5 w-3.5" />, badge: planParts.length || undefined },
    { id: "changes", label: t.chatMissionTabChanges, icon: <RotateCcw className="h-3.5 w-3.5" />, badge: checkpoints.length || undefined },
    { id: "subagents", label: t.chatMissionTabSubagents, icon: <Bot className="h-3.5 w-3.5" />, badge: subagents.length || undefined },
    { id: "trace", label: t.chatMissionTabTrace, icon: <Activity className="h-3.5 w-3.5" /> },
    { id: "artifacts", label: "Artifacts", icon: <Layers className="h-3.5 w-3.5" />, badge: artifactsCount || undefined },
    { id: "sandbox", label: "Sandbox", icon: <Terminal className="h-3.5 w-3.5" />, badge: sandboxFileCount || undefined },
  ];

  return (
    <div
      className="flex h-full flex-col border-l"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Unified Mission Control Tab Header */}
      <div
        className="flex items-center justify-between gap-1 border-b px-2 py-1.5 shrink-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-0.5 overflow-x-auto pw-chat-scroll-subtle">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className="rounded-full px-1 text-[9.5px] font-mono"
                    style={{
                      backgroundColor: active ? "var(--accent)" : "var(--bg-secondary)",
                      color: active ? "#fff" : "var(--text-muted)",
                    }}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          title={isVi ? "Đóng Mission Control" : "Close Mission Control"}
          className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-secondary)] shrink-0"
          style={{ color: "var(--text-secondary)" }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {activeTab === "artifacts" ? (
          artifactsPaneNode
        ) : activeTab === "sandbox" ? (
          sandboxPaneNode
        ) : activeTab === "trace" ? (
          <MissionControlTraceTab
            sessionId={sessionId}
            contextWindow={contextWindow}
            locale={locale}
          />
        ) : activeTab === "plan" ? (
          <div className="p-3.5 space-y-3 overflow-y-auto pw-chat-scroll h-full">
            {planParts.length === 0 ? (
              <p className="text-xs text-center py-8" style={{ color: "var(--text-muted)" }}>
                {isVi
                  ? "Chưa có kế hoạch nào trong phiên này. Chuyển sang chế độ Plan hoặc dùng /goal để tạo kế hoạch tương tác."
                  : "No plans in this session yet. Switch to Plan mode or use /goal to generate an interactive plan."}
              </p>
            ) : (
              [...planParts].reverse().map((p) =>
                p.type === "plan-proposal" ? (
                  <InteractivePlanCard key={p.id} part={p} locale={locale} />
                ) : (
                  <TaskPlanCard key={p.id} part={p} />
                )
              )
            )}
          </div>
        ) : activeTab === "changes" ? (
          <MissionChangesTab
            isVi={isVi}
            checkpoints={checkpoints}
            onRequestRewind={onRequestRewind}
          />
        ) : (
          <MissionSubagentsTab
            title={t.chatMissionTabSubagents}
            isVi={isVi}
            locale={locale}
            sessionId={sessionId}
            projectId={projectId}
            subagents={subagents}
            selectedSubId={selectedSubId}
            onSelectSubId={setSelectedSubId}
            onReload={() => void loadSubagents()}
          />
        )}
      </div>
    </div>
  );
}
