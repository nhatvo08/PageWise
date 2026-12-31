"use client";

import React, { useState } from "react";
import { CheckCircle2, Code2, CornerDownRight, Sparkles, XCircle } from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { ApprovalPromptCard } from "./ApprovalPromptCard";
import { SubagentTranscriptView } from "./SubagentTranscriptView";
import type {
  ChatApprovalPromptPart,
  ChatMessagePart,
  ChatReasoningPart,
  ChatSteeringPart,
  ChatSubAgentPart,
  ChatTextPart,
  ChatToolInvocationPart,
} from "../types";

type TimelineStepItem =
  | { kind: "reasoning"; key: string; part: ChatReasoningPart }
  | { kind: "tool"; key: string; part: ChatToolInvocationPart }
  | { kind: "subagent"; key: string; part: ChatSubAgentPart }
  | { kind: "steering"; key: string; part: ChatSteeringPart }
  | { kind: "approval"; key: string; part: ChatApprovalPromptPart }
  | { kind: "note"; key: string; text: string };

export function buildTimelineState(
  parts: ChatMessagePart[],
  isStreaming: boolean,
  hasFinalAnswer: boolean,
  decisions: Record<string, "approved" | "rejected">
) {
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
    } else if (p.type === "steering") {
      timeline.push({ kind: "steering", key: `str-${p.id}`, part: p });
    } else if (p.type === "approval-prompt") {
      const status = decisions[p.id] ?? p.status;
      timeline.push({ kind: "approval", key: `apr-${p.id}`, part: { ...p, status } });
    } else if (p.type === "text" && hasAnyTool && idx < lastTextIdx && p.text.trim()) {
      timeline.push({ kind: "note", key: `n-${idx}`, text: p.text.trim() });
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
}

export function buildTimelineHeaderLabel(args: {
  items: TimelineStepItem[];
  isThinkingNow: boolean;
  hasReasoning: boolean;
  totalReasoningMs: number;
  toolCount: number;
  locale: "vi" | "en";
}): string {
  const { items, isThinkingNow, hasReasoning, totalReasoningMs, toolCount, locale } = args;
  const awaitingDecision = items.some(
    (item) => item.kind === "approval" && item.part.status === "pending"
  );
  if (awaitingDecision) {
    return translations[locale].chatApprovalPending;
  }

  const seconds = totalReasoningMs > 0 ? (totalReasoningMs / 1000).toFixed(1) : null;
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
      summaryParts.push(locale === "vi" ? "Đang xử lý bước công cụ..." : "Running steps...");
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

  return summaryParts.join(" · ") || translations[locale].chatTimeline;
}

function SubagentStepRow({ part, locale }: { part: ChatSubAgentPart; locale: "vi" | "en" }) {
  const isRunning = part.status === "running";
  const [inspectOpen, setInspectOpen] = useState(false);
  return (
    <div
      className="rounded-lg border px-2.5 py-1.5 flex items-start gap-2 text-[11.5px]"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: part.status === "error" ? "var(--danger)" : "var(--border-subtle)",
      }}
    >
      {isRunning ? (
        <span
          className="pw-thinking-dot mt-1.5 inline-block h-2 w-2 rounded-full shrink-0"
          style={{ backgroundColor: "var(--accent)" }}
        />
      ) : part.status === "error" ? (
        <XCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: "var(--danger)" }} />
      ) : (
        <Sparkles className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium truncate">{`Sub-agent: ${part.role}`}</span>
          {typeof part.durationMs === "number" && (
            <span className="font-mono text-[10px] opacity-70 shrink-0" style={{ color: "var(--text-muted)" }}>
              {(part.durationMs / 1000).toFixed(1)}s
            </span>
          )}
        </div>
        {isRunning && part.activeTool && (
          <div className="mt-0.5 text-[10.5px]" style={{ color: "var(--accent)" }}>
            {locale === "vi" ? `Đang chạy: ${part.activeTool}...` : `Running: ${part.activeTool}...`}
          </div>
        )}
        {part.toolCalls && part.toolCalls.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {part.toolCalls.map((tc, i) => (
              <span
                key={`${tc.toolName}-${i}`}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px]"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  color: tc.status === "error" ? "var(--danger)" : "var(--text-secondary)",
                }}
              >
                {tc.status === "running" ? "…" : tc.status === "error" ? "✕" : "✓"} {tc.label || tc.toolName}
              </span>
            ))}
          </div>
        )}
        {part.summary && (
          <p className="mt-0.5 text-[11px] break-words" style={{ color: "var(--text-muted)" }}>
            {part.summary}
          </p>
        )}
        <button
          type="button"
          onClick={() => setInspectOpen((v) => !v)}
          className="mt-1 text-[10px] font-medium cursor-pointer hover:underline"
          style={{ color: "var(--accent)" }}
        >
          {inspectOpen
            ? locale === "vi" ? "Ẩn chi tiết" : "Hide details"
            : translations[locale].chatSubagentInspect}
        </button>
        {inspectOpen && (
          <div className="mt-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
            <SubagentTranscriptView subagentId={part.id} locale={locale} />
          </div>
        )}
      </div>
    </div>
  );
}

function SteeringStepRow({ part, locale }: { part: ChatSteeringPart; locale: "vi" | "en" }) {
  return (
    <div
      className="rounded-lg border px-2.5 py-1.5 flex items-start gap-2 text-[11.5px]"
      style={{
        backgroundColor: "var(--accent-soft)",
        borderColor: "var(--accent)",
      }}
    >
      <CornerDownRight className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-[10.5px]" style={{ color: "var(--accent)" }}>
          {locale === "vi" ? "Chỉnh hướng giữa chừng" : "Mid-run steering"}
        </div>
        <p className="mt-0.5 text-[11.5px] break-words" style={{ color: "var(--text-primary)" }}>
          {part.text}
        </p>
      </div>
    </div>
  );
}

function ToolStepDetails({
  part,
  locale,
}: {
  part: ChatToolInvocationPart;
  locale: "vi" | "en";
}) {
  return (
    <div
      className="mt-1.5 pt-1.5 border-t space-y-1.5 text-[10.5px] font-mono"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      {part.args && Object.keys(part.args).length > 0 && (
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
            {JSON.stringify(part.args, null, 2)}
          </pre>
        </div>
      )}
      {part.outputPreview && (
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
            {part.outputPreview}
          </pre>
        </div>
      )}
    </div>
  );
}

function ToolStepRow({
  part,
  locale,
  detailOpen,
  onToggleDetail,
}: {
  part: ChatToolInvocationPart;
  locale: "vi" | "en";
  detailOpen: boolean;
  onToggleDetail: (id: string) => void;
}) {
  const hasDetails = Boolean(
    (part.args && Object.keys(part.args).length > 0) || part.outputPreview
  );

  return (
    <div
      className="rounded-lg border px-2.5 py-1.5 space-y-1"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: part.status === "error" ? "var(--danger)" : "var(--border-subtle)",
      }}
    >
      <div className="flex items-start gap-2 text-[11.5px]">
        {part.status === "running" ? (
          <span
            className="pw-thinking-dot mt-1.5 inline-block h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: "var(--accent)" }}
          />
        ) : part.status === "error" ? (
          <XCircle
            className="h-3.5 w-3.5 mt-0.5 shrink-0"
            style={{ color: "var(--danger)" }}
          />
        ) : (
          <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0 text-emerald-500" />
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium truncate" style={{ color: "var(--text-primary)" }}>
              {part.label}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {typeof part.durationMs === "number" && (
                <span
                  className="font-mono text-[10px] opacity-70"
                  style={{ color: "var(--text-muted)" }}
                >
                  {(part.durationMs / 1000).toFixed(1)}s
                </span>
              )}
              {hasDetails && (
                <button
                  type="button"
                  onClick={() => onToggleDetail(part.id)}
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

          {part.summary && (
            <p className="mt-0.5 text-[11px] break-words" style={{ color: "var(--text-muted)" }}>
              {part.summary}
            </p>
          )}
        </div>
      </div>

      {detailOpen && hasDetails && <ToolStepDetails part={part} locale={locale} />}
    </div>
  );
}

export function TimelineStepRow({
  item,
  locale,
  openToolIds,
  onToggleToolDetail,
  onResolveApproval,
}: {
  item: TimelineStepItem;
  locale: "vi" | "en";
  openToolIds: Set<string>;
  onToggleToolDetail: (id: string) => void;
  onResolveApproval: (id: string, decision: "approved" | "rejected") => void;
}) {
  if (item.kind === "reasoning") {
    return (
      <div
        className="max-h-64 overflow-y-auto pw-chat-scroll-subtle text-[12px] leading-relaxed chat-prose"
        style={{ color: "var(--text-secondary)" }}
      >
        <RichMarkdown content={item.part.text} enableRichBlocks={false} bare />
      </div>
    );
  }
  if (item.kind === "note") {
    return (
      <div className="text-[12px] italic leading-relaxed" style={{ color: "var(--text-muted)" }}>
        {item.text}
      </div>
    );
  }
  if (item.kind === "approval") {
    return (
      <ApprovalPromptCard
        part={item.part}
        locale={locale}
        onResolved={(_, decision) =>
          onResolveApproval(item.part.id, decision === "reject" ? "rejected" : "approved")
        }
      />
    );
  }
  if (item.kind === "steering") {
    return <SteeringStepRow part={item.part} locale={locale} />;
  }
  if (item.kind === "subagent") {
    return <SubagentStepRow part={item.part} locale={locale} />;
  }
  return (
    <ToolStepRow
      part={item.part}
      locale={locale}
      detailOpen={openToolIds.has(item.part.id)}
      onToggleDetail={onToggleToolDetail}
    />
  );
}
