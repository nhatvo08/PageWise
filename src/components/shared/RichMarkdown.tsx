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
import {
  injectWebCitationTokens,
  type WebCitationSource,
} from "./web-citation-markdown";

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
  onInsertAttachmentMarkdown?: (markdown: string) => void;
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
  /** Optional web sources for clickable inline [1] / [W1] citation pills */
  webSources?: WebCitationSource[];
  /** Citation prefix mode: "numeric" for [1], "W" for [W1] (avoids colliding with Course [1]) */
  webCitationPrefix?: "numeric" | "W";
  /** Optional className for wrapper div (omit wrapper when bare=true) */
  className?: string;
  bare?: boolean;
}

function makeHeadingRenderer(
  Tag: "h1" | "h2" | "h3" | "h4" | "h5" | "h6",
  slugCounterRef: React.MutableRefObject<Map<string, number>>
): Components[typeof Tag] {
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
}

interface BuildComponentsArgs {
  slugCounterRef: React.MutableRefObject<Map<string, number>>;
  contentRef: React.MutableRefObject<string>;
  visitedKey: string;
  vaultWikiLinkPreview: boolean;
  enableRichBlocks: boolean;
  enableUnitLinks: boolean;
  enableObsidian: boolean;
  webSources?: WebCitationSource[];
  onNavigateUnit?: (unitIndex: number) => void;
  resolveNote?: (targetTitle: string) => ResolvedEmbedNote | null;
  extractEmbedSection?: (content: string, heading: string) => string | null;
  onOpenWikiLink?: (targetTitle: string, heading?: string) => void;
  onOpenDocument?: (documentId: string) => void;
  onInsertAttachmentMarkdown?: (markdown: string) => void;
  onClickTag?: (tag: string) => void;
  embedDepth: number;
  mermaidDocumentId: string | null;
  mermaidNoteTitle: string;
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
}

function createRichPreRenderer(args: BuildComponentsArgs): Components["pre"] {
  const PreRenderer: Components["pre"] = ({ children }) => {
    const arr = React.Children.toArray(children);
    const codeEl = arr[0];
    if (!React.isValidElement<{ className?: string; children?: React.ReactNode }>(codeEl)) {
      return <pre>{children}</pre>;
    }
    const langMatch = /language-([^\s]+)/i.exec(codeEl.props.className || "");
    const language = (langMatch?.[1] || "").toLowerCase();
    const raw = extractReactNodeText(codeEl.props.children).replace(/\n$/, "");
    if (isMermaidLanguage(language) || (!language && looksLikeMermaidCode(raw))) {
      return (
        <MermaidBlock
          code={raw}
          documentId={args.mermaidDocumentId}
          noteTitle={args.mermaidNoteTitle}
          noteContent={args.contentRef.current}
          onChangeCode={
            args.onUpdateMermaidCode
              ? (next) => args.onUpdateMermaidCode?.(raw, next)
              : undefined
          }
          onNavigateUnit={args.onNavigateUnit}
          onOpenWikiLink={
            args.onOpenWikiLink ? (title) => args.onOpenWikiLink?.(title) : undefined
          }
          onAskTutor={args.onAskTutor}
          onCreateFlashcard={args.onCreateFlashcardFromText}
          onOpenCanvas={args.onOpenCanvas}
        />
      );
    }
    const resolvedLang = !language && isSvgMarkup(raw) ? "svg" : language;
    return <CodeBlock language={resolvedLang} code={raw} />;
  };
  return PreRenderer;
}

function createObsidianParagraph(): Components["p"] {
  const ObsidianParagraph: Components["p"] = ({ children, node }) => {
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
            (c.properties.href.startsWith("#pw-embed-") ||
              c.properties.href.startsWith("#pw-attachment-"))
        )
      : false;
    return hasEmbed ? <div className="my-2">{children}</div> : <p>{children}</p>;
  };
  return ObsidianParagraph;
}

function createObsidianBlockquote(paragraphComp: Components["p"]): Components["blockquote"] {
  const ObsidianBlockquote: Components["blockquote"] = ({ children }) => {
    const arr = React.Children.toArray(children).filter(
      (c) => !(typeof c === "string" && !c.trim())
    );
    const first = arr[0];
    if (
      !React.isValidElement<{ children?: React.ReactNode }>(first) ||
      (first.type !== "p" && first.type !== paragraphComp)
    ) {
      return <blockquote>{children}</blockquote>;
    }
    const firstChildren = React.Children.toArray(first.props.children);
    const lead = firstChildren[0];
    if (typeof lead !== "string") return <blockquote>{children}</blockquote>;

    const match =
      /^\[!([a-zA-Z0-9_-]+)\]([+-])?(?:[ \t]+([^\n]*))?(?:\n([\s\S]*))?$/.exec(lead);
    if (!match) return <blockquote>{children}</blockquote>;

    const meta = getCalloutMeta(match[1]);
    const foldMode = (match[2] || "") as "+" | "-" | "";
    const leadTitlePart = match[3] || "";
    const hasNewlineInLead = match[4] !== undefined;

    let titleNodes: React.ReactNode[];
    let restOfFirstPara: React.ReactNode[];
    if (hasNewlineInLead) {
      titleNodes = leadTitlePart.trim() ? [leadTitlePart.trim()] : [meta.label];
      restOfFirstPara = [...(match[4] ? [match[4]] : []), ...firstChildren.slice(1)];
    } else {
      const { firstLine, rest } = splitFirstLineChildren(firstChildren.slice(1));
      const combinedTitle = [...(leadTitlePart ? [leadTitlePart] : []), ...firstLine];
      titleNodes = combinedTitle.length > 0 ? combinedTitle : [meta.label];
      restOfFirstPara = rest;
    }

    const bodyNodes: React.ReactNode[] = [];
    if (restOfFirstPara.length > 0) {
      bodyNodes.push(<p key="lead-rest">{restOfFirstPara}</p>);
    }
    bodyNodes.push(...arr.slice(1));

    return (
      <ObsidianCallout meta={meta} titleNodes={titleNodes} foldMode={foldMode}>
        {bodyNodes.length > 0 ? bodyNodes : null}
      </ObsidianCallout>
    );
  };
  return ObsidianBlockquote;
}

function buildMarkdownComponents(args: BuildComponentsArgs): Components {
  const map: Components = {};
  const visitedSet = new Set(args.visitedKey ? args.visitedKey.split("|") : []);
  const visitedArr = Array.from(visitedSet);

  map.h1 = makeHeadingRenderer("h1", args.slugCounterRef);
  map.h2 = makeHeadingRenderer("h2", args.slugCounterRef);
  map.h3 = makeHeadingRenderer("h3", args.slugCounterRef);
  map.h4 = makeHeadingRenderer("h4", args.slugCounterRef);
  map.h5 = makeHeadingRenderer("h5", args.slugCounterRef);
  map.h6 = makeHeadingRenderer("h6", args.slugCounterRef);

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

  if (args.enableRichBlocks) {
    map.pre = createRichPreRenderer(args);
  }
  if (args.enableObsidian) {
    // Prevent invalid HTML nesting (<div> inside <p>) when a paragraph contains an ![[embed]]
    map.p = createObsidianParagraph();
    map.blockquote = createObsidianBlockquote(map.p);
  }

  map.img = ({ src, alt }) => {
    if (typeof src !== "string" || !src) return null;
    return (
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

  configureMarkdownLinks({
    RichMarkdown,
    map,
    enableUnitLinks: args.enableUnitLinks,
    enableObsidian: args.enableObsidian,
    webSources: args.webSources,
    onNavigateUnit: args.onNavigateUnit,
    onOpenDocument: args.onOpenDocument,
    onInsertAttachmentMarkdown: args.onInsertAttachmentMarkdown,
    onClickTag: args.onClickTag,
    resolveNote: args.resolveNote,
    onOpenWikiLink: args.onOpenWikiLink,
    vaultWikiLinkPreview: args.vaultWikiLinkPreview,
    embedDepth: args.embedDepth,
    visitedSet,
    extractEmbedSection: args.extractEmbedSection,
    visitedArr,
    enableRichBlocks: args.enableRichBlocks,
  });

  return map;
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
  onInsertAttachmentMarkdown,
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
  webSources,
  webCitationPrefix = "numeric",
  className = "",
  bare = false,
}: RichMarkdownProps) {
  const transformed = useMemo(() => {
    const obsidian = transformObsidianMarkdown(content, {
      enableUnitLinks,
      enableObsidian,
    });
    return webSources && webSources.length > 0
      ? injectWebCitationTokens(obsidian, webSources.length, webCitationPrefix)
      : obsidian;
  }, [content, enableUnitLinks, enableObsidian, webSources, webCitationPrefix]);

  // Keep the latest source available to memoized renderers without making
  // them remount (and reflash blocks/callouts) on every keystroke.
  const contentRef = useRef(content);
  contentRef.current = content;

  // Heading slugs must be deterministic per render.
  const slugCounterRef = useRef<Map<string, number>>(new Map());
  slugCounterRef.current = new Map();

  const visitedKey = visitedNoteIds.join("|");
  const { vaultWikiLinkPreview } = usePreferences().knowledgeWorkspaceSettings;

  const components = useMemo<Components>(
    () =>
      buildMarkdownComponents({
        slugCounterRef,
        contentRef,
        visitedKey,
        vaultWikiLinkPreview,
        enableRichBlocks,
        enableUnitLinks,
        enableObsidian,
        webSources,
        onNavigateUnit,
        resolveNote,
        extractEmbedSection,
        onOpenWikiLink,
        onOpenDocument,
        onInsertAttachmentMarkdown,
        onClickTag,
        embedDepth,
        mermaidDocumentId,
        mermaidNoteTitle,
        onUpdateMermaidCode,
        onAskTutor,
        onCreateFlashcardFromText,
        onOpenCanvas,
      }),
    [
      enableRichBlocks,
      enableUnitLinks,
      enableObsidian,
      webSources,
      onNavigateUnit,
      resolveNote,
      extractEmbedSection,
      onOpenWikiLink,
      vaultWikiLinkPreview,
      onOpenDocument,
      onInsertAttachmentMarkdown,
      onClickTag,
      embedDepth,
      visitedKey,
      mermaidDocumentId,
      mermaidNoteTitle,
      onUpdateMermaidCode,
      onAskTutor,
      onCreateFlashcardFromText,
      onOpenCanvas,
    ]
  );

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
