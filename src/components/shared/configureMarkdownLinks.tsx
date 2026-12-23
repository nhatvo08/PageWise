"use client";

import { type Components } from "react-markdown";
import { ExternalLink } from "lucide-react";
import { safeDecodeUriComponent } from "./obsidian-markdown";
import { type ResolvedEmbedNote } from "./RichMarkdown";

interface ConfigureMarkdownLinksArgs {
  RichMarkdown: React.ComponentType<import("./RichMarkdown").RichMarkdownProps>;
  map: Components;
  enableUnitLinks: boolean;
  enableObsidian: boolean;
  onNavigateUnit: ((unitIndex: number) => void) | undefined;
  onOpenDocument: ((documentId: string) => void) | undefined;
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

export function configureMarkdownLinks({ RichMarkdown,
  map, enableUnitLinks, enableObsidian, onNavigateUnit, onOpenDocument, onClickTag,
  resolveNote, onOpenWikiLink, vaultWikiLinkPreview, embedDepth, visitedSet,
  extractEmbedSection, visitedArr, enableRichBlocks,
}: ConfigureMarkdownLinksArgs) {
  map.a = ({ href, children }) => {
    if (typeof href === "string") {
      if ((enableUnitLinks || enableObsidian) && href.startsWith("#pw-unit-")) {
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
}
