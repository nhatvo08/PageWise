"use client";

import React, { useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeKatex from "rehype-katex";
import {
  Info,
  Lightbulb,
  AlertCircle,
  AlertTriangle,
  Flame,
  CheckCircle2,
  HelpCircle,
  Quote,
} from "lucide-react";
import dynamic from "next/dynamic";
import { CodeBlock } from "./CodeBlock";
import {
  isMermaidLanguage,
  isSvgMarkup,
  looksLikeMermaidCode,
} from "./mermaid-format-helpers";
import type { ReaderDiagramCallbacks } from "./HtmlRichContent";

export const LazyMermaidBlock = dynamic(
  () => import("./MermaidBlock").then((m) => m.MermaidBlock),
  {
    ssr: false,
    loading: () => (
      <div
        className="my-4 h-44 w-full animate-pulse rounded-2xl border"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      />
    ),
  }
);

// Safe HTML sanitization schema that keeps math classes for rehype-katex & rich academic tags
const SANITIZE_SCHEMA = {
  ...defaultSchema,
  tagNames: [
    ...(defaultSchema.tagNames || []),
    "details",
    "summary",
    "kbd",
    "mark",
    "figure",
    "figcaption",
    "abbr",
    "ins",
    "del",
    "sub",
    "sup",
    "section",
  ],
  attributes: {
    ...defaultSchema.attributes,
    "*": [...(defaultSchema.attributes?.["*"] || []), "className", "id", "title", "dir"],
    code: [["className", /^language-/, "math-inline", "math-display", "mermaid"]],
    pre: [["className", /^language-/, "mermaid"]],
    span: [["className", /^math/]],
    div: [["className", /^math/, "mermaid"]],
    input: ["type", "checked", "disabled"],
    details: ["open"],
    td: ["align", "colSpan", "rowSpan"],
    th: ["align", "colSpan", "rowSpan"],
    img: ["src", "alt", "title", "width", "height"],
  },
};

// Stable module-level plugin arrays (rehypeKatex runs AFTER rehypeSanitize so KaTeX HTML is preserved)
export const REMARK_PLUGINS: NonNullable<
  React.ComponentProps<typeof ReactMarkdown>["remarkPlugins"]
> = [remarkFrontmatter, remarkGfm, remarkMath];

export const REHYPE_PLUGINS: NonNullable<
  React.ComponentProps<typeof ReactMarkdown>["rehypePlugins"]
> = [rehypeRaw, [rehypeSanitize, SANITIZE_SCHEMA], rehypeKatex];

type CalloutKind =
  | "NOTE"
  | "TIP"
  | "IMPORTANT"
  | "WARNING"
  | "CAUTION"
  | "INFO"
  | "SUCCESS"
  | "QUESTION"
  | "EXAMPLE"
  | "QUOTE";

const CALLOUT_CONFIG: Record<
  CalloutKind,
  {
    label: string;
    color: string;
    bg: string;
    icon: typeof Info;
  }
> = {
  NOTE: {
    label: "Note",
    color: "#2563eb",
    bg: "rgba(37, 99, 235, 0.08)",
    icon: Info,
  },
  INFO: {
    label: "Info",
    color: "#2563eb",
    bg: "rgba(37, 99, 235, 0.08)",
    icon: Info,
  },
  TIP: {
    label: "Tip",
    color: "#15803d",
    bg: "rgba(21, 128, 61, 0.08)",
    icon: Lightbulb,
  },
  SUCCESS: {
    label: "Success",
    color: "#15803d",
    bg: "rgba(21, 128, 61, 0.08)",
    icon: CheckCircle2,
  },
  IMPORTANT: {
    label: "Important",
    color: "#7c3aed",
    bg: "rgba(124, 58, 237, 0.08)",
    icon: AlertCircle,
  },
  EXAMPLE: {
    label: "Example",
    color: "#7c3aed",
    bg: "rgba(124, 58, 237, 0.08)",
    icon: Lightbulb,
  },
  WARNING: {
    label: "Warning",
    color: "#b45309",
    bg: "rgba(217, 119, 6, 0.1)",
    icon: AlertTriangle,
  },
  QUESTION: {
    label: "Question",
    color: "#b45309",
    bg: "rgba(217, 119, 6, 0.1)",
    icon: HelpCircle,
  },
  CAUTION: {
    label: "Caution",
    color: "#dc2626",
    bg: "rgba(220, 38, 38, 0.09)",
    icon: Flame,
  },
  QUOTE: {
    label: "Quote",
    color: "var(--accent)",
    bg: "var(--bg-secondary)",
    icon: Quote,
  },
};

function extractPlainText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractPlainText(node.props.children);
  }
  return "";
}

function stripCalloutMarkerFromNode(
  node: React.ReactNode
): { cleaned: React.ReactNode; customTitle?: string; kind?: CalloutKind } {
  const arr = React.Children.toArray(node);
  const firstIdx = arr.findIndex((c) => !(typeof c === "string" && c.trim() === ""));
  if (firstIdx === -1) return { cleaned: node };

  const first = arr[firstIdx];
  if (
    !React.isValidElement<{ children?: React.ReactNode }>(first) ||
    first.type !== "p"
  ) {
    return { cleaned: node };
  }

  const pChildren = React.Children.toArray(first.props.children);
  const firstText = pChildren[0];
  if (typeof firstText !== "string") return { cleaned: node };

  const match =
    /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION|INFO|SUCCESS|QUESTION|EXAMPLE|QUOTE)\][ \t]*([^\n]*)(?:\n([\s\S]*))?$/i.exec(
      firstText
    );
  if (!match) return { cleaned: node };

  const kind = match[1].toUpperCase() as CalloutKind;
  const customTitle = match[2]?.trim() || undefined;
  const remainder = match[3] ?? "";

  const nextPChildren = [...pChildren];
  if (remainder) {
    nextPChildren[0] = remainder;
  } else {
    nextPChildren.shift();
    if (
      React.isValidElement(nextPChildren[0]) &&
      nextPChildren[0].type === "br"
    ) {
      nextPChildren.shift();
    }
  }

  const nextArr = [...arr];
  if (nextPChildren.length > 0) {
    nextArr[firstIdx] = React.cloneElement(first, { key: first.key }, nextPChildren);
  } else {
    nextArr.splice(firstIdx, 1);
  }

  return { cleaned: nextArr, kind, customTitle };
}

function MarkdownImage({
  src,
  alt,
  title,
}: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [zoomed, setZoomed] = useState(false);
  if (!src) return null;

  return (
    <>
      <figure data-pw-no-decorate="true" className="my-5 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt || ""}
          title={title}
          onClick={() => setZoomed(true)}
          className="mx-auto max-w-full rounded-xl border cursor-zoom-in transition-transform hover:opacity-95"
          style={{ borderColor: "var(--border-subtle)" }}
        />
        {alt && (
          <figcaption
            className="mt-2 text-xs font-sans italic"
            style={{ color: "var(--text-muted)" }}
          >
            {alt}
          </figcaption>
        )}
      </figure>
      {zoomed && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 cursor-zoom-out"
          style={{ backgroundColor: "rgba(0,0,0,0.8)" }}
          onClick={() => setZoomed(false)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt || ""}
            className="max-h-[90vh] max-w-[92vw] rounded-xl shadow-2xl"
          />
        </div>
      )}
    </>
  );
}

export function createMarkdownComponents(
  diagramCtx: ReaderDiagramCallbacks
): Components {
  return {
    pre({ children, className: preClassName }) {
      const childArr = React.Children.toArray(children);
      const codeEl = childArr[0];
      if (
        React.isValidElement<{
          className?: string;
          children?: React.ReactNode;
        }>(codeEl)
      ) {
        const className = `${preClassName || ""} ${codeEl.props.className || ""}`;
        const langMatch = /language-([^\s]+)/i.exec(className);
        const language = (langMatch?.[1] || "").toLowerCase();
        const rawCode = extractPlainText(codeEl.props.children).replace(/\n$/, "");

        if (
          isMermaidLanguage(language) ||
          /\bmermaid\b/i.test(className) ||
          (!language && looksLikeMermaidCode(rawCode))
        ) {
          return (
            <LazyMermaidBlock
              code={rawCode}
              documentId={diagramCtx.documentId ?? null}
              noteTitle={diagramCtx.documentTitle || ""}
              defaultUnitIndex={diagramCtx.unitIndex ?? 1}
              onNavigateUnit={diagramCtx.onNavigateUnit}
              onAskTutor={diagramCtx.onAskTutor}
              onCreateFlashcard={diagramCtx.onCreateFlashcard}
            />
          );
        }
        const resolvedLanguage =
          !language && isSvgMarkup(rawCode) ? "svg" : language;
        return <CodeBlock language={resolvedLanguage} code={rawCode} />;
      }

      const rawText = extractPlainText(children).replace(/\n$/, "");
      if (
        rawText.trim() &&
        (/\bmermaid\b/i.test(preClassName || "") || looksLikeMermaidCode(rawText))
      ) {
        return (
          <LazyMermaidBlock
            code={rawText}
            documentId={diagramCtx.documentId ?? null}
            noteTitle={diagramCtx.documentTitle || ""}
            defaultUnitIndex={diagramCtx.unitIndex ?? 1}
            onNavigateUnit={diagramCtx.onNavigateUnit}
            onAskTutor={diagramCtx.onAskTutor}
            onCreateFlashcard={diagramCtx.onCreateFlashcard}
          />
        );
      }
      return <pre className={preClassName}>{children}</pre>;
    },

    div({ className, children, ...rest }) {
      if (className && /\bmermaid\b/i.test(className)) {
        const rawCode = extractPlainText(children).replace(/^\n/, "").replace(/\n$/, "");
        if (rawCode.trim()) {
          return (
            <LazyMermaidBlock
              code={rawCode}
              documentId={diagramCtx.documentId ?? null}
              noteTitle={diagramCtx.documentTitle || ""}
              defaultUnitIndex={diagramCtx.unitIndex ?? 1}
              onNavigateUnit={diagramCtx.onNavigateUnit}
              onAskTutor={diagramCtx.onAskTutor}
              onCreateFlashcard={diagramCtx.onCreateFlashcard}
            />
          );
        }
      }
      return (
        <div className={className} {...rest}>
          {children}
        </div>
      );
    },

    blockquote({ children }) {
      const { kind, customTitle, cleaned } = stripCalloutMarkerFromNode(children);
      if (kind) {
        const cfg = CALLOUT_CONFIG[kind];
        const Icon = cfg.icon;
        return (
          <aside
            className="pw-callout my-4 rounded-xl border px-4 py-3 text-[0.95em]"
            style={{
              backgroundColor: cfg.bg,
              borderColor: "var(--border-subtle)",
              borderLeftWidth: "4px",
              borderLeftColor: cfg.color,
            }}
          >
            <div
              className="mb-1.5 flex items-center gap-2 text-xs font-sans font-bold uppercase tracking-wide"
              style={{ color: cfg.color }}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{customTitle || cfg.label}</span>
            </div>
            <div className="pw-callout-body [&>p:first-child]:mt-0 [&>p:last-child]:mb-0">
              {cleaned}
            </div>
          </aside>
        );
      }
      return <blockquote>{children}</blockquote>;
    },

    table({ children }) {
      return (
        <div
          className="my-5 overflow-x-auto rounded-xl border"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <table className="m-0">{children}</table>
        </div>
      );
    },

    a({ href, children, ...rest }) {
      const isExternal = href && /^https?:\/\//i.test(href);
      return (
        <a
          href={href}
          target={isExternal ? "_blank" : undefined}
          rel={isExternal ? "noopener noreferrer" : undefined}
          {...rest}
        >
          {children}
        </a>
      );
    },

    img(props) {
      return <MarkdownImage {...props} />;
    },
  };
}
