"use client";

import { translations } from "@/lib/i18n/translations";
import React, { useEffect, useMemo, useState } from "react";
import {
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Sparkles,
  Wrench,
  XCircle,
} from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { ApprovalPromptCard } from "./ApprovalPromptCard";
import type {
  ChatApprovalPromptPart,
  ChatMessagePart,
  ChatReasoningPart,
  ChatSubAgentPart,
  ChatTextPart,
  ChatToolInvocationPart,
} from "../types";

export interface AgenticTimelineProps {
  parts: ChatMessagePart[];
  isStreaming: boolean;
  hasFinalAnswer: boolean;
  locale?: "vi" | "en";
  defaultExpanded?: boolean;
}

type TimelineStepItem =
  | { kind: "reasoning"; key: string; part: ChatReasoningPart }
  | { kind: "tool"; key: string; part: ChatToolInvocationPart }
  | { kind: "subagent"; key: string; part: ChatSubAgentPart }
  | { kind: "approval"; key: string; part: ChatApprovalPromptPart }
  | { kind: "note"; key: string; text: string };

/**
 * Claude / DeepSeek-style chronological thinking & tool execution timeline.
 * Auto-expands live while reasoning/tools are active, then smoothly collapses
 * into a 1-line summary strip once the final answer begins streaming.
 */
export const AgenticTimeline = React.memo(function AgenticTimeline({
  parts,
  isStreaming,
  hasFinalAnswer,
  locale = "vi",
  defaultExpanded = false,
}: AgenticTimelineProps) {
  const [decisions, setDecisions] = useState<Record<string, "approved" | "rejected">>({});
  const { items, totalReasoningMs, toolCount, hasRunningTool, hasToolError, isThinkingNow } =
    useMemo(() => {
      const timeline: TimelineStepItem[] = [];
      let reasoningMs = 0;
      let tools = 0;
      let runningTool = false;
      let toolErr = false;

      // Identify the last text part (which is rendered as the main answer below)
      let lastTextIdx = -1;
      for (let i = parts.length - 1; i >= 0; i--) {
        if (parts[i].type === "text" && (parts[i] as ChatTextPart).text.trim()) {
          lastTextIdx = i;
          break;
        }
      }
      const hasAnyTool = parts.some((p) => p.type === "tool-invocation");

      parts.forEach((p, idx) => {
        if (p.type === "reasoning" && p.text.trim()) {
          if (typeof p.durationMs === "number" && p.durationMs > 0) {
            reasoningMs += p.durationMs;
          }
          timeline.push({ kind: "reasoning", key: `r-${idx}`, part: p });
        } else if (p.type === "tool-invocation") {
          tools += 1;
          if (p.status === "running") runningTool = true;
          if (p.status === "error") toolErr = true;
          timeline.push({ kind: "tool", key: `t-${p.id}`, part: p });
        } else if (p.type === "subagent") {
          if (p.status === "running") runningTool = true;
          if (p.status === "error") toolErr = true;
          timeline.push({ kind: "subagent", key: `sub-${p.id}`, part: p });
        } else if (p.type === "approval-prompt") {
          const status = decisions[p.id] ?? p.status;
          timeline.push({ kind: "approval", key: `apr-${p.id}`, part: { ...p, status } });
        } else if (
          p.type === "text" &&
          hasAnyTool &&
          idx < lastTextIdx &&
          p.text.trim()
        ) {
          // Intermediate narration emitted before subsequent tool calls
          timeline.push({
            kind: "note",
            key: `n-${idx}`,
            text: p.text.trim(),
          });
        }
      });

      const hasPendingApproval = parts.some(
        (p) => p.type === "approval-prompt" && p.status === "pending" && !decisions[p.id]
      );
      const lastPart = parts[parts.length - 1];
      const thinkingNow =
        hasPendingApproval ||
        (isStreaming &&
          (runningTool ||
            !hasFinalAnswer ||
            lastPart?.type === "reasoning" ||
            lastPart?.type === "tool-invocation" ||
            lastPart?.type === "subagent"));

      return {
        items: timeline,
        totalReasoningMs: reasoningMs,
        toolCount: tools,
        hasRunningTool: runningTool,
        hasToolError: toolErr,
        isThinkingNow: thinkingNow,
      };
    }, [parts, isStreaming, hasFinalAnswer, decisions]);

  const [expanded, setExpanded] = useState(
    defaultExpanded || (isStreaming && isThinkingNow)
  );
  const [userToggled, setUserToggled] = useState(false);
  const [openToolIds, setOpenToolIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (userToggled) return;
    if (defaultExpanded) {
      setExpanded(true);
      return;
    }
    if (isThinkingNow) {
      setExpanded(true);
    } else if (hasFinalAnswer || !isStreaming) {
      setExpanded(false);
    }
  }, [defaultExpanded, hasFinalAnswer, isStreaming, isThinkingNow, userToggled]);

  if (items.length === 0) return null;

  const hasReasoning = items.some((i) => i.kind === "reasoning");
  const seconds =
    totalReasoningMs > 0 ? (totalReasoningMs / 1000).toFixed(1) : null;

  const activeTool = items
    .filter((i): i is Extract<TimelineStepItem, { kind: "tool" }> => i.kind === "tool")
    .findLast((i) => i.part.status === "running");

  const summaryParts: string[] = [];
  if (isThinkingNow) {
    if (activeTool) {
      summaryParts.push(`${activeTool.part.label}...`);
    } else if (hasReasoning) {
      summaryParts.push(locale === "vi" ? "Đang suy luận..." : "Thinking...");
    } else {
      summaryParts.push(
        locale === "vi" ? "Đang xử lý bước công cụ..." : "Running steps..."
      );
    }
  } else {
    if (hasReasoning) {
      summaryParts.push(
        seconds
          ? locale === "vi"
            ? `Đã suy luận ${seconds}s`
            : `Thought for ${seconds}s`
          : locale === "vi"
            ? "Quá trình suy luận"
            : "Reasoning"
      );
    }
    if (toolCount > 0) {
      summaryParts.push(
        locale === "vi"
          ? `${toolCount} bước công cụ`
          : `${toolCount} tool step${toolCount > 1 ? "s" : ""}`
      );
    }
  }

  const awaitingDecision = items.some((item) => item.kind === "approval" && item.part.status === "pending");
  const headerLabel = awaitingDecision
    ? translations[locale].chatApprovalPending
    : summaryParts.join(" · ") || translations[locale].chatTimeline;

  const toggleToolDetail = (id: string) => {
    setOpenToolIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="mb-2.5 text-xs not-prose">
      <button
        type="button"
        onClick={() => {
          setUserToggled(true);
          setExpanded((v) => !v);
        }}
        className="group inline-flex max-w-full items-center gap-2 rounded-full border px-2.5 py-1 text-left font-medium cursor-pointer transition-colors hover:opacity-90"
        style={{
          backgroundColor: isThinkingNow
            ? "var(--accent-soft)"
            : "var(--bg-secondary)",
          borderColor: hasToolError
            ? "var(--danger)"
            : isThinkingNow
              ? "var(--accent)"
              : "var(--border-subtle)",
          color: hasToolError
            ? "var(--danger)"
            : isThinkingNow
              ? "var(--accent)"
              : "var(--text-secondary)",
        }}
      >
        {isThinkingNow || hasRunningTool ? (
          <span
            className="pw-thinking-dot inline-block h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: "var(--accent)" }}
          />
        ) : hasToolError ? (
          <XCircle className="h-3.5 w-3.5 shrink-0" />
        ) : hasReasoning ? (
          <Brain
            className="h-3.5 w-3.5 shrink-0 opacity-80"
            style={{ color: "var(--accent)" }}
          />
        ) : (
          <Wrench
            className="h-3.5 w-3.5 shrink-0 opacity-80"
            style={{ color: "var(--accent)" }}
          />
        )}
        <span className="truncate">{headerLabel}</span>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
        )}
      </button>

      {expanded && (
        <div
          className="ml-2 mt-2 border-l-2 pl-3.5 py-0.5 space-y-2.5"
          style={{ borderColor: "var(--border-strong)" }}
        >
          {items.map((item) => {
            if (item.kind === "reasoning") {
              return (
                <div
                  key={item.key}
                  className="max-h-64 overflow-y-auto pw-chat-scroll-subtle text-[12px] leading-relaxed chat-prose"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <RichMarkdown
                    content={item.part.text}
                    enableRichBlocks={false}
                    bare
                  />
                </div>
              );
            }

            if (item.kind === "note") {
              return (
                <div
                  key={item.key}
                  className="text-[12px] italic leading-relaxed"
                  style={{ color: "var(--text-muted)" }}
                >
                  {item.text}
                </div>
              );
            }

            if (item.kind === "approval") {
              return (
                <ApprovalPromptCard
                  key={item.key}
                  part={item.part}
                  locale={locale}
                  onResolved={(_, decision) => setDecisions((prev) => ({
                    ...prev, [item.part.id]: decision === "reject" ? "rejected" : "approved",
                  }))}
                />
              );
            }

            if (item.kind === "subagent") {
              const s = item.part;
              return (
                <div
                  key={item.key}
                  className="rounded-lg border px-2.5 py-1.5 flex items-start gap-2 text-[11.5px]"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor:
                      s.status === "error"
                        ? "var(--danger)"
                        : "var(--border-subtle)",
                  }}
                >
                  <Sparkles
                    className="h-3.5 w-3.5 mt-0.5 shrink-0"
                    style={{
                      color:
                        s.status === "error"
                          ? "var(--danger)"
                          : "var(--accent)",
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">
                      {locale === "vi" ? `Sub-agent: ${s.role}` : `Sub-agent: ${s.role}`}
                    </div>
                    {s.summary && (
                      <p
                        className="mt-0.5 text-[11px] break-words"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {s.summary}
                      </p>
                    )}
                  </div>
                </div>
              );
            }

            const t = item.part;
            const hasDetails = Boolean(
              (t.args && Object.keys(t.args).length > 0) || t.outputPreview
            );
            const detailOpen = openToolIds.has(t.id);

            return (
              <div
                key={item.key}
                className="rounded-lg border px-2.5 py-1.5 space-y-1"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor:
                    t.status === "error"
                      ? "var(--danger)"
                      : "var(--border-subtle)",
                }}
              >
                <div className="flex items-start gap-2 text-[11.5px]">
                  {t.status === "running" ? (
                    <span
                      className="pw-thinking-dot mt-1.5 inline-block h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  ) : t.status === "error" ? (
                    <XCircle
                      className="h-3.5 w-3.5 mt-0.5 shrink-0"
                      style={{ color: "var(--danger)" }}
                    />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0 text-emerald-500" />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-medium truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {t.label}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {typeof t.durationMs === "number" && (
                          <span
                            className="font-mono text-[10px] opacity-70"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {(t.durationMs / 1000).toFixed(1)}s
                          </span>
                        )}
                        {hasDetails && (
                          <button
                            type="button"
                            onClick={() => toggleToolDetail(t.id)}
                            className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] cursor-pointer hover:opacity-100 opacity-75"
                            style={{
                              backgroundColor: "var(--bg-secondary)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            <Code2 className="h-2.5 w-2.5" />
                            <span>
                              {detailOpen
                                ? locale === "vi"
                                  ? "Ẩn"
                                  : "Hide"
                                : locale === "vi"
                                  ? "Chi tiết"
                                  : "Details"}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {t.summary && (
                      <p
                        className="mt-0.5 text-[11px] break-words"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {t.summary}
                      </p>
                    )}
                  </div>
                </div>

                {detailOpen && hasDetails && (
                  <div
                    className="mt-1.5 pt-1.5 border-t space-y-1.5 text-[10.5px] font-mono"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {t.args && Object.keys(t.args).length > 0 && (
                      <div>
                        <div
                          className="text-[9.5px] uppercase font-sans font-semibold mb-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {locale === "vi" ? "Tham số" : "Arguments"}
                        </div>
                        <pre
                          className="max-h-32 overflow-auto pw-chat-scroll-subtle rounded p-1.5 whitespace-pre-wrap break-words"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            color: "var(--text-primary)",
                          }}
                        >
                          {JSON.stringify(t.args, null, 2)}
                        </pre>
                      </div>
                    )}
                    {t.outputPreview && (
                      <div>
                        <div
                          className="text-[9.5px] uppercase font-sans font-semibold mb-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {locale === "vi" ? "Kết quả" : "Output"}
                        </div>
                        <pre
                          className="max-h-36 overflow-auto pw-chat-scroll-subtle rounded p-1.5 whitespace-pre-wrap break-words"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {t.outputPreview}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});
