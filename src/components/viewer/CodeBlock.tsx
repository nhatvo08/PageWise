"use client";

import React, { useMemo, useState } from "react";
import hljs from "highlight.js/lib/common";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import { Copy, Check, WrapText, Eye, Code2 } from "lucide-react";

hljs.registerLanguage("dockerfile", dockerfile);
hljs.registerLanguage("docker", dockerfile);

const ASCII_BOX_REGEX = /[┌┐└┘│─├┤┬┴┼╔╗╚╝║═▼▲►◄]/;

interface CodeBlockProps {
  language: string;
  code: string;
}

export const CodeBlock = React.memo(function CodeBlock({
  language,
  code,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [wrap, setWrap] = useState(false);
  const [showSvgPreview, setShowSvgPreview] = useState(language === "svg");

  const isAsciiDiagram = useMemo(
    () =>
      (!language || language === "text" || language === "ascii" || language === "plaintext") &&
      ASCII_BOX_REGEX.test(code),
    [language, code]
  );

  const highlightedHtml = useMemo(() => {
    if (isAsciiDiagram) return "";
    try {
      if (language && hljs.getLanguage(language)) {
        return hljs.highlight(code, { language, ignoreIllegals: true }).value;
      }
      if (!language || language === "text" || language === "plaintext") {
        return "";
      }
      return hljs.highlightAuto(code).value;
    } catch {
      return "";
    }
  }, [code, language, isAsciiDiagram]);

  // Basic safe check for inline ```svg preview (disallows script/event handlers)
  const isSafeSvg = useMemo(() => {
    if (language !== "svg") return false;
    const trimmed = code.trim();
    if (!trimmed.startsWith("<svg")) return false;
    if (/<script|on\w+\s*=|javascript:/i.test(trimmed)) return false;
    return true;
  }, [language, code]);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const displayLang = isAsciiDiagram
    ? "ASCII Diagram"
    : language || "text";

  return (
    <div
      className="my-4 rounded-xl border overflow-hidden font-sans not-prose"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Code Toolbar */}
      <div
        className="flex items-center justify-between border-b px-3 py-1.5 text-[11px]"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <span className="font-mono font-medium uppercase tracking-wide text-[10px]">
          {displayLang}
        </span>

        <div className="flex items-center gap-1">
          {isSafeSvg && (
            <button
              type="button"
              onClick={() => setShowSvgPreview((s) => !s)}
              className="rounded px-1.5 py-0.5 inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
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

          {!isAsciiDiagram && !showSvgPreview && (
            <button
              type="button"
              onClick={() => setWrap((w) => !w)}
              className="rounded p-1 hover:opacity-80 cursor-pointer"
              style={{ color: wrap ? "var(--accent)" : undefined }}
              title="Wrap lines"
            >
              <WrapText className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="rounded px-1.5 py-0.5 inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
            title="Copy code"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-green-600" />
                <span className="text-[10px] text-green-600">Copied</span>
              </>
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Code / Diagram Body */}
      {isSafeSvg && showSvgPreview ? (
        <div
          className="p-4 overflow-auto flex justify-center"
          style={{ backgroundColor: "var(--bg-elevated)" }}
          dangerouslySetInnerHTML={{ __html: code }}
        />
      ) : (
        <pre
          className={`m-0 p-3.5 overflow-x-auto font-mono ${
            wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre"
          }`}
          style={{
            backgroundColor: "transparent",
            border: "none",
            borderRadius: 0,
            fontSize: isAsciiDiagram ? "12.5px" : "13px",
            lineHeight: isAsciiDiagram ? "1.28" : "1.6",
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
      )}
    </div>
  );
});
