"use client";

import type React from "react";
import { type Components } from "react-markdown";
import { ExternalLink } from "lucide-react";
import { safeDecodeUriComponent } from "./obsidian-markdown";
import { type ResolvedEmbedNote } from "./RichMarkdown";
import { NoteAttachmentEmbed } from "./NoteAttachmentEmbed";
import {
  formatWebCitationTooltip,
  type WebCitationSource,
} from "./web-citation-markdown";

interface ConfigureMarkdownLinksArgs {
  RichMarkdown: React.ComponentType<import("./RichMarkdown").RichMarkdownProps>;
  map: Components;
  enableUnitLinks: boolean;
  enableObsidian: boolean;
  webSources?: WebCitationSource[];
  onNavigateUnit: ((unitIndex: number) => void) | undefined;
  onOpenDocument: ((documentId: string) => void) | undefined;
  onInsertAttachmentMarkdown?: ((markdown: string) => void) | undefined;
  onClickTag: ((tag: string) => void) | undefined;
  resolveNote: ((targetTitle: string) => ResolvedEmbedNote | null) | undefined;
  onOpenWikiLink: ((targetTitle: string, heading?: string) => void) | undefined;
  vaultWikiLinkPreview: boolean;
  embedDepth: number;
  visitedSet: Set<string>;
  extractEmbedSection: ((content: string, heading: string) => string | null) | undefined;
  visitedArr: string[];
  enableRichBlocks: boolean;
}

function renderUnitLink(
  href: string,
  children: React.ReactNode,
  onNavigateUnit: ((unitIndex: number) => void) | undefined
) {
  const unitNum = parseInt(href.replace("#pw-unit-", ""), 10);
  return (
    <button
      type="button"
      data-pw-unit={unitNum}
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

function renderDocLink(
  href: string,
  children: React.ReactNode,
  onOpenDocument: ((documentId: string) => void) | undefined
) {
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

function renderTagLink(
  href: string,
  children: React.ReactNode,
  onClickTag: ((tag: string) => void) | undefined
) {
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

function renderWikiLink(
  href: string,
  children: React.ReactNode,
  args: ConfigureMarkdownLinksArgs
) {
  const payload = href.replace("#pw-wiki-", "");
  const [rawTarget, rawHeading = ""] = payload.split("::");
  const targetTitle = safeDecodeUriComponent(rawTarget || "");
  const heading = safeDecodeUriComponent(rawHeading || "");
  const resolved = args.resolveNote ? args.resolveNote(targetTitle) : null;
  const isGhost = args.resolveNote ? !resolved : false;

  const title =
    args.vaultWikiLinkPreview && resolved?.content
      ? targetTitle + "\n" + resolved.content.slice(0, 240)
      : isGhost
        ? targetTitle
        : heading
          ? `${targetTitle} › ${heading}`
          : targetTitle;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        args.onOpenWikiLink?.(targetTitle, heading || undefined);
      }}
      className="inline font-medium underline underline-offset-2 cursor-pointer transition-opacity hover:opacity-80"
      style={{
        color: isGhost ? "var(--text-muted)" : "var(--accent)",
        textDecorationStyle: isGhost ? "dashed" : "solid",
      }}
      title={title}
    >
      {children}
    </button>
  );
}

function renderEmbedLink(href: string, args: ConfigureMarkdownLinksArgs) {
  const payload = href.replace("#pw-embed-", "");
  const [rawTarget, rawHeading = ""] = payload.split("::");
  const targetTitle = safeDecodeUriComponent(rawTarget || "");
  const heading = safeDecodeUriComponent(rawHeading || "");
  const resolved = args.resolveNote ? args.resolveNote(targetTitle) : null;

  if (!resolved) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          args.onOpenWikiLink?.(targetTitle, heading || undefined);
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

  const alreadyVisited = args.embedDepth >= 3 || args.visitedSet.has(resolved.id);
  const embedBody =
    heading && args.extractEmbedSection
      ? args.extractEmbedSection(resolved.content, heading) ??
        (heading.startsWith("^") ? `\`#${heading}\` ?` : resolved.content)
      : resolved.content;

  const { RichMarkdown } = args;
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
            args.onOpenWikiLink?.(resolved.title, heading || undefined);
          }}
          className="inline-flex items-center gap-1 cursor-pointer opacity-80 hover:opacity-100"
          aria-label={resolved.title}
        >
          <ExternalLink className="h-3 w-3" />
        </button>
      </div>
      <div className="px-3 py-2">
        {alreadyVisited ? (
          <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
            …
          </p>
        ) : (
          <RichMarkdown
            content={embedBody}
            enableUnitLinks={args.enableUnitLinks}
            onNavigateUnit={args.onNavigateUnit}
            enableObsidian={args.enableObsidian}
            resolveNote={args.resolveNote}
            extractEmbedSection={args.extractEmbedSection}
            onOpenWikiLink={args.onOpenWikiLink}
            onOpenDocument={args.onOpenDocument}
            onClickTag={args.onClickTag}
            embedDepth={args.embedDepth + 1}
            visitedNoteIds={[...args.visitedArr, resolved.id]}
            enableRichBlocks={args.enableRichBlocks}
            className="text-xs"
          />
        )}
      </div>
    </div>
  );
}

function renderStandardLink(href: string | undefined, children: React.ReactNode) {
  if (typeof href === "string" && href.startsWith("#")) {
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
}

function renderWebCitationLink(
  href: string,
  children: React.ReactNode,
  webSources: WebCitationSource[] | undefined
) {
  const idx = parseInt(href.replace("#pw-web-", ""), 10);
  const src =
    !Number.isNaN(idx) && idx >= 1 && webSources ? webSources[idx - 1] : undefined;
  if (!src || !/^https?:\/\//i.test(src.url)) {
    return <span>[{children}]</span>;
  }
  return (
    <a
      href={src.url}
      target="_blank"
      rel="noopener noreferrer"
      data-pw-web-citation={idx}
      onClick={(e) => e.stopPropagation()}
      title={formatWebCitationTooltip(src)}
      className="mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-semibold align-super no-underline transition-opacity hover:opacity-80"
      style={{
        backgroundColor: "var(--accent-soft)",
        color: "var(--accent)",
        textDecoration: "none",
      }}
    >
      {children}
    </a>
  );
}

export function configureMarkdownLinks(args: ConfigureMarkdownLinksArgs) {
  args.map.a = ({ href, children }) => {
    if (typeof href === "string") {
      if (href.startsWith("#pw-web-") && args.webSources && args.webSources.length > 0) {
        return renderWebCitationLink(href, children, args.webSources);
      }
      if ((args.enableUnitLinks || args.enableObsidian) && href.startsWith("#pw-unit-")) {
        return renderUnitLink(href, children, args.onNavigateUnit);
      }
      if (args.enableObsidian) {
        if (href.startsWith("#pw-doc-")) return renderDocLink(href, children, args.onOpenDocument);
        if (href.startsWith("#pw-tag-")) return renderTagLink(href, children, args.onClickTag);
        if (href.startsWith("#pw-wiki-")) return renderWikiLink(href, children, args);
        if (href.startsWith("#pw-embed-")) return renderEmbedLink(href, args);
        if (href.startsWith("#pw-attachment-")) {
          const payload = href.replace("#pw-attachment-", "");
          const [rawId, rawLabel = ""] = payload.split("::");
          const attachmentId = safeDecodeUriComponent(rawId || "");
          const label = safeDecodeUriComponent(rawLabel || "");
          return (
            <NoteAttachmentEmbed
              attachmentId={attachmentId}
              fallbackLabel={label}
              onOpenDocument={args.onOpenDocument}
              onInsertMarkdown={args.onInsertAttachmentMarkdown}
            />
          );
        }
      }
    }
    return renderStandardLink(href, children);
  };
}
