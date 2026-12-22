"use client";

import { usePreferences } from "@/features/settings";
import React, { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import {
  Info,
  Lightbulb,
  AlertTriangle,
  Flame,
  Quote,
  HelpCircle,
  FlaskConical,
  CheckCircle2,
  FileText,
  StickyNote,
  ChevronDown,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import dynamic from "next/dynamic";
import { CodeBlock } from "@/components/viewer/CodeBlock";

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
import {
  isMermaidLanguage,
  isSvgMarkup,
  looksLikeMermaidCode,
} from "@/components/viewer/mermaid-format-helpers";
import type { NoteCanvasItem } from "@/contracts";
import {
  extractReactNodeText,
  getCalloutMeta,
  safeDecodeUriComponent,
  slugifyHeadingText,
  transformObsidianMarkdown,
  type CalloutMeta,
} from "./obsidian-markdown";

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

function CalloutIcon({ kind, color }: { kind: CalloutMeta["icon"]; color: string }) {
  const cls = "h-3.5 w-3.5 shrink-0";
  const style = { color };
  switch (kind) {
    case "info":
      return <Info className={cls} style={style} />;
    case "tip":
      return <Lightbulb className={cls} style={style} />;
    case "warning":
      return <AlertTriangle className={cls} style={style} />;
    case "danger":
      return <Flame className={cls} style={style} />;
    case "quote":
      return <Quote className={cls} style={style} />;
    case "question":
      return <HelpCircle className={cls} style={style} />;
    case "example":
      return <FlaskConical className={cls} style={style} />;
    case "success":
      return <CheckCircle2 className={cls} style={style} />;
    case "abstract":
      return <FileText className={cls} style={style} />;
    default:
      return <StickyNote className={cls} style={style} />;
  }
}

function ObsidianCallout({
  meta,
  titleNodes,
  foldMode,
  children,
}: {
  meta: CalloutMeta;
  titleNodes: React.ReactNode;
  foldMode: "+" | "-" | "";
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(foldMode === "-");
  const collapsible = foldMode === "+" || foldMode === "-";

  useEffect(() => {
    setCollapsed(foldMode === "-");
  }, [foldMode]);

  return (
    <div
      className="my-3 rounded-xl border-l-4 px-3.5 py-2.5 text-[13px]"
      style={{
        backgroundColor: meta.bg,
        borderLeftColor: meta.color,
        borderTop: "1px solid var(--border-subtle)",
        borderRight: "1px solid var(--border-subtle)",
        borderBottom: "1px solid var(--border-subtle)",
      }}
    >
      {collapsible ? (
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((c) => !c)}
          className="flex w-full items-center gap-1.5 text-left font-semibold text-xs cursor-pointer select-none"
          style={{ color: meta.color }}
        >
          <CalloutIcon kind={meta.icon} color={meta.color} />
          <span className="flex-1">{titleNodes}</span>
          {collapsed ? (
            <ChevronRight className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      ) : (
        <div
          className="flex items-center gap-1.5 font-semibold text-xs"
          style={{ color: meta.color }}
        >
          <CalloutIcon kind={meta.icon} color={meta.color} />
          <span className="flex-1">{titleNodes}</span>
        </div>
      )}
      {!collapsed && children && (
        <div className="mt-1.5 space-y-1 [&>p:last-child]:mb-0">{children}</div>
      )}
    </div>
  );
}

/**
 * Split the first paragraph's inline children at the first newline or <br />
 * so formatted Callout titles like `> [!tip] **Bold** title` stay in the header.
 */
function splitFirstLineChildren(nodes: React.ReactNode[]): {
  firstLine: React.ReactNode[];
  rest: React.ReactNode[];
} {
  const firstLine: React.ReactNode[] = [];
  const rest: React.ReactNode[] = [];
  let inRest = false;

  for (const child of nodes) {
    if (inRest) {
      rest.push(child);
      continue;
    }
    if (React.isValidElement(child) && child.type === "br") {
      inRest = true;
      continue;
    }
    if (typeof child === "string") {
      const nlIdx = child.indexOf("\n");
      if (nlIdx >= 0) {
        const before = child.slice(0, nlIdx);
        const after = child.slice(nlIdx + 1);
        if (before) firstLine.push(before);
        if (after) rest.push(after);
        inRest = true;
        continue;
      }
    }
    firstLine.push(child);
  }

  return { firstLine, rest };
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
        className="my-4 w-full overflow-x-auto rounded-2xl border"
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

    map.a = ({ href, children }) => {
      if (typeof href === "string") {
        if ((enableUnitLinks || enableObsidian) && href.startsWith("#pw-unit-")) {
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

        if (enableObsidian && href.startsWith("#pw-doc-")) {
          const docId = safeDecodeUriComponent(href.replace("#pw-doc-", ""));
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDocument?.(docId);
              }}
              className="mx-0.5 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11.5px] font-semibold align-baseline cursor-pointer transition-opacity hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-strong)",
                color: "var(--accent)",
              }}
            >
              {children}
            </button>
          );
        }

        if (enableObsidian && href.startsWith("#pw-tag-")) {
          const tag = safeDecodeUriComponent(href.replace("#pw-tag-", ""));
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClickTag?.(tag);
              }}
              className="mx-0.5 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium align-baseline cursor-pointer transition-opacity hover:opacity-80"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              {children}
            </button>
          );
        }

        if (enableObsidian && href.startsWith("#pw-wiki-")) {
          const payload = href.replace("#pw-wiki-", "");
          const [rawTarget, rawHeading = ""] = payload.split("::");
          const targetTitle = safeDecodeUriComponent(rawTarget || "");
          const heading = safeDecodeUriComponent(rawHeading || "");
          const resolved = resolveNote ? resolveNote(targetTitle) : null;
          const isGhost = resolveNote ? !resolved : false;

          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenWikiLink?.(targetTitle, heading || undefined);
              }}
              className="inline font-medium underline underline-offset-2 cursor-pointer transition-opacity hover:opacity-80"
              style={{
                color: isGhost ? "var(--text-muted)" : "var(--accent)",
                textDecorationStyle: isGhost ? "dashed" : "solid",
              }}
              title={
                vaultWikiLinkPreview && resolved?.content ? targetTitle + "\n" + resolved.content.slice(0, 240) : isGhost
                  ? targetTitle
                  : heading
                    ? `${targetTitle} › ${heading}`
                    : targetTitle
              }
            >
              {children}
            </button>
          );
        }

        if (enableObsidian && href.startsWith("#pw-embed-")) {
          const payload = href.replace("#pw-embed-", "");
          const [rawTarget, rawHeading = ""] = payload.split("::");
          const targetTitle = safeDecodeUriComponent(rawTarget || "");
          const heading = safeDecodeUriComponent(rawHeading || "");
          const resolved = resolveNote ? resolveNote(targetTitle) : null;

          if (!resolved) {
            return (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenWikiLink?.(targetTitle, heading || undefined);
                }}
                className="my-2 flex w-full items-center justify-between rounded-xl border border-dashed px-3 py-2 text-left text-xs cursor-pointer hover:opacity-85"
                style={{
                  borderColor: "var(--border-strong)",
                  backgroundColor: "var(--bg-secondary)",
                  color: "var(--text-muted)",
                }}
              >
                <span>
                  ![[{targetTitle}
                  {heading ? `#${heading}` : ""}]]
                </span>
                <span className="text-[10px] underline">+</span>
              </button>
            );
          }

          const alreadyVisited = embedDepth >= 3 || visitedSet.has(resolved.id);
          const embedBody =
            heading && extractEmbedSection
              ? extractEmbedSection(resolved.content, heading) ??
                (heading.startsWith("^") ? `\`#${heading}\` ?` : resolved.content)
              : resolved.content;

          return (
            <div
              className="my-2.5 rounded-xl border overflow-hidden"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--bg-secondary)",
              }}
            >
              <div
                className="flex items-center justify-between border-b px-3 py-1.5 text-[11px] font-semibold"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent)",
                }}
              >
                <span className="truncate">
                  {resolved.title}
                  {heading ? ` › ${heading}` : ""}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenWikiLink?.(resolved.title, heading || undefined);
                  }}
                  className="inline-flex items-center gap-1 cursor-pointer opacity-80 hover:opacity-100"
                  aria-label={resolved.title}
                >
                  <ExternalLink className="h-3 w-3" />
                </button>
              </div>
              <div className="px-3 py-2">
                {alreadyVisited ? (
                  <p
                    className="text-xs italic"
                    style={{ color: "var(--text-muted)" }}
                  >
                    …
                  </p>
                ) : (
                  <RichMarkdown
                    content={embedBody}
                    enableUnitLinks={enableUnitLinks}
                    onNavigateUnit={onNavigateUnit}
                    enableObsidian={enableObsidian}
                    resolveNote={resolveNote}
                    extractEmbedSection={extractEmbedSection}
                    onOpenWikiLink={onOpenWikiLink}
                    onOpenDocument={onOpenDocument}
                    onClickTag={onClickTag}
                    embedDepth={embedDepth + 1}
                    visitedNoteIds={[...visitedArr, resolved.id]}
                    enableRichBlocks={enableRichBlocks}
                    className="text-xs"
                  />
                )}
              </div>
            </div>
          );
        }

        // Internal heading anchor link
        if (href.startsWith("#")) {
          return (
            <a
              href={href}
              onClick={(e) => {
                e.stopPropagation();
                const targetId = safeDecodeUriComponent(href.slice(1));
                const el = targetId ? document.getElementById(targetId) : null;
                if (el) {
                  e.preventDefault();
                  el.scrollIntoView({ behavior: "smooth", block: "start" });
                }
              }}
            >
              {children}
            </a>
          );
        }
      }

      const isExternal = typeof href === "string" && /^https?:\/\//i.test(href);
      return (
        <a
          href={href}
          target={isExternal ? "_blank" : undefined}
          rel={isExternal ? "noopener noreferrer" : undefined}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </a>
      );
    };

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
