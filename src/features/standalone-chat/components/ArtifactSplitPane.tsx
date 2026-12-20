"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Maximize2,
  Minimize2,
  Sparkles,
  StickyNote,
  X,
} from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import {
  buildSandboxedHtmlDoc,
  buildVersionedArtifacts,
  parseCsvRows,
  type CanvasArtifact,
} from "@/features/chat";
import { saveMessageToNoteVaultApi } from "../api";

function injectStandaloneErrorBridge(htmlDoc: string, artifactId: string): string {
  const bridge = `<script>(function(){var send=function(msg){try{parent.postMessage({__pwArtifactError:true,artifactId:${JSON.stringify(
    artifactId
  )},message:String(msg||"Runtime error").slice(0,400)},"*");}catch(e){}};window.addEventListener("error",function(e){send(e.message||"Script error");});window.addEventListener("unhandledrejection",function(e){send(e.reason&&e.reason.message?e.reason.message:e.reason);});var origErr=console.error;console.error=function(){send(Array.prototype.slice.call(arguments).join(" "));if(origErr)origErr.apply(console,arguments);};})();</script>`;
  if (/<\/head>/i.test(htmlDoc)) {
    return htmlDoc.replace(/<\/head>/i, `${bridge}</head>`);
  }
  return `${bridge}${htmlDoc}`;
}

interface ArtifactSplitPaneProps {
  artifacts: CanvasArtifact[];
  activeArtifactId: string | null;
  locale: "vi" | "en";
  onSelectArtifact: (id: string) => void;
  onClose: () => void;
  onAskAiFixError?: (artifact: CanvasArtifact, errorMessage: string) => void;
}

export const ArtifactSplitPane = React.memo(function ArtifactSplitPane({
  artifacts,
  activeArtifactId,
  locale,
  onSelectArtifact,
  onClose,
  onAskAiFixError,
}: ArtifactSplitPaneProps) {
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [fullscreen, setFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [runtimeErrors, setRuntimeErrors] = useState<string[]>([]);

  const versioned = useMemo(
    () => buildVersionedArtifacts(artifacts),
    [artifacts]
  );

  const active = useMemo(
    () =>
      versioned.find((a) => a.id === activeArtifactId) ??
      versioned[versioned.length - 1] ??
      null,
    [versioned, activeArtifactId]
  );

  useEffect(() => {
    setRuntimeErrors([]);
  }, [active?.id]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const data = e.data as
        | { __pwArtifactError?: boolean; artifactId?: string; message?: string }
        | undefined;
      if (
        !data?.__pwArtifactError ||
        !data.message ||
        !active ||
        data.artifactId !== active.id
      ) {
        return;
      }
      setRuntimeErrors((prev) =>
        prev.includes(data.message!) ? prev : [...prev.slice(-3), data.message!]
      );
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [active]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const srcDoc = useMemo(() => {
    if (!active) return "";
    if (active.language === "html" || active.language === "svg") {
      const base = buildSandboxedHtmlDoc({
        language: active.language,
        code: active.code,
      });
      return injectStandaloneErrorBridge(base, active.id);
    }
    return "";
  }, [active]);

  const csvRows = useMemo(
    () => (active?.language === "csv" ? parseCsvRows(active.code) : []),
    [active]
  );

  const prettyJson = useMemo(() => {
    if (!active || active.language !== "json") return "";
    try {
      return JSON.stringify(JSON.parse(active.code), null, 2);
    } catch {
      return active.code;
    }
  }, [active]);

  if (!active) return null;

  const handleCopy = () => {
    navigator.clipboard?.writeText(active.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    const ext = active.language === "code" ? active.codeLang || "txt" : active.language;
    const blob = new Blob([active.code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `artifact.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveToNote = async () => {
    const md = `\`\`\`${active.codeLang}\n${active.code}\n\`\`\``;
    const ok = await saveMessageToNoteVaultApi({
      title: active.title,
      content: md,
      tags: ["artifact", active.language],
    });
    if (ok) {
      setSavedNote(true);
      setTimeout(() => setSavedNote(false), 2000);
    }
  };

  const renderBody = () => {
    if (tab === "code" || active.language === "code") {
      return (
        <div className="h-full overflow-auto p-4">
          <RichMarkdown
            content={`\`\`\`${active.codeLang}\n${active.code}\n\`\`\``}
          />
        </div>
      );
    }
    if (active.language === "html" || active.language === "svg") {
      return (
        <iframe
          title={active.title}
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          className="h-full w-full border-0 bg-white"
        />
      );
    }
    if (active.language === "mermaid") {
      return (
        <div className="h-full overflow-auto p-4">
          <RichMarkdown content={`\`\`\`mermaid\n${active.code}\n\`\`\``} />
        </div>
      );
    }
    if (active.language === "csv" && csvRows.length > 0) {
      const [header, ...body] = csvRows;
      return (
        <div className="h-full overflow-auto p-4">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr style={{ backgroundColor: "var(--bg-secondary)" }}>
                {header.map((h, i) => (
                  <th
                    key={i}
                    className="border px-2.5 py-1.5 text-left font-semibold"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="border px-2.5 py-1.5"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    return (
      <pre
        className="h-full overflow-auto p-4 text-xs font-mono"
        style={{
          backgroundColor: "var(--bg-primary)",
          color: "var(--text-primary)",
        }}
      >
        <code>{prettyJson || active.code}</code>
      </pre>
    );
  };

  const panelContent = (
    <div
      className="flex h-full flex-col border-l"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Top Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="rounded px-1.5 py-0.5 text-[10px] font-mono font-semibold uppercase shrink-0"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            {active.codeLang}
          </span>
          {active.totalVersions > 1 && (
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-mono shrink-0"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-secondary)",
              }}
            >
              v{active.version}/{active.totalVersions}
            </span>
          )}
          {versioned.length > 1 ? (
            <select
              value={active.id}
              onChange={(e) => onSelectArtifact(e.target.value)}
              className="max-w-[190px] truncate rounded-md border px-2 py-0.5 text-xs font-medium outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {versioned.map((art, i) => (
                <option key={art.id} value={art.id}>
                  #{i + 1} · {art.title}
                  {art.totalVersions > 1 ? ` (v${art.version})` : ""}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs font-semibold truncate">
              {active.title}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {active.language !== "code" && (
            <div
              className="inline-flex rounded-lg border p-0.5"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <button
                type="button"
                onClick={() => setTab("preview")}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer"
                style={{
                  backgroundColor:
                    tab === "preview" ? "var(--accent-soft)" : "transparent",
                  color:
                    tab === "preview" ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                <Eye className="h-3 w-3" />
                <span>{locale === "vi" ? "Xem trước" : "Preview"}</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("code")}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer"
                style={{
                  backgroundColor:
                    tab === "code" ? "var(--accent-soft)" : "transparent",
                  color: tab === "code" ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                <Code2 className="h-3 w-3" />
                <span>Code</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="rounded-md p-1.5 cursor-pointer hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
            title="Copy"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="rounded-md p-1.5 cursor-pointer hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
            title={locale === "vi" ? "Tải xuống" : "Download"}
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleSaveToNote()}
            className="rounded-md p-1.5 cursor-pointer hover:opacity-80"
            style={{ color: savedNote ? "var(--accent)" : "var(--text-secondary)" }}
            title={locale === "vi" ? "Lưu vào Notes Vault" : "Save to Notes Vault"}
          >
            {savedNote ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <StickyNote className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            className="rounded-md p-1.5 cursor-pointer hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
            title={fullscreen ? "Exit Fullscreen" : "Fullscreen"}
          >
            {fullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setFullscreen(false);
              onClose();
            }}
            className="rounded-md p-1.5 cursor-pointer hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
            title={locale === "vi" ? "Đóng" : "Close"}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Runtime Error Banner */}
      {runtimeErrors.length > 0 && (
        <div
          className="flex items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px] shrink-0"
          style={{
            backgroundColor: "var(--danger-soft)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-mono">
              {runtimeErrors[runtimeErrors.length - 1]}
            </span>
          </div>
          {onAskAiFixError && (
            <button
              type="button"
              onClick={() =>
                onAskAiFixError(active, runtimeErrors.join("\n"))
              }
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer shrink-0"
              style={{
                borderColor: "var(--danger)",
                backgroundColor: "var(--bg-primary)",
                color: "var(--danger)",
              }}
            >
              <Sparkles className="h-3 w-3" />
              <span>{locale === "vi" ? "Nhờ AI sửa" : "Ask AI to fix"}</span>
            </button>
          )}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-hidden">{renderBody()}</div>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 bg-black/50 p-3 sm:p-6">
        <div className="h-full w-full overflow-hidden rounded-2xl shadow-2xl">
          {panelContent}
        </div>
      </div>
    );
  }

  return panelContent;
});
