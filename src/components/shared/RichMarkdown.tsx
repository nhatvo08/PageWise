"use client";

import React, { useMemo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { MermaidBlock } from "@/components/viewer/MermaidBlock";
import { CodeBlock } from "@/components/viewer/CodeBlock";

const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS = [rehypeKatex];

export interface RichMarkdownProps {
  content: string;
  /** Render interactive [[unit:N|Label]] buttons inside markdown */
  enableUnitLinks?: boolean;
  onNavigateUnit?: (unitIndex: number) => void;
  /** Render fenced code blocks via CodeBlock and mermaid fences via MermaidBlock */
  enableRichBlocks?: boolean;
  /** Optional className for wrapper div (omit wrapper when bare=true) */
  className?: string;
  bare?: boolean;
}

export const RichMarkdown = React.memo(function RichMarkdown({
  content,
  enableUnitLinks = false,
  onNavigateUnit,
  enableRichBlocks = true,
  className = "",
  bare = false,
}: RichMarkdownProps) {
  const transformed = useMemo(() => {
    if (!content) return "";
    if (!enableUnitLinks) return content;
    return content.replace(
      /\[\[unit:(\d+)\|([^\]]+)\]\]/g,
      (_, num, label) => `[📍 ${label}](#pw-unit-${num})`
    );
  }, [content, enableUnitLinks]);

  const components = useMemo<Components>(() => {
    const map: Components = {};

    if (enableRichBlocks) {
      map.pre = ({ children }) => {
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
      };
    }

    if (enableUnitLinks) {
      map.a = ({ href, children }) => {
        if (typeof href === "string" && href.startsWith("#pw-unit-")) {
          const unitNum = parseInt(href.replace("#pw-unit-", ""), 10);
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!Number.isNaN(unitNum)) onNavigateUnit?.(unitNum);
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
      };
    } else {
      map.a = ({ href, children }) => (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      );
    }

    return map;
  }, [enableRichBlocks, enableUnitLinks, onNavigateUnit]);

  if (!transformed.trim()) return null;

  const node = (
    <ReactMarkdown
      remarkPlugins={REMARK_PLUGINS}
      rehypePlugins={REHYPE_PLUGINS}
      components={components}
    >
      {transformed}
    </ReactMarkdown>
  );

  if (bare) return node;

  return <div className={className}>{node}</div>;
});
