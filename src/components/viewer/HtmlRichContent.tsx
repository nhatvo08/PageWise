"use client";

import React, { useMemo } from "react";
import dynamic from "next/dynamic";
import { CodeBlock } from "./CodeBlock";
import { sanitizeRichHtml } from "@/lib/security/client-sanitize";

const MermaidBlock = dynamic(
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
import {
  isMermaidLanguage,
  isSvgMarkup,
  looksLikeMermaidCode,
} from "./mermaid-format-helpers";

export interface ReaderDiagramCallbacks {
  documentId?: string | null;
  documentTitle?: string;
  unitIndex?: number;
  onNavigateUnit?: (unitIndex: number) => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
  onCreateFlashcard?: (front: string, back: string, unitIndex: number) => void;
}

export type HtmlRichSegment =
  | { kind: "html"; html: string }
  | { kind: "mermaid"; code: string }
  | { kind: "code"; language: string; code: string };

const FAST_RICH_BLOCK_RE = /<pre[\s>]|class=["'][^"']*\bmermaid\b/i;

function extractLanguageFromElement(el: Element): string {
  const cls = el.getAttribute("class") || "";
  if (/\bmermaid\b/i.test(cls)) return "mermaid";
  const m = /language-([^\s]+)/i.exec(cls);
  if (m?.[1]) return m[1].toLowerCase();
  const codeChild = el.querySelector("code");
  if (codeChild) {
    const codeCls = codeChild.getAttribute("class") || "";
    if (/\bmermaid\b/i.test(codeCls)) return "mermaid";
    const cm = /language-([^\s]+)/i.exec(codeCls);
    if (cm?.[1]) return cm[1].toLowerCase();
  }
  return "";
}

function isMermaidElement(el: Element): boolean {
  const tag = el.tagName.toLowerCase();
  if (tag !== "div" && tag !== "pre") return false;
  const cls = el.getAttribute("class") || "";
  return /\bmermaid\b/i.test(cls);
}

function isRichBlockElement(el: Element): boolean {
  const tag = el.tagName.toLowerCase();
  if (tag === "pre") return true;
  if (tag === "div" && isMermaidElement(el)) return true;
  return false;
}

function hasRichDescendant(el: Element): boolean {
  return Boolean(el.querySelector("pre, div.mermaid"));
}

function classifyRichElement(el: Element): HtmlRichSegment | null {
  const rawCode = (el.textContent || "").replace(/^\n/, "").replace(/\n$/, "");
  if (!rawCode.trim()) return null;

  const lang = extractLanguageFromElement(el);
  if (
    isMermaidLanguage(lang) ||
    isMermaidElement(el) ||
    (!lang && looksLikeMermaidCode(rawCode))
  ) {
    return { kind: "mermaid", code: rawCode };
  }

  const resolvedLang = !lang && isSvgMarkup(rawCode) ? "svg" : lang;
  return { kind: "code", language: resolvedLang, code: rawCode };
}

function collectSegmentsFromContainer(
  container: Element,
  out: HtmlRichSegment[]
): void {
  let htmlBuf = "";

  const flushHtml = () => {
    if (htmlBuf) {
      out.push({ kind: "html", html: htmlBuf });
      htmlBuf = "";
    }
  };

  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = child.textContent || "";
      if (text) {
        // Escape text node back into safe HTML fragment
        const tmp = container.ownerDocument.createElement("span");
        tmp.textContent = text;
        htmlBuf += tmp.innerHTML;
      }
      continue;
    }

    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const el = child as Element;

    if (isRichBlockElement(el)) {
      const seg = classifyRichElement(el);
      if (seg) {
        flushHtml();
        out.push(seg);
        continue;
      }
    }

    if (hasRichDescendant(el)) {
      flushHtml();
      collectSegmentsFromContainer(el, out);
      continue;
    }

    htmlBuf += el.outerHTML;
  }

  flushHtml();
}

export function splitHtmlIntoRichSegments(html: string): HtmlRichSegment[] {
  if (!html || !FAST_RICH_BLOCK_RE.test(html)) {
    return [{ kind: "html", html }];
  }
  if (typeof DOMParser === "undefined") {
    return [{ kind: "html", html }];
  }

  const doc = new DOMParser().parseFromString(
    `<div id="__pw_root__">${html}</div>`,
    "text/html"
  );
  const root = doc.getElementById("__pw_root__");
  if (!root) return [{ kind: "html", html }];

  const segments: HtmlRichSegment[] = [];
  collectSegmentsFromContainer(root, segments);
  return segments.length > 0 ? segments : [{ kind: "html", html }];
}

interface HtmlRichContentProps extends ReaderDiagramCallbacks {
  html: string;
}

export const HtmlRichContent = React.memo(function HtmlRichContent({
  html,
  documentId,
  documentTitle,
  unitIndex,
  onNavigateUnit,
  onAskTutor,
  onCreateFlashcard,
}: HtmlRichContentProps) {
  const segments = useMemo(
    () => splitHtmlIntoRichSegments(sanitizeRichHtml(html)),
    [html]
  );

  if (segments.length === 1 && segments[0].kind === "html") {
    return (
      <div
        dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(segments[0].html) }}
      />
    );
  }

  return (
    <div>
      {segments.map((seg, idx) => {
        if (seg.kind === "html") {
          return (
            <div
              key={`h-${idx}`}
              dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(seg.html) }}
            />
          );
        }
        if (seg.kind === "mermaid") {
          return (
            <MermaidBlock
              key={`m-${idx}`}
              code={seg.code}
              documentId={documentId ?? null}
              noteTitle={documentTitle || ""}
              defaultUnitIndex={unitIndex ?? 1}
              onNavigateUnit={onNavigateUnit}
              onAskTutor={onAskTutor}
              onCreateFlashcard={onCreateFlashcard}
            />
          );
        }
        return (
          <CodeBlock
            key={`c-${idx}`}
            language={seg.language}
            code={seg.code}
          />
        );
      })}
    </div>
  );
});
