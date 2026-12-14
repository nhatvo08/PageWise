"use client";

import React, { useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { MermaidBlock } from "@/components/viewer/MermaidBlock";
import { CodeBlock } from "@/components/viewer/CodeBlock";

const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS = [rehypeKatex];

interface NoteMarkdownProps {
  content: string;
  onNavigate?: (unitIndex: number) => void;
  compact?: boolean;
  className?: string;
}

export const NoteMarkdown = React.memo(function NoteMarkdown({
  content,
  onNavigate,
  compact = false,
  className = "",
}: NoteMarkdownProps) {
  const transformed = useMemo(() => {
    if (!content) return "";
    return content.replace(
      /\[\[unit:(\d+)\|([^\]]+)\]\]/g,
      (_, num, label) => `[📍 ${label}](#pw-unit-${num})`
    );
  }, [content]);

  const components = useMemo(
    () => ({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      pre: ({ children }: any) => {
        const arr = React.Children.toArray(children);
        const codeEl = arr[0];
        if (
          React.isValidElement<{
            className?: string;
            children?: React.ReactNode;
          }>(codeEl)
        ) {
          const langMatch = /language-([^\s]+)/i.exec(
            codeEl.props.className || ""
          );
          const language = (langMatch?.[1] || "").toLowerCase();
          const raw = String(codeEl.props.children ?? "").replace(/\n$/, "");
          if (language === "mermaid") {
            return <MermaidBlock code={raw} />;
          }
          return <CodeBlock language={language} code={raw} />;
        }
        return <pre>{children}</pre>;
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      a: ({ href, children }: any) => {
        if (typeof href === "string" && href.startsWith("#pw-unit-")) {
          const unitNum = parseInt(href.replace("#pw-unit-", ""), 10);
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!Number.isNaN(unitNum)) onNavigate?.(unitNum);
              }}
              className="mx-0.5 inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold align-baseline cursor-pointer transition-opacity hover:opacity-80"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              {children}
            </button>
          );
        }
        return (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        );
      },
    }),
    [onNavigate]
  );

  if (!transformed.trim()) return null;

  return (
    <div
      className={`reader-prose ${
        compact ? "text-xs leading-relaxed" : "text-[13.5px] leading-relaxed"
      } ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
        components={components}
      >
        {transformed}
      </ReactMarkdown>
    </div>
  );
});
