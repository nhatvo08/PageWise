"use client";

import React, { useEffect, useRef, useState } from "react";
import { CornerDownLeft, Loader2, Send, Square } from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import { sanitizeRichHtml } from "@/lib/security/client-sanitize";
import type { SandboxConsoleEntry } from "../hooks/useSandboxWorkspaceHelpers";

interface SandboxConsoleTabProps {
  locale: "vi" | "en";
  consoleLogs: SandboxConsoleEntry[];
  richHtmlBlocks: string[];
  running: boolean;
  runningLabel: string;
  canInterrupt: boolean;
  stdinPrompt: string | null;
  onInterrupt: () => void;
  onSubmitStdin: (value: string) => void;
  onAppendLog: (level: SandboxConsoleEntry["level"], text: string, runtime?: string) => void;
  onRunRepl: (kind: "python" | "javascript", code: string) => void;
}

export const SandboxConsoleTab = React.memo(function SandboxConsoleTab({
  locale,
  consoleLogs,
  richHtmlBlocks,
  running,
  runningLabel,
  canInterrupt,
  stdinPrompt,
  onInterrupt,
  onSubmitStdin,
  onAppendLog,
  onRunRepl,
}: SandboxConsoleTabProps) {
  const t = translations[locale];
  const [replLang, setReplLang] = useState<"python" | "javascript">("python");
  const [replInput, setReplInput] = useState("");
  const [replHistory, setReplHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [stdinVal, setStdinVal] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [consoleLogs, richHtmlBlocks, stdinPrompt, running]);

  const handleSubmitRepl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replInput.trim();
    if (!trimmed || running) return;
    setReplHistory((prev) => [trimmed, ...prev.slice(0, 49)]);
    setHistoryIdx(-1);
    onAppendLog("info", `${replLang === "python" ? ">>>" : ">"} ${trimmed}`, replLang);
    onRunRepl(replLang, trimmed);
    setReplInput("");
  };

  const handleReplKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp" && replHistory.length > 0) {
      e.preventDefault();
      const next = Math.min(replHistory.length - 1, historyIdx + 1);
      setHistoryIdx(next);
      setReplInput(replHistory[next]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIdx <= 0) {
        setHistoryIdx(-1);
        setReplInput("");
      } else {
        const next = historyIdx - 1;
        setHistoryIdx(next);
        setReplInput(replHistory[next]);
      }
    }
  };

  const handleStdinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitStdin(stdinVal);
    setStdinVal("");
  };

  return (
    <div className="flex h-full flex-col">
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto pw-chat-scroll-subtle p-2.5 font-mono text-[12px] space-y-1"
      >
        {consoleLogs.length === 0 && richHtmlBlocks.length === 0 ? (
          <div className="text-[11.5px] py-4 text-center" style={{ color: "var(--text-muted)" }}>
            {t.sandboxConsoleEmpty}
          </div>
        ) : (
          <>
            {consoleLogs.map((entry) => (
              <pre
                key={entry.id}
                className="m-0 whitespace-pre-wrap break-words leading-relaxed"
                style={{
                  color:
                    entry.level === "stderr"
                      ? "var(--danger)"
                      : entry.level === "info"
                        ? "var(--accent)"
                        : "var(--text-primary)",
                }}
              >
                {entry.text}
              </pre>
            ))}
            {richHtmlBlocks.map((html, i) => (
              <div
                key={`rich-${i}`}
                className="my-2 overflow-x-auto rounded-lg border p-2 text-[11px] font-sans"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
                dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(html) }}
              />
            ))}
          </>
        )}

        {running && (
          <div className="flex items-center justify-between gap-2 pt-1 text-[11px]" style={{ color: "var(--text-muted)" }}>
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="h-3 w-3 animate-spin text-[var(--accent)]" />
              <span>{runningLabel}</span>
            </span>
            {canInterrupt && (
              <button
                type="button"
                onClick={onInterrupt}
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-sans font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--danger-soft)",
                  borderColor: "var(--danger)",
                  color: "var(--danger)",
                }}
              >
                <Square className="h-2.5 w-2.5 fill-current" />
                <span>{locale === "vi" ? "Dừng (Ctrl+C)" : "Stop (Ctrl+C)"}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {stdinPrompt !== null && (
        <form
          onSubmit={handleStdinSubmit}
          className="flex items-center gap-2 border-t px-2.5 py-1.5"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
          }}
        >
          <span className="font-mono text-[11px] font-semibold shrink-0" style={{ color: "var(--accent)" }}>
            input(): {stdinPrompt || (locale === "vi" ? "Nhập dữ liệu..." : "Enter input...")}
          </span>
          <input
            autoFocus
            type="text"
            value={stdinVal}
            onChange={(e) => setStdinVal(e.target.value)}
            placeholder={locale === "vi" ? "Nhập giá trị và nhấn Enter..." : "Type value and press Enter..."}
            className="flex-1 rounded-md border px-2 py-1 font-mono text-[12px] outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--accent)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer"
            style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
          >
            <CornerDownLeft className="h-3 w-3" />
            <span>Enter</span>
          </button>
        </form>
      )}

      <form
        onSubmit={handleSubmitRepl}
        className="flex items-center gap-1.5 border-t px-2 py-1.5 shrink-0"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      >
        <select
          value={replLang}
          onChange={(e) => setReplLang(e.target.value as "python" | "javascript")}
          aria-label="REPL language"
          className="rounded-md border px-1.5 py-1 font-mono text-[11px] outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <option value="python">py &gt;&gt;&gt;</option>
          <option value="javascript">js &gt;</option>
        </select>
        <input
          type="text"
          value={replInput}
          onChange={(e) => setReplInput(e.target.value)}
          onKeyDown={handleReplKeyDown}
          placeholder={t.sandboxReplPlaceholder}
          className="flex-1 bg-transparent font-mono text-[12px] outline-none"
          style={{ color: "var(--text-primary)" }}
        />
        <button
          type="submit"
          disabled={running || !replInput.trim()}
          className="rounded-md p-1.5 cursor-pointer disabled:opacity-40"
          style={{ color: "var(--accent)" }}
          title="Run expression"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
});
