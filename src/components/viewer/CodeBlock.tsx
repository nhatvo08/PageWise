"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ExpandedPreviewDialog } from "@/components/shared/ExpandedPreviewDialog";
import { useOptionalApp } from "@/components/providers/AppProvider";
import { translations } from "@/lib/i18n/translations";
import { Maximize2, X, Copy, Check, WrapText, Eye, Code2, ListOrdered } from "lucide-react";
import { highlightCodeAsync, highlightCodeSync } from "@/lib/highlight-loader";

const ASCII_BOX_REGEX = /[┌┐└┘│─├┤┬┴┼╔╗╚╝║═▼▲►◄]/;

interface CodeBlockProps {
  language: string;
  code: string;
}

export const CodeBlock = React.memo(function CodeBlock({
  language,
  code,
}: CodeBlockProps) {
  const [fullscreen, setFullscreen] = useState(false);
  const labels = translations[useOptionalApp()?.locale ?? "vi"];
  const [copied, setCopied] = useState(false);
  const [wrap, setWrap] = useState(false);
  const [showSvgPreview, setShowSvgPreview] = useState(language === "svg");

  const lineCount = useMemo(() => (code ? code.split("\n").length : 0), [code]);
  const isAsciiDiagram = useMemo(
    () =>
      (!language ||
        language === "text" ||
        language === "ascii" ||
        language === "plaintext") &&
      ASCII_BOX_REGEX.test(code),
    [language, code]
  );

  const [showLineNumbers, setShowLineNumbers] = useState(
    () => !isAsciiDiagram && lineCount >= 8
  );

  const [highlightedHtml, setHighlightedHtml] = useState<string>(() => {
    if (isAsciiDiagram) return "";
    return highlightCodeSync(code, language) ?? "";
  });

  useEffect(() => {
    if (isAsciiDiagram || !code || !language || language === "text" || language === "plaintext") {
      setHighlightedHtml("");
      return;
    }
    const syncResult = highlightCodeSync(code, language);
    if (syncResult !== null) {
      setHighlightedHtml(syncResult);
      return;
    }
    let cancelled = false;
    void highlightCodeAsync(code, language).then((html) => {
      if (!cancelled) setHighlightedHtml(html);
    });
    return () => {
      cancelled = true;
    };
  }, [code, language, isAsciiDiagram]);

  // Safe sandboxed SVG preview rendered via <img> data URI (browsers never execute scripts inside <img>)
  const svgPreviewSrc = useMemo(() => {
    if (language !== "svg") return null;
    const trimmed = code.trim();
    if (!trimmed.startsWith("<svg") || !trimmed.endsWith("</svg>")) return null;
    const withXmlns = /\bxmlns=/.test(trimmed)
      ? trimmed
      : trimmed.replace(/^<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"');
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(withXmlns)}`;
  }, [language, code]);
  const isSafeSvg = Boolean(svgPreviewSrc);

  const handleCopy = () => {
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(code)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => {});
  };

  const displayLang = isAsciiDiagram
    ? "ASCII Diagram"
    : language || "text";

  const canShowLineNumbers = !isAsciiDiagram && !showSvgPreview && lineCount > 1;
  const renderLineNumbers = canShowLineNumbers && showLineNumbers && !wrap;

  const renderBlock = (expanded: boolean) => (
    <div
      data-pw-no-decorate="true"
      className={expanded
        ? "flex h-full flex-col overflow-hidden font-sans not-prose"
        : "my-4 rounded-2xl border overflow-hidden font-sans not-prose shadow-xs"}
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Sleek Code Header */}
      <div
        className="flex shrink-0 flex-wrap items-center justify-between border-b px-3.5 py-2 text-[11px]"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="font-mono font-semibold uppercase tracking-wider text-[10.5px]"
            style={{ color: "var(--text-secondary)" }}
          >
            {displayLang}
          </span>
          {lineCount > 1 && !isAsciiDiagram && (
            <span className="text-[10px] opacity-65 font-mono">
              {lineCount} {lineCount === 1 ? "line" : "lines"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {isSafeSvg && (
            <button
              type="button"
              onClick={() => setShowSvgPreview((s) => !s)}
              className="rounded-lg px-2 py-1 inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-secondary)] cursor-pointer"
            >
              {showSvgPreview ? (
                <>
                  <Code2 className="h-3.5 w-3.5" />
                  <span>Code</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>Preview</span>
                </>
              )}
            </button>
          )}

          {canShowLineNumbers && !wrap && (
            <button
              type="button"
              onClick={() => setShowLineNumbers((v) => !v)}
              className="rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-secondary)] cursor-pointer"
              style={{ color: showLineNumbers ? "var(--accent)" : undefined }}
              title="Toggle line numbers"
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </button>
          )}

          {!isAsciiDiagram && !showSvgPreview && (
            <button
              type="button"
              onClick={() => setWrap((w) => !w)}
              className="rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-secondary)] cursor-pointer"
              style={{ color: wrap ? "var(--accent)" : undefined }}
              title="Wrap lines"
            >
              <WrapText className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="rounded-lg px-2 py-1 inline-flex items-center gap-1 transition-colors hover:bg-[var(--bg-secondary)] cursor-pointer"
            title="Copy code"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-[10.5px] font-medium text-emerald-500">
                  Copied
                </span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span className="hidden sm:inline text-[10.5px]">Copy</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setFullscreen(!expanded)}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-secondary)] cursor-pointer"
            title={expanded ? labels.navCommandHintClose : labels.mapFullscreen}
            aria-label={expanded ? labels.navCommandHintClose : labels.mapFullscreen}
          >
            {expanded ? <X className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Code / Diagram Body */}
      {svgPreviewSrc && showSvgPreview ? (
        <div
          className={expanded ? "min-h-0 flex-1 p-4" : "p-5 overflow-auto flex justify-center"}
          style={{ backgroundColor: "var(--bg-elevated)" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={svgPreviewSrc}
            alt="SVG preview"
            className={expanded ? "h-full w-full object-contain" : "max-h-[420px] max-w-full object-contain"}
          />
        </div>
      ) : (
        <div className={expanded ? "flex min-h-0 flex-1 overflow-auto" : "overflow-x-auto flex"}>
          {renderLineNumbers && (
            <div
              aria-hidden="true"
              className="select-none py-3.5 pl-3.5 pr-3 text-right font-mono shrink-0"
              style={{
                color: "var(--text-muted)",
                opacity: 0.45,
                fontSize: expanded ? "15px" : "12.5px",
                lineHeight: "1.65",
              }}
            >
              {Array.from({ length: lineCount }, (_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
          )}
          <pre
            className={`m-0 flex-1 py-3.5 ${
              renderLineNumbers ? "pl-1 pr-4" : "px-4"
            } font-mono ${
              wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre"
            }`}
            style={{
              backgroundColor: "transparent",
              border: "none",
              borderRadius: 0,
              fontSize: expanded ? "15px" : isAsciiDiagram ? "12.5px" : "13px",
              lineHeight: isAsciiDiagram ? "1.3" : "1.65",
            }}
          >
            {highlightedHtml ? (
              <code
                className={`hljs language-${language}`}
                dangerouslySetInnerHTML={{ __html: highlightedHtml }}
              />
            ) : (
              <code className="hljs">{code}</code>
            )}
          </pre>
        </div>
      )}
    </div>
  );

  return (
    <>
      {renderBlock(false)}
      {fullscreen && (
        <ExpandedPreviewDialog label={displayLang} onDismiss={() => setFullscreen(false)}>
          {renderBlock(true)}
        </ExpandedPreviewDialog>
      )}
    </>
  );
});
