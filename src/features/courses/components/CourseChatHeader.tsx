"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Gauge, Loader2, MessageSquarePlus, Sparkles, Terminal, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TutorMode } from "@/contracts";
import {
  forkSessionToStandaloneApi,
  HarnessControlPopover,
  type ChatProviderOption,
  type ChatRuntimeOptions,
} from "@/features/chat";
import type { ContextBudgetSnapshot } from "@/core";
import type { CourseChatSessionSummary, CourseDetail } from "../schemas";
import { CourseChatControlsPopover } from "./CourseChatControlsPopover";

interface CourseChatHeaderProps {
  course: CourseDetail;
  sessions: CourseChatSessionSummary[];
  activeSessionId: string | null;
  mode: TutorMode;
  streaming: boolean;
  providers: ChatProviderOption[];
  selectedProviderId: string;
  runtimeOptions: ChatRuntimeOptions;
  contextBudget?: ContextBudgetSnapshot;
  sandboxOpen?: boolean;
  onToggleSandbox?: () => void;
  onSelectSession: (sessionId: string) => void;
  onNewChat: () => void;
  onDeleteSession: () => void;
  onModeChange: (mode: TutorMode) => void;
  onChangeProvider: (providerId: string) => void;
  onChangeRuntime: (patch: Partial<ChatRuntimeOptions>) => void;
}

const MODES: TutorMode[] = ["standard", "socratic", "intuitive", "exam"];

export function CourseChatHeader({
  course,
  sessions,
  activeSessionId,
  mode,
  streaming,
  providers,
  selectedProviderId,
  runtimeOptions,
  contextBudget,
  sandboxOpen = false,
  onToggleSandbox,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  onModeChange,
  onChangeProvider,
  onChangeRuntime,
}: CourseChatHeaderProps) {
  const { locale, t } = useApp();
  const router = useRouter();
  const [forking, setForking] = useState(false);

  const handleForkToStandalone = async () => {
    if (!activeSessionId || forking || streaming) return;
    setForking(true);
    try {
      const res = await forkSessionToStandaloneApi({
        sourceKind: "course",
        sourceSessionId: activeSessionId,
        locale,
      });
      router.push(`/chat?session=${encodeURIComponent(res.sessionId)}`);
    } finally {
      setForking(false);
    }
  };

  return (
    <div
      className="flex items-center justify-between gap-2 border-b px-3 py-2 text-xs"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Left: Session Picker + New/Delete */}
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        <Sparkles
          className="h-3.5 w-3.5 shrink-0"
          style={{ color: "var(--accent)" }}
        />
        {sessions.length > 0 ? (
          <select
            value={activeSessionId || ""}
            disabled={streaming}
            onChange={(e) => {
              if (e.target.value) onSelectSession(e.target.value);
            }}
            aria-label={t("nbChatSessions")}
            className="min-w-0 max-w-[160px] sm:max-w-[210px] truncate rounded-lg border px-2 py-1 text-xs font-semibold outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.messageCount})
              </option>
            ))}
          </select>
        ) : (
          <span className="font-bold truncate">{t("nbChat")}</span>
        )}

        <button
          type="button"
          disabled={streaming}
          onClick={onNewChat}
          title={t("nbNewChat")}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-80 disabled:opacity-40 shrink-0"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span className="hidden 2xl:inline">{t("nbNewChat")}</span>
        </button>

        {activeSessionId && (
          <>
            <button
              type="button"
              disabled={streaming || forking}
              onClick={() => void handleForkToStandalone()}
              title={
                locale === "vi"
                  ? "Tiếp tục cuộc trò chuyện này trong Chat AI (giữ nguyên phiên gốc)"
                  : "Continue this conversation in Standalone Chat (preserves original)"
              }
              className="rounded-lg p-1 cursor-pointer opacity-70 hover:opacity-100 disabled:opacity-30 shrink-0"
              style={{ color: "var(--accent)" }}
            >
              {forking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ArrowUpRight className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              disabled={streaming}
              onClick={onDeleteSession}
              title={t("delete")}
              className="rounded-lg p-1 cursor-pointer opacity-60 hover:opacity-100 disabled:opacity-30 shrink-0"
              style={{ color: "var(--danger)" }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>

      {/* Right: Adaptive Mode + Context Meter + Unified Controls Popover */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Compact dropdown on narrow widths, inline pills on wide */}
        <select
          value={mode}
          onChange={(e) => onModeChange(e.target.value as TutorMode)}
          aria-label="Tutor mode"
          className="xl:hidden rounded-lg border px-2 py-1 text-[11px] font-medium capitalize outline-none"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent)",
          }}
        >
          {MODES.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <div
          className="hidden xl:flex items-center gap-0.5 rounded-lg p-0.5"
          style={{ backgroundColor: "var(--bg-elevated)" }}
        >
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onModeChange(m)}
              className="rounded-md px-2 py-0.5 text-[11px] font-medium capitalize cursor-pointer"
              style={{
                backgroundColor: mode === m ? "var(--accent-soft)" : "transparent",
                color: mode === m ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {m}
            </button>
          ))}
        </div>

        {contextBudget && (
          <span
            title={
              locale === "vi"
                ? `Ngữ cảnh: ~${contextBudget.totalEstimatedTokens.toLocaleString()} / ${contextBudget.contextWindow.toLocaleString()} tokens`
                : `Context: ~${contextBudget.totalEstimatedTokens.toLocaleString()} / ${contextBudget.contextWindow.toLocaleString()} tokens`
            }
            className="hidden sm:inline-flex items-center gap-1 rounded-lg border px-1.5 py-1 text-[10.5px] font-mono"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color:
                contextBudget.utilizationRatio > 0.8
                  ? "var(--danger)"
                  : "var(--text-muted)",
            }}
          >
            <Gauge className="h-3 w-3 shrink-0" />
            <span>{Math.min(100, Math.round(contextBudget.utilizationRatio * 100))}%</span>
          </span>
        )}

        <HarnessControlPopover
          compact
          runtimeOptions={runtimeOptions}
          contextBudget={contextBudget}
          locale={locale}
          onChangeRuntimeOptions={onChangeRuntime}
        />

        {onToggleSandbox && (
          <button
            type="button"
            onClick={onToggleSandbox}
            title="Sandbox"
            aria-label="Sandbox"
            aria-expanded={sandboxOpen}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: sandboxOpen ? "var(--accent-soft)" : "var(--bg-elevated)",
              borderColor: sandboxOpen ? "var(--accent)" : "var(--border-subtle)",
              color: sandboxOpen ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">Sandbox</span>
          </button>
        )}

        <CourseChatControlsPopover
          course={course}
          providers={providers}
          selectedProviderId={selectedProviderId}
          runtimeOptions={runtimeOptions}
          onChangeProvider={onChangeProvider}
          onChangeRuntime={onChangeRuntime}
        />
      </div>
    </div>
  );
}
