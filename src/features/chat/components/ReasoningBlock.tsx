"use client";

import React, { useEffect, useState } from "react";
import { Brain, ChevronDown, ChevronRight } from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";

interface ReasoningBlockProps {
  text: string;
  isStreaming: boolean;
  hasAnswerText: boolean;
  durationMs?: number;
  locale?: "vi" | "en";
  defaultExpanded?: boolean;
}

export const ReasoningBlock = React.memo(function ReasoningBlock({
  text,
  isStreaming,
  hasAnswerText,
  durationMs,
  locale = "vi",
  defaultExpanded = false,
}: ReasoningBlockProps) {
  const [expanded, setExpanded] = useState(
    defaultExpanded || (isStreaming && !hasAnswerText)
  );
  const [userToggled, setUserToggled] = useState(false);

  // Auto-collapse once the model transitions from thinking to answering (unless defaultExpanded)
  useEffect(() => {
    if (!userToggled && hasAnswerText && !defaultExpanded) {
      setExpanded(false);
    } else if (!userToggled && defaultExpanded) {
      setExpanded(true);
    }
  }, [defaultExpanded, hasAnswerText, userToggled]);

  const isThinkingNow = isStreaming && !hasAnswerText;
  const seconds =
    typeof durationMs === "number" && durationMs > 0
      ? (durationMs / 1000).toFixed(1)
      : null;

  const label = isThinkingNow
    ? locale === "vi"
      ? "Đang suy luận..."
      : "Thinking..."
    : seconds
      ? locale === "vi"
        ? `Đã suy luận · ${seconds}s`
        : `Thought for ${seconds}s`
      : locale === "vi"
        ? "Quá trình suy luận"
        : "Reasoning process";

  return (
    <div className="mb-2 text-xs not-prose">
      <button
        type="button"
        onClick={() => {
          setUserToggled(true);
          setExpanded((v) => !v);
        }}
        className="group inline-flex items-center gap-2 rounded-full px-2.5 py-1 -ml-2.5 text-left font-medium cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
        style={{ color: "var(--text-secondary)" }}
      >
        {isThinkingNow ? (
          <span
            className="pw-thinking-dot inline-block h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: "var(--accent)" }}
          />
        ) : (
          <Brain
            className="h-3.5 w-3.5 shrink-0 opacity-75"
            style={{ color: "var(--accent)" }}
          />
        )}
        <span className="truncate">{label}</span>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-55 group-hover:opacity-90" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-55 group-hover:opacity-90" />
        )}
      </button>

      {expanded && text && (
        <div
          className="ml-1.5 mt-1.5 border-l-2 pl-3.5 py-0.5 max-h-72 overflow-y-auto pw-chat-scroll-subtle text-[12.5px] leading-relaxed chat-prose"
          style={{
            borderColor: "var(--border-strong)",
            color: "var(--text-secondary)",
          }}
        >
          <RichMarkdown content={text} enableRichBlocks={false} bare />
        </div>
      )}
    </div>
  );
});
