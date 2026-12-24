"use client";

import { usePreferences } from "@/features/settings";
import React, { useMemo, useRef } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import dynamic from "next/dynamic";
import { CodeBlock } from "@/components/viewer/CodeBlock";
import { isMermaidLanguage, isSvgMarkup, looksLikeMermaidCode } from "@/components/viewer/mermaid-format-helpers";
import type { NoteCanvasItem } from "@/contracts";
import {
  extractReactNodeText, getCalloutMeta, slugifyHeadingText, transformObsidianMarkdown,
} from "./obsidian-markdown";
import { splitFirstLineChildren, ObsidianCallout } from "./MarkdownCallout";
import { configureMarkdownLinks } from "./configureMarkdownLinks";

const MermaidBlock = dynamic(
  () => import("@/components/viewer/MermaidBlock").then((m) => m.MermaidBlock),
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

const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS = [rehypeKatex];

export interface ResolvedEmbedNote {
  id: string;
  title: string;
  content: string;
}

export interface RichMarkdownProps {
  content: string;
  /** Render interactive [[unit:N|Label]] buttons inside markdown */
  enableUnitLinks?: boolean;
  onNavigateUnit?: (unitIndex: number) => void;
  /** Enable Obsidian syntax: [[wikilinks]], ![[embeds]], [[doc:id]], > [!callout], inline #tags */
  enableObsidian?: boolean;
  resolveNote?: (targetTitle: string) => ResolvedEmbedNote | null;
  extractEmbedSection?: (content: string, heading: string) => string | null;
  onOpenWikiLink?: (targetTitle: string, heading?: string) => void;
  onOpenDocument?: (documentId: string) => void;
  onClickTag?: (tag: string) => void;
  embedDepth?: number;
  visitedNoteIds?: string[];
  /** Render fenced code blocks via CodeBlock and mermaid fences via MermaidBlock */
  enableRichBlocks?: boolean;
  /** Optional rich interactive callbacks for Mermaid mindmap blocks inside notes */
  mermaidDocumentId?: string | null;
  mermaidNoteTitle?: string;
  onUpdateMermaidCode?: (oldCode: string, nextCode: string) => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
  onCreateFlashcardFromText?: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  onOpenCanvas?: (canvas: NoteCanvasItem) => void;
  /** Optional className for wrapper div (omit wrapper when bare=true) */
  className?: string;
  bare?: boolean;
}

export const RichMarkdown = React.memo(function RichMarkdown({
  content,
  enableUnitLinks = false,
  onNavigateUnit,
  enableObsidian = false,
  resolveNote,
  extractEmbedSection,
  onOpenWikiLink,
  onOpenDocument,
  onClickTag,
  embedDepth = 0,
  visitedNoteIds = [],
  enableRichBlocks = true,
  mermaidDocumentId = null,
  mermaidNoteTitle = "",
  onUpdateMermaidCode,
  onAskTutor,
  onCreateFlashcardFromText,
  onOpenCanvas,
  className = "",
  bare = false,
}: RichMarkdownProps) {
  const transformed = useMemo(
    () =>
      transformObsidianMarkdown(content, {
        enableUnitLinks,
        enableObsidian,
      }),
    [content, enableUnitLinks, enableObsidian]
  );

  // Keep the latest source available to memoized renderers without making
  // them remount (and reflash blocks/callouts) on every keystroke.
  const contentRef = useRef(content);
  contentRef.current = content;

  // Heading slugs must be deterministic per render. The previous mutable
  // counter lived inside the memoized components map and leaked occurrences
  // across renders whenever `content` changed.
  const slugCounterRef = useRef<Map<string, number>>(new Map());
  slugCounterRef.current = new Map();

  const visitedKey = visitedNoteIds.join("|");

  const { vaultWikiLinkPreview } = usePreferences().knowledgeWorkspaceSettings;
  const components = useMemo<Components>(() => {
    const map: Components = {};
    const visitedSet = new Set(visitedKey ? visitedKey.split("|") : []);
    const visitedArr = Array.from(visitedSet);

    const makeHeading = (
      Tag: "h1" | "h2" | "h3" | "h4" | "h5" | "h6"
    ): Components[typeof Tag] => {
      const HeadingComp: Components[typeof Tag] = ({ children }) => {
        const base = slugifyHeadingText(extractReactNodeText(children));
        let id: string | undefined;
        if (base) {
          const prev = slugCounterRef.current.get(base) || 0;
          slugCounterRef.current.set(base, prev + 1);
          id = prev === 0 ? base : `${base}-${prev}`;
        }
        return <Tag id={id}>{children}</Tag>;
      };
      return HeadingComp;
    };

    map.h1 = makeHeading("h1");
    map.h2 = makeHeading("h2");
    map.h3 = makeHeading("h3");
    map.h4 = makeHeading("h4");
    map.h5 = makeHeading("h5");
    map.h6 = makeHeading("h6");

    map.table = ({ children }) => (
      <div
        className="pw-table-scroll my-4 w-full overflow-x-auto rounded-2xl border"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-primary)",
        }}
      >
        <table>{children}</table>
      </div>
    );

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
          const raw = extractReactNodeText(codeEl.props.children).replace(
            /\n$/,
            ""
          );
          if (
            isMermaidLanguage(language) ||
            (!language && looksLikeMermaidCode(raw))
          ) {
            return (
              <MermaidBlock
                code={raw}
                documentId={mermaidDocumentId}
                noteTitle={mermaidNoteTitle}
                noteContent={contentRef.current}
                onChangeCode={
                  onUpdateMermaidCode
                    ? (next) => onUpdateMermaidCode(raw, next)
                    : undefined
                }
                onNavigateUnit={onNavigateUnit}
                onOpenWikiLink={
                  onOpenWikiLink ? (title) => onOpenWikiLink(title) : undefined
                }
                onAskTutor={onAskTutor}
                onCreateFlashcard={onCreateFlashcardFromText}
                onOpenCanvas={onOpenCanvas}
              />
            );
          }
          const resolvedLang = !language && isSvgMarkup(raw) ? "svg" : language;
          return <CodeBlock language={resolvedLang} code={raw} />;
        }
        return <pre>{children}</pre>;
      };
    }

    if (enableObsidian) {
      // Prevent invalid HTML nesting (<div> inside <p>) when a paragraph contains an ![[embed]]
      map.p = ({ children, node }) => {
        const hastChildren = (
          node as {
            children?: Array<{
              type?: string;
              tagName?: string;
              properties?: { href?: string };
            }>;
          }
        )?.children;
        const hasEmbed = Array.isArray(hastChildren)
          ? hastChildren.some(
              (c) =>
                c.type === "element" &&
                c.tagName === "a" &&
                typeof c.properties?.href === "string" &&
                c.properties.href.startsWith("#pw-embed-")
            )
          : false;
        if (hasEmbed) {
          return <div className="my-2">{children}</div>;
        }
        return <p>{children}</p>;
      };

      map.blockquote = ({ children }) => {
        const arr = React.Children.toArray(children).filter(
          (c) => !(typeof c === "string" && !c.trim())
        );
        const first = arr[0];
        if (
          React.isValidElement<{ children?: React.ReactNode }>(first) &&
          (first.type === "p" || first.type === map.p)
        ) {
          const firstChildren = React.Children.toArray(first.props.children);
          const lead = firstChildren[0];
          if (typeof lead === "string") {
            const match =
              /^\[!([a-zA-Z0-9_-]+)\]([+-])?(?:[ \t]+([^\n]*))?(?:\n([\s\S]*))?$/.exec(
                lead
              );
            if (match) {
              const meta = getCalloutMeta(match[1]);
              const foldMode = (match[2] || "") as "+" | "-" | "";
              const leadTitlePart = match[3] || "";
              const hasNewlineInLead = match[4] !== undefined;

              let titleNodes: React.ReactNode[];
              let restOfFirstPara: React.ReactNode[];

              if (hasNewlineInLead) {
                titleNodes = leadTitlePart.trim()
                  ? [leadTitlePart.trim()]
                  : [meta.label];
                restOfFirstPara = [
                  ...(match[4] ? [match[4]] : []),
                  ...firstChildren.slice(1),
                ];
              } else {
                const { firstLine, rest } = splitFirstLineChildren(
                  firstChildren.slice(1)
                );
                const combinedTitle = [
                  ...(leadTitlePart ? [leadTitlePart] : []),
                  ...firstLine,
                ];
                titleNodes =
                  combinedTitle.length > 0 ? combinedTitle : [meta.label];
                restOfFirstPara = rest;
              }

              const bodyNodes: React.ReactNode[] = [];
              if (restOfFirstPara.length > 0) {
                bodyNodes.push(<p key="lead-rest">{restOfFirstPara}</p>);
              }
              bodyNodes.push(...arr.slice(1));

              return (
                <ObsidianCallout
                  meta={meta}
                  titleNodes={titleNodes}
                  foldMode={foldMode}
                >
                  {bodyNodes.length > 0 ? bodyNodes : null}
                </ObsidianCallout>
              );
            }
          }
        }
        return <blockquote>{children}</blockquote>;
      };
    }

    map.img = ({ src, alt }) => {
      if (typeof src !== "string" || !src) return null;
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt || "image"}
          loading="lazy"
          className="my-2.5 max-h-[520px] max-w-full rounded-xl border object-contain"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-secondary)",
          }}
        />
      );
    };

    configureMarkdownLinks({ RichMarkdown,
      map, enableUnitLinks, enableObsidian, onNavigateUnit, onOpenDocument, onClickTag,
      resolveNote, onOpenWikiLink, vaultWikiLinkPreview, embedDepth, visitedSet,
      extractEmbedSection, visitedArr, enableRichBlocks,
    });

    return map;
  }, [
    enableRichBlocks,
    enableUnitLinks,
    enableObsidian,
    onNavigateUnit,
    resolveNote,
    extractEmbedSection,
    onOpenWikiLink,
    vaultWikiLinkPreview,
    onOpenDocument,
    onClickTag,
    embedDepth,
    visitedKey,
    mermaidDocumentId,
    mermaidNoteTitle,
    onUpdateMermaidCode,
    onAskTutor,
    onCreateFlashcardFromText,
    onOpenCanvas,
  ]);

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
