"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Brain,
  ChevronDown,
  ChevronRight,
  Wrench,
  XCircle,
} from "lucide-react";
import type { ChatMessagePart } from "../types";
import {
  buildTimelineHeaderLabel,
  buildTimelineState,
  TimelineStepRow,
} from "./AgenticTimelineParts";

export interface AgenticTimelineProps {
  parts: ChatMessagePart[];
  isStreaming: boolean;
  hasFinalAnswer: boolean;
  locale?: "vi" | "en";
  defaultExpanded?: boolean;
}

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
    useMemo(
      () => buildTimelineState(parts, isStreaming, hasFinalAnswer, decisions),
      [parts, isStreaming, hasFinalAnswer, decisions]
    );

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
  const headerLabel = buildTimelineHeaderLabel({
    items,
    isThinkingNow,
    hasReasoning,
    totalReasoningMs,
    toolCount,
    locale,
  });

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
          backgroundColor: isThinkingNow ? "var(--accent-soft)" : "var(--bg-secondary)",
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
          {items.map((item) => (
            <TimelineStepRow
              key={item.key}
              item={item}
              locale={locale}
              openToolIds={openToolIds}
              onToggleToolDetail={toggleToolDetail}
              onResolveApproval={(id, decision) =>
                setDecisions((prev) => ({ ...prev, [id]: decision }))
              }
            />
          ))}
        </div>
      )}
    </div>
  );
});
