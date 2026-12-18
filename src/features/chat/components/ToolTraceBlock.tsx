"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Wrench,
  XCircle,
} from "lucide-react";
import type { ChatToolInvocationPart } from "../types";

interface ToolTraceBlockProps {
  tools: ChatToolInvocationPart[];
  locale?: "vi" | "en";
}

export const ToolTraceBlock = React.memo(function ToolTraceBlock({
  tools,
  locale = "vi",
}: ToolTraceBlockProps) {
  const [expanded, setExpanded] = useState(false);

  if (tools.length === 0) return null;

  const hasRunning = tools.some((t) => t.status === "running");
  const latest = tools[tools.length - 1];
  const headerText = hasRunning
    ? `${latest.label}...`
    : locale === "vi"
      ? `Đã dùng ${tools.length} công cụ`
      : `Used ${tools.length} tool${tools.length > 1 ? "s" : ""}`;

  return (
    <div className="mb-2 text-xs not-prose">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="group inline-flex items-center gap-2 rounded-full px-2.5 py-1 -ml-2.5 text-left font-medium cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
        style={{ color: "var(--text-secondary)" }}
      >
        {hasRunning ? (
          <span
            className="pw-thinking-dot inline-block h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: "var(--accent)" }}
          />
        ) : (
          <Wrench
            className="h-3.5 w-3.5 shrink-0 opacity-75"
            style={{ color: "var(--accent)" }}
          />
        )}
        <span className="truncate">{headerText}</span>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-55 group-hover:opacity-90" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-55 group-hover:opacity-90" />
        )}
      </button>

      {expanded && (
        <div
          className="ml-1.5 mt-1.5 border-l-2 pl-3.5 py-0.5 space-y-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {tools.map((t) => (
            <div key={t.id} className="flex items-start gap-2 text-[11.5px]">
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
                <CheckCircle2
                  className="h-3.5 w-3.5 mt-0.5 shrink-0 text-emerald-500"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className="font-medium truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {t.label}
                  </span>
                  {typeof t.durationMs === "number" && (
                    <span
                      className="font-mono text-[10px] shrink-0 opacity-65"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {(t.durationMs / 1000).toFixed(1)}s
                    </span>
                  )}
                </div>
                {t.summary && (
                  <p
                    className="mt-0.5 text-[11px] truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {t.summary}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
