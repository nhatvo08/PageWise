"use client";

import React, { useEffect, useState } from "react";
import { highlightCodeAsync, highlightCodeSync } from "@/lib/highlight-loader";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Terminal,
} from "lucide-react";
import type { ChatCodeExecutionPart } from "../types";

interface CodeExecutionBlockProps {
  part: ChatCodeExecutionPart;
  locale?: "vi" | "en";
}

export const CodeExecutionBlock = React.memo(function CodeExecutionBlock({
  part,
  locale = "vi",
}: CodeExecutionBlockProps) {
  const [expanded, setExpanded] = useState(true);
  const [copied, setCopied] = useState(false);

  const lang = (part.language || "python").toLowerCase();
  const isError = part.outcome === "error" || Boolean(part.stderr);

  const [highlightedCode, setHighlightedCode] = useState<string>(() =>
    part.code ? (highlightCodeSync(part.code, lang) ?? "") : ""
  );

  useEffect(() => {
    if (!part.code) {
      setHighlightedCode("");
      return;
    }
    const syncResult = highlightCodeSync(part.code, lang);
    if (syncResult !== null) {
      setHighlightedCode(syncResult);
      return;
    }
    let cancelled = false;
    void highlightCodeAsync(part.code, lang).then((html) => {
      if (!cancelled) setHighlightedCode(html);
    });
    return () => {
      cancelled = true;
    };
  }, [part.code, lang]);

  return (
    <div
      className="my-3 rounded-2xl border overflow-hidden text-xs not-prose shadow-xs"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: isError ? "var(--danger)" : "var(--border-subtle)",
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between gap-2 px-3.5 py-2 border-b"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 font-medium cursor-pointer min-w-0"
          style={{ color: "var(--text-primary)" }}
        >
          <Terminal
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: isError ? "var(--danger)" : "var(--accent)" }}
          />
          <span className="truncate">
            {locale === "vi" ? "Code Sandbox" : "Code Sandbox"}
          </span>
          <span
            className="rounded-full px-2 py-0.5 font-mono text-[10px] uppercase shrink-0"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-muted)",
            }}
          >
            {lang}
          </span>
          {isError ? (
            <AlertTriangle
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--danger)" }}
            />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          )}
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 opacity-55 shrink-0" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 opacity-55 shrink-0" />
          )}
        </button>

        {part.code && (
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(part.code).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
            style={{ color: "var(--text-muted)" }}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-emerald-500 font-medium">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Copy</span>
              </>
            )}
          </button>
        )}
      </div>

      {expanded && (
        <div
          className="divide-y"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {part.code && (
            <pre
              className="m-0 overflow-x-auto pw-chat-scroll-subtle px-4 py-3 text-[12.5px] font-mono leading-relaxed"
              style={{
                backgroundColor: "var(--bg-primary)",
                color: "var(--text-primary)",
              }}
            >
              {highlightedCode ? (
                <code
                  className={`hljs language-${lang}`}
                  dangerouslySetInnerHTML={{ __html: highlightedCode }}
                />
              ) : (
                <code>{part.code}</code>
              )}
            </pre>
          )}

          {part.stdout && (
            <div className="px-4 py-3 space-y-1.5">
              <div
                className="text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {locale === "vi" ? "Kết quả đầu ra" : "Output"}
              </div>
              <pre
                className="m-0 overflow-x-auto pw-chat-scroll-subtle whitespace-pre-wrap text-[12.5px] font-mono leading-relaxed"
                style={{ color: "var(--text-primary)" }}
              >
                {part.stdout}
              </pre>
            </div>
          )}

          {part.stderr && (
            <div
              className="px-4 py-3 space-y-1.5"
              style={{ backgroundColor: "var(--danger-soft)" }}
            >
              <div
                className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--danger)" }}
              >
                <AlertTriangle className="h-3 w-3" />
                <span>
                  {locale === "vi" ? "Lỗi thực thi" : "Execution Error"}
                </span>
              </div>
              <pre
                className="m-0 overflow-x-auto pw-chat-scroll-subtle whitespace-pre-wrap text-[12px] font-mono leading-relaxed"
                style={{ color: "var(--danger)" }}
              >
                {part.stderr}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
