"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Maximize2,
  X,
} from "lucide-react";

export interface DetectedArtifact {
  id: string;
  language: "html" | "svg" | "csv" | "json";
  code: string;
}

export interface CanvasArtifact {
  id: string;
  title: string;
  language: "html" | "svg" | "mermaid" | "csv" | "json" | "code";
  codeLang: string;
  code: string;
}

export function detectCanvasArtifactsInMarkdown(
  content: string,
  idPrefix = "art"
): CanvasArtifact[] {
  const out: CanvasArtifact[] = [];
  const re = /```([a-zA-Z0-9_-]*)\s*\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = re.exec(content)) !== null) {
    const rawLang = (m[1] || "").trim().toLowerCase();
    const code = m[2].trim();
    if (!code) continue;

    if (rawLang === "html" && code.length >= 40) {
      const titleMatch = /<title>([^<]+)<\/title>/i.exec(code);
      out.push({
        id: `${idPrefix}-${idx++}`,
        title: titleMatch?.[1]?.trim() || "HTML Preview",
        language: "html",
        codeLang: "html",
        code,
      });
    } else if (rawLang === "svg" && code.includes("<svg")) {
      out.push({
        id: `${idPrefix}-${idx++}`,
        title: "SVG Graphic",
        language: "svg",
        codeLang: "svg",
        code,
      });
    } else if (rawLang === "mermaid" && code.length >= 15) {
      out.push({
        id: `${idPrefix}-${idx++}`,
        title: "Mermaid Diagram",
        language: "mermaid",
        codeLang: "mermaid",
        code,
      });
    } else if (rawLang === "csv" && code.split("\n").length >= 2) {
      out.push({
        id: `${idPrefix}-${idx++}`,
        title: "CSV Table",
        language: "csv",
        codeLang: "csv",
        code,
      });
    } else if (rawLang === "json" && code.length >= 40) {
      out.push({
        id: `${idPrefix}-${idx++}`,
        title: "JSON Data",
        language: "json",
        codeLang: "json",
        code,
      });
    } else if (
      rawLang &&
      rawLang !== "text" &&
      rawLang !== "txt" &&
      code.split("\n").length >= 12
    ) {
      out.push({
        id: `${idPrefix}-${idx++}`,
        title: `${rawLang.toUpperCase()} Snippet`,
        language: "code",
        codeLang: rawLang,
        code,
      });
    }
    if (out.length >= 8) break;
  }
  return out;
}

export function detectArtifactsInMarkdown(content: string): DetectedArtifact[] {
  const out: DetectedArtifact[] = [];
  const re = /```(html|svg|csv|json)\s*\n([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = re.exec(content)) !== null) {
    const lang = m[1].toLowerCase() as DetectedArtifact["language"];
    const code = m[2].trim();
    if (!code) continue;
    // Only promote substantial HTML/SVG/CSV/JSON blocks to interactive artifacts
    if (lang === "html" && code.length < 40) continue;
    if (lang === "svg" && !code.includes("<svg")) continue;
    if (lang === "csv" && code.split("\n").length < 2) continue;
    if (lang === "json" && code.length < 40) continue;
    out.push({ id: `art-${idx++}`, language: lang, code });
    if (out.length >= 3) break;
  }
  return out;
}

export function buildSandboxedHtmlDoc(
  artifact: Pick<DetectedArtifact, "language" | "code">
): string {
  const csp =
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;\">";
  if (artifact.language === "svg") {
    return `<!doctype html><html><head>${csp}<style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff;font-family:system-ui,sans-serif;}svg{max-width:100%;height:auto;}</style></head><body>${artifact.code}</body></html>`;
  }
  if (/<html[\s>]/i.test(artifact.code)) {
    return artifact.code.replace(/<head>/i, `<head>${csp}`);
  }
  return `<!doctype html><html><head>${csp}<style>body{margin:12px;font-family:system-ui,sans-serif;color:#111;background:#fff;}</style></head><body>${artifact.code}</body></html>`;
}

export function parseCsvRows(csv: string): string[][] {
  return csv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 50)
    .map((line) => line.split(",").map((cell) => cell.trim().replace(/^"|"$/g, "")));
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

  const handleDownload = () => {
    const blob = new Blob([artifact.code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pagewise-artifact.${artifact.language}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderBody = (tall: boolean) => {
    if (tab === "code") {
      return (
        <pre
          className={`overflow-auto p-3 text-[11.5px] font-mono ${tall ? "max-h-[75vh]" : "max-h-64"}`}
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
        <div className={`overflow-auto ${tall ? "max-h-[75vh]" : "max-h-64"}`}>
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
        className={`overflow-auto p-3 text-[11.5px] font-mono ${tall ? "max-h-[75vh]" : "max-h-64"}`}
        style={{ backgroundColor: "var(--bg-primary)", color: "var(--text-primary)" }}
      >
        <code>{prettyJson}</code>
      </pre>
    );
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
        <div
          className="flex items-center justify-between gap-2 border-b px-2.5 py-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-1.5">
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-mono font-semibold uppercase"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              {artifact.language}
            </span>
            <span
              className="text-[11px] font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              {locale === "vi" ? "Artifact tương tác" : "Interactive Artifact"}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab("preview")}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] cursor-pointer"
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
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] cursor-pointer"
              style={{
                backgroundColor:
                  tab === "code" ? "var(--accent-soft)" : "transparent",
                color: tab === "code" ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              <Code2 className="h-3 w-3" />
              <span>Code</span>
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(artifact.code).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
              className="p-1 cursor-pointer opacity-75 hover:opacity-100"
              title="Copy"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="p-1 cursor-pointer opacity-75 hover:opacity-100"
              title={locale === "vi" ? "Tải xuống" : "Download"}
            >
              <Download className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="p-1 cursor-pointer opacity-75 hover:opacity-100"
              title={locale === "vi" ? "Mở rộng" : "Expand"}
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {renderBody(false)}
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setExpanded(false)}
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
              className="flex items-center justify-between border-b px-4 py-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span className="font-semibold text-sm uppercase">
                Artifact · {artifact.language}
              </span>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="p-1 cursor-pointer opacity-75 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderBody(true)}
          </div>
        </div>
      )}
    </>
  );
});
