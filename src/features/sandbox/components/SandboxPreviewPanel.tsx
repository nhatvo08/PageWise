"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Monitor, RefreshCw, ShieldCheck, Smartphone, Sparkles, Tablet } from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import type { SandboxFileEntry } from "../schemas";
import { buildMultiFilePreviewDoc } from "../runtimes/web-preview-bundler";

interface SandboxPreviewPanelProps {
  sessionId: string;
  locale: "vi" | "en";
  isDark: boolean;
  strictOffline: boolean;
  files: SandboxFileEntry[];
  fileContents: Record<string, string>;
  entryFile: string | null;
  previewNonce: number;
  onSelectEntry: (path: string) => void;
  onRefresh: () => void;
  onPreviewLog: (level: "preview" | "stderr", msg: string) => void;
  onAskAiFixError?: (errorMessage: string) => void;
}

type ViewportKind = "desktop" | "tablet" | "mobile";

export const SandboxPreviewPanel = React.memo(function SandboxPreviewPanel({
  sessionId,
  locale,
  isDark,
  strictOffline,
  files,
  fileContents,
  entryFile,
  previewNonce,
  onSelectEntry,
  onRefresh,
  onPreviewLog,
  onAskAiFixError,
}: SandboxPreviewPanelProps) {
  const t = translations[locale];
  const [viewport, setViewport] = useState<ViewportKind>("desktop");
  const [runtimeError, setRuntimeError] = useState<string | null>(null);

  const frame = useRef<HTMLIFrameElement>(null);
  const [previewFiles, setPreviewFiles] = useState(fileContents);
  const lastPreview = useRef({ previewNonce, entryFile });
  useEffect(() => {
    const previous = lastPreview.current;
    lastPreview.current = { previewNonce, entryFile };
    if (previous.previewNonce !== previewNonce || previous.entryFile !== entryFile) {
      setPreviewFiles(fileContents);
      return;
    }
    const timer = setTimeout(() => setPreviewFiles(fileContents), 300);
    return () => clearTimeout(timer);
  }, [fileContents, previewNonce, entryFile]);

  const webEntries = useMemo(
    () => files.filter((f) => /\.(html|htm|tsx|jsx|svg)$/i.test(f.relativePath)),
    [files]
  );

  const resolvedEntry =
    entryFile && webEntries.some((w) => w.relativePath === entryFile)
      ? entryFile
      : webEntries[0]?.relativePath ?? null;

  useEffect(() => {
    setRuntimeError(null);
  }, [resolvedEntry, previewNonce, strictOffline]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as {
        __pwSandboxPreviewEvent?: boolean;
        sessionId?: string;
        level?: string;
        message?: string;
      } | null;
      if (ev.source !== frame.current?.contentWindow || !data?.__pwSandboxPreviewEvent || data.sessionId !== sessionId) return;
      if (data.level === "error") {
        setRuntimeError(data.message || "Preview runtime error");
        onPreviewLog("stderr", `[Preview] ${data.message || "Error"}`);
      } else if (data.message) {
        onPreviewLog("preview", `[Preview ${data.level ?? "log"}] ${data.message}`);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onPreviewLog, sessionId]);

  const srcDoc = useMemo(() => {
    if (!resolvedEntry) return "";
    return buildMultiFilePreviewDoc({
      sessionId,
      entryFile: resolvedEntry,
      files: previewFiles,
      strictOffline,
      isDark,
    });
  }, [previewFiles, isDark, resolvedEntry, sessionId, strictOffline]);

  if (!resolvedEntry) {
    return (
      <div
        className="flex h-full flex-col items-center justify-center p-6 text-center text-xs"
        style={{ color: "var(--text-muted)" }}
      >
        <p>{t.sandboxNoWebEntry}</p>
      </div>
    );
  }

  const frameWidth =
    viewport === "mobile" ? "390px" : viewport === "tablet" ? "768px" : "100%";

  return (
    <div className="flex h-full flex-col">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-2.5 py-1.5 text-[11px]"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <select
            value={resolvedEntry}
            onChange={(e) => onSelectEntry(e.target.value)}
            aria-label="Preview entry file"
            className="rounded-md border px-2 py-0.5 font-mono text-[11px] outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {webEntries.map((w) => (
              <option key={w.id} value={w.relativePath}>
                {w.relativePath}
              </option>
            ))}
          </select>
          {strictOffline && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
            >
              <ShieldCheck className="h-3 w-3" />
              Strict CSP
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {(["desktop", "tablet", "mobile"] as const).map((vp) => {
            const Icon = vp === "desktop" ? Monitor : vp === "tablet" ? Tablet : Smartphone;
            return (
              <button
                key={vp}
                type="button"
                onClick={() => setViewport(vp)}
                className="rounded-md p-1 cursor-pointer"
                style={{
                  backgroundColor: viewport === vp ? "var(--accent-soft)" : "transparent",
                  color: viewport === vp ? "var(--accent)" : "var(--text-muted)",
                }}
                title={vp}
                aria-label={vp}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}
          <button
            type="button"
            onClick={onRefresh}
            className="rounded-md p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
            style={{ color: "var(--text-secondary)" }}
            title={t.sandboxRefresh}
            aria-label={t.sandboxRefresh}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {runtimeError && (
        <div
          className="flex items-center justify-between gap-2 border-b px-3 py-1.5 text-[11.5px]"
          style={{
            backgroundColor: "var(--danger-soft)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-mono">{runtimeError}</span>
          </div>
          {onAskAiFixError && (
            <button
              type="button"
              onClick={() => onAskAiFixError(runtimeError)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold cursor-pointer"
              style={{ borderColor: "var(--danger)" }}
            >
              <Sparkles className="h-3 w-3" />
              <span>{t.sandboxAskAiFix}</span>
            </button>
          )}
        </div>
      )}

      <div
        className="flex-1 min-h-0 flex justify-center overflow-auto p-1"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      >
        <iframe
          ref={frame}
          key={`${resolvedEntry}-${previewNonce}-${strictOffline ? "1" : "0"}-${isDark ? "d" : "l"}`}
          title={`Sandbox Preview: ${resolvedEntry}`}
          sandbox="allow-scripts allow-forms allow-modals"
          srcDoc={srcDoc}
          className="h-full rounded-lg border bg-white transition-all"
          style={{
            width: frameWidth,
            maxWidth: "100%",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>
    </div>
  );
});
