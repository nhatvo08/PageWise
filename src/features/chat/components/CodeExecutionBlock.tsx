"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { highlightCodeAsync, highlightCodeSync } from "@/lib/highlight-loader";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Loader2,
  Pencil,
  Play,
  Terminal,
} from "lucide-react";
import type { ChatCodeExecutionPart } from "../types";
import { runPyodidePython, type PyodideStage } from "../pyodide/pyodide-client";
import { dispatchSandboxChanged } from "@/features/sandbox";

// Deduplicates auto-execution across React StrictMode double-mounts or re-renders
const dispatchedClientToolRuns = new Set<string>();

interface CodeExecutionBlockProps {
  part: ChatCodeExecutionPart;
  locale?: "vi" | "en";
}

function useCodeExecution(part: ChatCodeExecutionPart) {
  const [editing, setEditing] = useState(false);
  const [codeDraft, setCodeDraft] = useState(part.code);
  const [runningPy, setRunningPy] = useState(false);
  const [pyStage, setPyStage] = useState<PyodideStage>("idle");
  const [pyStageDetail, setPyStageDetail] = useState("");
  const [localResult, setLocalResult] = useState<{
    outcome: "ok" | "error";
    stdout: string;
    stderr: string;
    images: Array<{ name: string; dataUrl: string }>;
  } | null>(null);
  const autoRanRef = useRef(false);

  const lang = (part.language || "python").toLowerCase();
  const isPython = lang === "python" || lang === "py";
  const effectiveStdout = localResult ? localResult.stdout : part.stdout ?? "";
  const effectiveStderr = localResult ? localResult.stderr : part.stderr ?? "";
  const effectiveImages = localResult ? localResult.images : part.images ?? [];
  const effectiveOutcome = localResult ? localResult.outcome : part.outcome;
  const isRunning = runningPy || (part.clientToolPending && !localResult);
  const isError =
    !isRunning &&
    (effectiveOutcome === "error" ||
      (effectiveOutcome !== "ok" && Boolean(effectiveStderr)));

  useEffect(() => {
    setCodeDraft(part.code);
  }, [part.code]);

  const [highlightedCode, setHighlightedCode] = useState<string>(() =>
    codeDraft ? (highlightCodeSync(codeDraft, lang) ?? "") : ""
  );

  useEffect(() => {
    if (!codeDraft) {
      setHighlightedCode("");
      return;
    }
    const syncResult = highlightCodeSync(codeDraft, lang);
    if (syncResult !== null) {
      setHighlightedCode(syncResult);
      return;
    }
    let cancelled = false;
    void highlightCodeAsync(codeDraft, lang).then((html) => {
      if (!cancelled) setHighlightedCode(html);
    });
    return () => {
      cancelled = true;
    };
  }, [codeDraft, lang]);

  const executePython = useCallback(
    async (sourceCode: string, reportToCheckpoint: boolean) => {
      if (runningPy || !sourceCode.trim()) return;
      setRunningPy(true);
      setPyStage("loading_runtime");
      setPyStageDetail("");
      setEditing(false);
      try {
        const res = await runPyodidePython({
          code: sourceCode,
          workspaceFiles: part.workspaceFiles,
          timeoutMs: 45_000,
          bootstrapTimeoutMs: 90_000,
          onStatus: (stage, detail) => {
            setPyStage(stage);
            setPyStageDetail(detail ?? "");
          },
        });
        setLocalResult({
          outcome: res.outcome,
          stdout: res.stdout,
          stderr: res.stderr,
          images: res.images,
        });
        if (reportToCheckpoint && part.runId && part.toolCallId) {
          await fetch(`/api/chat/runs/${encodeURIComponent(part.runId)}/client-tool`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              toolCallId: part.toolCallId,
              stdout: res.stdout,
              stderr: res.stderr,
              outcome: res.outcome,
              images: res.images,
              outputFiles: res.outputFiles,
              durationMs: res.durationMs,
            }),
          }).catch(() => {});
        }
        if (res.outputFiles.length > 0) {
          dispatchSandboxChanged({ reason: "inline-pyodide" });
        }
      } finally {
        setRunningPy(false);
      }
    },
    [part.runId, part.toolCallId, part.workspaceFiles, runningPy]
  );

  // Auto-run pending client Python tool requests dispatched by the server agent loop
  useEffect(() => {
    if (
      isPython &&
      part.clientToolPending &&
      !autoRanRef.current &&
      part.code.trim()
    ) {
      const dedupeKey =
        part.runId && part.toolCallId ? `${part.runId}::${part.toolCallId}` : null;
      if (dedupeKey && dispatchedClientToolRuns.has(dedupeKey)) {
        autoRanRef.current = true;
        return;
      }
      if (dedupeKey) {
        dispatchedClientToolRuns.add(dedupeKey);
        if (dispatchedClientToolRuns.size > 200) {
          const oldest = dispatchedClientToolRuns.values().next().value;
          if (oldest) dispatchedClientToolRuns.delete(oldest);
        }
      }
      autoRanRef.current = true;
      void executePython(part.code, true);
    }
  }, [executePython, isPython, part.clientToolPending, part.code, part.runId, part.toolCallId]);
  return {
    editing, setEditing, codeDraft, setCodeDraft, runningPy, pyStage, pyStageDetail, lang, isPython,
    effectiveStdout, effectiveStderr, effectiveImages, isRunning, isError, highlightedCode, executePython,
  };
}

export const CodeExecutionBlock = React.memo(function CodeExecutionBlock({
  part,
  locale = "vi",
}: CodeExecutionBlockProps) {
  const isVi = locale === "vi";
  const [expanded, setExpanded] = useState(true);
  const [copied, setCopied] = useState(false);
  const {
    editing, setEditing, codeDraft, setCodeDraft, runningPy, pyStage, pyStageDetail, lang, isPython,
    effectiveStdout, effectiveStderr, effectiveImages, isRunning, isError, highlightedCode, executePython,
  } = useCodeExecution(part);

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
            {isPython ? "Python Sandbox (Pyodide WASM)" : "Code Sandbox"}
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
          {isRunning ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
          ) : isError ? (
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

        <div className="flex items-center gap-1 shrink-0">
          {isPython && (
            <>
              <button
                type="button"
                disabled={runningPy}
                onClick={() => void executePython(codeDraft, false)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)] disabled:opacity-45"
                style={{ color: "var(--accent)" }}
                title={isVi ? "Chạy bằng Pyodide WASM trên trình duyệt" : "Run in browser Pyodide WASM"}
              >
                {runningPy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Play className="h-3 w-3" />
                )}
                <span>{isVi ? "Chạy" : "Run"}</span>
              </button>
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[10.5px] cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                style={{ color: editing ? "var(--accent)" : "var(--text-muted)" }}
                title={isVi ? "Sửa mã Python" : "Edit Python code"}
              >
                <Pencil className="h-3 w-3" />
              </button>
            </>
          )}

          {codeDraft && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(codeDraft).catch(() => {});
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
      </div>

      {expanded && (
        <div
          className="divide-y"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {editing ? (
            <textarea
              rows={Math.min(16, Math.max(4, codeDraft.split("\n").length + 1))}
              value={codeDraft}
              onChange={(e) => setCodeDraft(e.target.value)}
              className="block w-full resize-y px-4 py-3 text-[12.5px] font-mono leading-relaxed outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                color: "var(--text-primary)",
              }}
            />
          ) : (
            codeDraft && (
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
                  <code>{codeDraft}</code>
                )}
              </pre>
            )
          )}

          {isRunning && (
            <div className="px-4 py-2.5 flex items-center gap-2 text-[11.5px]" style={{ color: "var(--text-muted)" }}>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
              <span>
                {pyStage === "loading_runtime"
                  ? isVi
                    ? "Đang tải Pyodide WASM runtime..."
                    : "Loading Pyodide WASM runtime..."
                  : pyStage === "loading_packages"
                    ? isVi
                      ? `Đang nạp thư viện Python${pyStageDetail && pyStageDetail !== "imports" ? ` (${pyStageDetail})` : ""}...`
                      : `Loading Python packages${pyStageDetail && pyStageDetail !== "imports" ? ` (${pyStageDetail})` : ""}...`
                    : isVi
                      ? "Đang thực thi Python trong Pyodide WASM Worker..."
                      : "Executing Python in isolated Pyodide WASM Worker..."}
              </span>
            </div>
          )}

          {effectiveStdout && (
            <div className="px-4 py-3 space-y-1.5">
              <div
                className="text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {isVi ? "Kết quả đầu ra" : "Output"}
              </div>
              <pre
                className="m-0 overflow-x-auto pw-chat-scroll-subtle whitespace-pre-wrap text-[12.5px] font-mono leading-relaxed"
                style={{ color: "var(--text-primary)" }}
              >
                {effectiveStdout}
              </pre>
            </div>
          )}

          {effectiveImages.length > 0 && (
            <div className="px-4 py-3 space-y-2">
              <div
                className="text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {isVi ? "Biểu đồ & Hình ảnh" : "Charts & Figures"}
              </div>
              <div className="grid grid-cols-1 gap-2">
                {effectiveImages.map((img, i) => (
                  <img
                    key={`${img.name}-${i}`}
                    src={img.dataUrl}
                    alt={img.name}
                    className="max-w-full rounded-xl border bg-white"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                ))}
              </div>
            </div>
          )}

          {effectiveStderr && (
            <div
              className="px-4 py-3 space-y-1.5"
              style={{ backgroundColor: "var(--danger-soft)" }}
            >
              <div
                className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--danger)" }}
              >
                <AlertTriangle className="h-3 w-3" />
                <span>{isVi ? "Lỗi thực thi" : "Execution Error"}</span>
              </div>
              <pre
                className="m-0 overflow-x-auto pw-chat-scroll-subtle whitespace-pre-wrap text-[12px] font-mono leading-relaxed"
                style={{ color: "var(--danger)" }}
              >
                {effectiveStderr}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
