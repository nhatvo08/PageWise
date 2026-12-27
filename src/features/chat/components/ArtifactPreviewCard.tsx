"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Code2, Copy, Download, Eye, Maximize2, X } from "lucide-react";
import { type DetectedArtifact, buildSandboxedHtmlDoc, parseCsvRows } from "./artifact-detection";
export {
  type DetectedArtifact, type CanvasArtifact, detectCanvasArtifactsInMarkdown,
  detectArtifactsInMarkdown, buildSandboxedHtmlDoc, parseCsvRows,
} from "./artifact-detection";

function ArtifactContentBody({
  tab,
  artifact,
  srcDoc,
  csvRows,
  prettyJson,
  tall,
}: {
  tab: "preview" | "code";
  artifact: DetectedArtifact;
  srcDoc: string;
  csvRows: string[][];
  prettyJson: string;
  tall: boolean;
}) {
  if (tab === "code") {
    return (
      <pre
        className={`overflow-auto pw-chat-scroll-subtle p-3 text-[11.5px] font-mono ${tall ? "max-h-[75vh]" : "max-h-64"}`}
        style={{ backgroundColor: "var(--bg-primary)", color: "var(--text-primary)" }}
      >
        <code>{artifact.code}</code>
      </pre>
    );
  }
  if (artifact.language === "html" || artifact.language === "svg") {
    return (
      <iframe
        title={`Artifact ${artifact.language}`}
        sandbox="allow-scripts"
        srcDoc={srcDoc}
        className={`w-full border-0 bg-white ${tall ? "h-[75vh]" : "h-64"}`}
      />
    );
  }
  if (artifact.language === "csv" && csvRows.length > 0) {
    const [header, ...body] = csvRows;
    return (
      <div className={`overflow-auto pw-chat-scroll-subtle ${tall ? "max-h-[75vh]" : "max-h-64"}`}>
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr style={{ backgroundColor: "var(--bg-secondary)" }}>
              {header.map((h, i) => (
                <th
                  key={i}
                  className="border px-2 py-1 text-left font-semibold"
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
                    className="border px-2 py-1"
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
      className={`overflow-auto pw-chat-scroll-subtle p-3 text-[11.5px] font-mono ${tall ? "max-h-[75vh]" : "max-h-64"}`}
      style={{ backgroundColor: "var(--bg-primary)", color: "var(--text-primary)" }}
    >
      <code>{prettyJson}</code>
    </pre>
  );
}

function ArtifactCardHeader({
  language,
  locale,
  tab,
  copied,
  onTabChange,
  onCopy,
  onDownload,
  onExpand,
}: {
  language: DetectedArtifact["language"];
  locale: "vi" | "en";
  tab: "preview" | "code";
  copied: boolean;
  onTabChange: (next: "preview" | "code") => void;
  onCopy: () => void;
  onDownload: () => void;
  onExpand: () => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-2 border-b px-2.5 py-1.5"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center gap-1.5">
        <span
          className="rounded px-1.5 py-0.5 text-[10px] font-mono font-semibold uppercase"
          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
        >
          {language}
        </span>
        <span className="text-[11px] font-medium" style={{ color: "var(--text-primary)" }}>
          {locale === "vi" ? "Artifact tương tác" : "Interactive Artifact"}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onTabChange("preview")}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] cursor-pointer"
          style={{
            backgroundColor: tab === "preview" ? "var(--accent-soft)" : "transparent",
            color: tab === "preview" ? "var(--accent)" : "var(--text-muted)",
          }}
        >
          <Eye className="h-3 w-3" />
          <span>{locale === "vi" ? "Xem trước" : "Preview"}</span>
        </button>
        <button
          type="button"
          onClick={() => onTabChange("code")}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] cursor-pointer"
          style={{
            backgroundColor: tab === "code" ? "var(--accent-soft)" : "transparent",
            color: tab === "code" ? "var(--accent)" : "var(--text-muted)",
          }}
        >
          <Code2 className="h-3 w-3" />
          <span>Code</span>
        </button>
        <button
          type="button"
          onClick={onCopy}
          className="p-1 cursor-pointer opacity-75 hover:opacity-100"
          title="Copy"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        </button>
        <button
          type="button"
          onClick={onDownload}
          className="p-1 cursor-pointer opacity-75 hover:opacity-100"
          title={locale === "vi" ? "Tải xuống" : "Download"}
        >
          <Download className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={onExpand}
          className="p-1 cursor-pointer opacity-75 hover:opacity-100"
          title={locale === "vi" ? "Mở rộng" : "Expand"}
        >
          <Maximize2 className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

function ArtifactExpandedModal({
  language,
  locale,
  tab,
  copied,
  onTabChange,
  onCopy,
  onDownload,
  onClose,
  children,
}: {
  language: DetectedArtifact["language"];
  locale: "vi" | "en";
  tab: "preview" | "code";
  copied: boolean;
  onTabChange: (next: "preview" | "code") => void;
  onCopy: () => void;
  onDownload: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-2xl border overflow-hidden shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-2.5 gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span className="font-semibold text-sm uppercase">
            Artifact · {language}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onTabChange("preview")}
              className="rounded-md px-2 py-1 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: tab === "preview" ? "var(--accent-soft)" : "transparent",
                color: tab === "preview" ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {locale === "vi" ? "Xem" : "Preview"}
            </button>
            <button
              type="button"
              onClick={() => onTabChange("code")}
              className="rounded-md px-2 py-1 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: tab === "code" ? "var(--accent-soft)" : "transparent",
                color: tab === "code" ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {locale === "vi" ? "Mã" : "Code"}
            </button>
            <button
              type="button"
              onClick={onCopy}
              className="p-1.5 cursor-pointer opacity-75 hover:opacity-100"
              title="Copy"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onDownload}
              className="p-1.5 cursor-pointer opacity-75 hover:opacity-100"
              title={locale === "vi" ? "Tải xuống" : "Download"}
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 cursor-pointer opacity-75 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

export const ArtifactPreviewCard = React.memo(function ArtifactPreviewCard({
  artifact,
  locale = "vi",
}: {
  artifact: DetectedArtifact;
  locale?: "vi" | "en";
}) {
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  const srcDoc = useMemo(
    () =>
      artifact.language === "html" || artifact.language === "svg"
        ? buildSandboxedHtmlDoc(artifact)
        : "",
    [artifact]
  );

  const csvRows = useMemo(
    () => (artifact.language === "csv" ? parseCsvRows(artifact.code) : []),
    [artifact]
  );

  const prettyJson = useMemo(() => {
    if (artifact.language !== "json") return "";
    try {
      return JSON.stringify(JSON.parse(artifact.code), null, 2);
    } catch {
      return artifact.code;
    }
  }, [artifact]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(artifact.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    const blob = new Blob([artifact.code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pagewise-artifact.${artifact.language}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div
        className="my-2.5 rounded-xl border overflow-hidden text-xs"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-strong)",
        }}
      >
        <ArtifactCardHeader
          language={artifact.language}
          locale={locale}
          tab={tab}
          copied={copied}
          onTabChange={setTab}
          onCopy={handleCopy}
          onDownload={handleDownload}
          onExpand={() => setExpanded(true)}
        />
        <ArtifactContentBody
          tab={tab}
          artifact={artifact}
          srcDoc={srcDoc}
          csvRows={csvRows}
          prettyJson={prettyJson}
          tall={false}
        />
      </div>

      {expanded && (
        <ArtifactExpandedModal
          language={artifact.language}
          locale={locale}
          tab={tab}
          copied={copied}
          onTabChange={setTab}
          onCopy={handleCopy}
          onDownload={handleDownload}
          onClose={() => setExpanded(false)}
        >
          <ArtifactContentBody
            tab={tab}
            artifact={artifact}
            srcDoc={srcDoc}
            csvRows={csvRows}
            prettyJson={prettyJson}
            tall={true}
          />
        </ArtifactExpandedModal>
      )}
    </>
  );
});
