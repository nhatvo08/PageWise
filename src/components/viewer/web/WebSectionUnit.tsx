"use client";

import React, { useLayoutEffect, useRef } from "react";
import {
  ArrowBigUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  MessageSquare,
  StickyNote,
  User,
} from "lucide-react";
import type { WebArchetype, WebMediaItem, WebSectionMeta } from "@/core";
import { useApp } from "@/components/providers/AppProvider";
import type { RenderedSection } from "@/lib/adapters/types";
import { applyUnitDomDecorations, unwrapManagedMarks } from "../dom-highlights";
import type { HighlightAnchorRect } from "../HighlightPopover";
import { HtmlRichContent } from "../HtmlRichContent";
import type { HighlightItem } from "../types";
import { WebMediaGallery } from "./WebMediaGallery";
import {
  WebAudioPlayerView,
  WebHashtagBar,
  WebQuotedPostCardView,
  WebSharedLinkCardView,
} from "./WebSocialCards";
import { WebVideoPlayer } from "./WebVideoPlayer";

interface WebSectionUnitProps {
  section: RenderedSection;
  meta?: WebSectionMeta;
  webKind: WebArchetype;
  documentId?: string;
  documentTitle?: string;
  sectionHighlights?: HighlightItem[];
  activeHighlightId?: string | null;
  searchQuery?: string;
  activeSearchIndex?: number;
  noteCount: number;
  isFlashed: boolean;
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onOpenLightbox?: (images: WebMediaItem[], index: number) => void;
  documentGallery?: WebMediaItem[];
  onQuickNote?: (unitIndex: number) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
  onNavigateUnit?: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number, overrideScope?: "unit" | "book") => void;
  onCreateFlashcard?: (front: string, back: string, unitIndex: number) => void;
}

function resolveSectionGallery(meta?: WebSectionMeta): WebMediaItem[] {
  if (meta?.mediaItems && meta.mediaItems.length > 0) return meta.mediaItems;
  if (meta?.mediaUrls && meta.mediaUrls.length > 0) {
    return meta.mediaUrls.map((src) => ({ src }));
  }
  return [];
}

function stripGalleryFiguresFromHtml(html: string, gallery: WebMediaItem[]): string {
  if (!html || gallery.length === 0) return html;
  const srcs = new Set(gallery.map((g) => g.src));
  return html.replace(
    /<figure\b[^>]*>\s*<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*\/?>\s*<\/figure>/gi,
    (full, dSrc?: string, sSrc?: string) => {
      const raw = (dSrc || sSrc || "").replace(/&amp;/g, "&");
      return srcs.has(raw) ? "" : full;
    }
  ).trim();
}

function handleSectionInteraction(
  e: React.MouseEvent<HTMLDivElement>,
  meta: WebSectionMeta | undefined,
  documentGallery: WebMediaItem[] | undefined,
  sectionHighlights: HighlightItem[] | undefined,
  onOpenLightbox?: (images: WebMediaItem[], index: number) => void,
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void
) {
  const sel = window.getSelection();
  const hasSelection = Boolean(sel && !sel.isCollapsed && sel.toString().trim());

  const img = (e.target as HTMLElement | null)?.closest<HTMLImageElement>("img");
  if (img && onOpenLightbox && !hasSelection) {
    const src = img.getAttribute("src") || "";
    if (src) {
      const sectionGallery = resolveSectionGallery(meta);
      const baseGallery =
        sectionGallery.length > 0
          ? sectionGallery
          : documentGallery && documentGallery.length > 0
            ? documentGallery
            : [{ src, alt: img.getAttribute("alt") || undefined }];
      const idx = baseGallery.findIndex((g) => g.src === src);
      if (idx >= 0) {
        onOpenLightbox(baseGallery, idx);
      } else {
        onOpenLightbox([{ src, alt: img.getAttribute("alt") || undefined }, ...baseGallery], 0);
      }
      return;
    }
  }

  const anchor = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>("a[href]");
  if (anchor) {
    e.preventDefault();
    if (hasSelection) return;
    const href = (anchor.getAttribute("href") || "").trim();
    if (/^(https?:|mailto:)/i.test(href)) {
      window.open(href, "_blank", "noopener,noreferrer");
    }
    return;
  }

  if (!onInspectHighlight || !sectionHighlights?.length || hasSelection) return;
  const mark = (e.target as HTMLElement | null)?.closest<HTMLElement>("mark[data-hl-id]");
  if (!mark) return;
  const found = sectionHighlights.find((h) => h.id === mark.getAttribute("data-hl-id"));
  if (!found) return;
  e.stopPropagation();
  const box = mark.getBoundingClientRect();
  onInspectHighlight(found, {
    top: box.top,
    left: box.left,
    width: box.width,
    height: box.height,
  });
}

function getSectionCardStyle(
  isFlashed: boolean,
  isAccepted: boolean,
  isOp: boolean,
  indentPx: number
): React.CSSProperties {
  const borderColor = isFlashed
    ? "var(--accent)"
    : isAccepted
      ? "#10b981"
      : isOp
        ? "var(--border-strong)"
        : "var(--border-subtle)";
  const backgroundColor = isFlashed
    ? "var(--accent-soft)"
    : isAccepted
      ? "color-mix(in srgb, #10b981 6%, var(--bg-elevated))"
      : "var(--bg-elevated)";
  return {
    marginLeft: indentPx ? `${indentPx}px` : undefined,
    contentVisibility: "auto",
    containIntrinsicSize: "auto 240px",
    borderColor,
    backgroundColor,
    boxShadow: isFlashed ? "0 0 0 2px var(--accent)" : undefined,
  };
}

const WebSectionHeader = React.memo(function WebSectionHeader({
  section,
  meta,
  isDiscussion,
  isOp,
  isAccepted,
  noteCount,
  hlCount,
  collapsed,
  onToggleCollapse,
  onQuickNote,
}: {
  section: RenderedSection;
  meta?: WebSectionMeta;
  isDiscussion: boolean;
  isOp: boolean;
  isAccepted: boolean;
  noteCount: number;
  hlCount: number;
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onQuickNote?: (unitIndex: number) => void;
}) {
  const { t } = useApp();
  const badgeBg = isAccepted ? "#10b981" : isOp ? "var(--accent)" : "var(--bg-secondary)";
  const badgeColor = isAccepted || isOp ? "#fff" : "var(--text-secondary)";
  const badgeText = isOp
    ? t("webOriginalPost")
    : isAccepted
      ? t("webAcceptedAnswer")
      : section.unitLabel;

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-xs font-sans select-none"
      style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {isDiscussion && !isOp && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="cursor-pointer rounded p-0.5 text-text-muted hover:bg-bg-secondary hover:text-text-primary"
            title={collapsed ? t("webShowReplies") : t("webHideReplies")}
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        )}

        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold"
          style={{ backgroundColor: badgeBg, color: badgeColor }}
        >
          {isAccepted && <CheckCircle2 className="h-3 w-3" />}
          {badgeText}
        </span>

        {meta?.author && (
          <span className="inline-flex items-center gap-1 font-semibold text-text-primary">
            <User className="h-3 w-3 opacity-70" />
            <span className="truncate max-w-[180px]">{meta.author}</span>
          </span>
        )}

        {meta?.isOp && !isOp && (
          <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-accent">
            OP
          </span>
        )}

        {meta?.authorBadge && meta.authorBadge !== "OP" && meta.authorBadge !== "Accepted" && (
          <span className="rounded-md border border-border-subtle bg-bg-secondary px-1.5 py-0.5 text-[10px] font-medium">
            {meta.authorBadge}
          </span>
        )}

        {meta?.score !== undefined && (
          <span className="inline-flex items-center gap-0.5 rounded-md bg-bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-text-primary">
            <ArrowBigUp className="h-3.5 w-3.5 text-accent" />
            {meta.score}
          </span>
        )}

        {meta?.timestamp && (
          <span className="inline-flex items-center gap-1 text-[11px] text-text-muted">
            <Clock className="h-3 w-3" />
            {meta.timestamp.slice(0, 16).replace("T", " ")}
          </span>
        )}

        {!isDiscussion && section.heading && section.heading !== section.unitLabel && (
          <span className="truncate font-medium text-text-primary">{section.heading}</span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2 text-[11px]">
        {noteCount > 0 && (
          <span className="inline-flex items-center gap-0.5 font-medium text-accent">
            <StickyNote className="h-3 w-3" />
            {noteCount}
          </span>
        )}
        {hlCount > 0 && <span className="text-accent">{hlCount} hl</span>}
        {onQuickNote && (
          <button
            type="button"
            onClick={() => onQuickNote(section.unitIndex)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border-subtle bg-bg-primary px-2 py-0.5 text-[10.5px] font-medium text-text-secondary opacity-80 transition-opacity group-hover:opacity-100 hover:border-accent hover:text-accent"
          >
            <MessageSquare className="h-2.5 w-2.5" />
            <span>+ Note</span>
          </button>
        )}
      </div>
    </div>
  );
});

export const WebSectionUnit = React.memo(function WebSectionUnit({
  section,
  meta,
  webKind,
  documentId,
  documentTitle,
  sectionHighlights,
  activeHighlightId,
  searchQuery = "",
  activeSearchIndex = -1,
  noteCount,
  isFlashed,
  collapsed,
  onToggleCollapse,
  onOpenLightbox,
  documentGallery,
  onQuickNote,
  onInspectHighlight,
  onNavigateUnit,
  onAskTutor,
  onCreateFlashcard,
}: WebSectionUnitProps) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const galleryItems = resolveSectionGallery(meta);
  const proseHtml = stripGalleryFiguresFromHtml(section.content, galleryItems);

  useLayoutEffect(() => {
    const container = contentRef.current;
    if (!container || collapsed) return;
    applyUnitDomDecorations(container, {
      highlights: sectionHighlights,
      activeHighlightId,
      searchQuery,
      activeSearchIndexInUnit: activeSearchIndex,
    });
    return () => {
      unwrapManagedMarks(container);
    };
  }, [
    proseHtml,
    sectionHighlights,
    activeHighlightId,
    searchQuery,
    activeSearchIndex,
    collapsed,
  ]);

  const isDiscussion = webKind === "forum" || webKind === "qa" || webKind === "social";
  const isOp = meta?.role === "op";
  const isAccepted = meta?.role === "accepted_answer";
  const depth = Math.min(3, Math.max(0, meta?.depth || 0));
  const indentPx = isDiscussion && !isOp ? depth * 20 : 0;
  const hlCount = sectionHighlights?.length || 0;

  return (
    <section
      data-unit-index={section.unitIndex}
      data-unit-label={section.unitLabel}
      className="group mb-5 rounded-2xl border transition-all"
      style={getSectionCardStyle(isFlashed, isAccepted, isOp, indentPx)}
    >
      <WebSectionHeader
        section={section}
        meta={meta}
        isDiscussion={isDiscussion}
        isOp={isOp}
        isAccepted={isAccepted}
        noteCount={noteCount}
        hlCount={hlCount}
        collapsed={collapsed}
        onToggleCollapse={onToggleCollapse}
        onQuickNote={onQuickNote}
      />

      {!collapsed && (
        <div className="px-4 py-3.5 sm:px-5">
          {proseHtml && (
            <div
              ref={contentRef}
              onClick={(e) =>
                handleSectionInteraction(
                  e,
                  meta,
                  documentGallery,
                  sectionHighlights,
                  onOpenLightbox,
                  onInspectHighlight
                )
              }
              className="[&_img]:cursor-zoom-in [&_img]:rounded-xl [&_mark.pw-hashtag]:rounded [&_mark.pw-hashtag]:bg-accent-soft [&_mark.pw-hashtag]:px-1 [&_mark.pw-hashtag]:font-medium [&_mark.pw-hashtag]:text-accent"
            >
              <HtmlRichContent
                html={proseHtml}
                documentId={documentId}
                documentTitle={section.heading || documentTitle}
                unitIndex={section.unitIndex}
                onNavigateUnit={onNavigateUnit}
                onAskTutor={onAskTutor}
                onCreateFlashcard={onCreateFlashcard}
              />
            </div>
          )}

          {meta?.videos && meta.videos.length > 0 && (
            <WebVideoPlayer videos={meta.videos} />
          )}

          {meta?.audios && meta.audios.length > 0 && (
            <WebAudioPlayerView audios={meta.audios} />
          )}

          {galleryItems.length > 0 && onOpenLightbox && (
            <WebMediaGallery
              images={galleryItems}
              onOpenLightbox={onOpenLightbox}
            />
          )}

          {meta?.quotedPost && (
            <WebQuotedPostCardView quote={meta.quotedPost} />
          )}

          {meta?.sharedLink && (
            <WebSharedLinkCardView card={meta.sharedLink} />
          )}

          {meta?.hashtags && meta.hashtags.length > 0 && (
            <WebHashtagBar hashtags={meta.hashtags} />
          )}
        </div>
      )}
    </section>
  );
});
