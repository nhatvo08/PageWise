"use client";

import React, { useLayoutEffect, useRef } from "react";
import {
  BookOpen,
  Calendar,
  Clock,
  ExternalLink,
  Eye,
  Heart,
  MessageSquare,
  RefreshCw,
  Share2,
  StickyNote,
} from "lucide-react";
import type { WebDocumentMeta, WebMediaItem, WebSectionMeta, WebVideoItem } from "@/core";
import { useApp } from "@/components/providers/AppProvider";
import type { RenderedSection } from "@/lib/adapters/types";
import { applyUnitDomDecorations, unwrapManagedMarks } from "../dom-highlights";
import type { HighlightAnchorRect } from "../HighlightPopover";
import { HtmlRichContent } from "../HtmlRichContent";
import type { HighlightItem } from "../types";
import { formatCompactStat, formatReadableDate } from "./WebHeaderCard";
import { formatPlatformBadge, webKindTranslationKey } from "./platform-meta";
import { WebMediaGallery } from "./WebMediaGallery";
import {
  WebAudioPlayerView,
  WebHashtagBar,
  WebQuotedPostCardView,
  WebSharedLinkCardView,
} from "./WebSocialCards";
import { formatVideoDuration, WebVideoPlayer } from "./WebVideoPlayer";

interface WebHeroCardProps {
  documentId?: string;
  documentTitle?: string;
  author?: string;
  webMeta: WebDocumentMeta;
  section: RenderedSection;
  meta?: WebSectionMeta;
  sourceUrl?: string | null;
  sectionHighlights?: HighlightItem[];
  activeHighlightId?: string | null;
  searchQuery?: string;
  activeSearchIndex?: number;
  noteCount: number;
  isFlashed: boolean;
  refreshing: boolean;
  refreshMsg: string | null;
  onRefresh: () => void;
  onCleanMode: () => void;
  onOpenLightbox: (images: WebMediaItem[], index: number) => void;
  onQuickNote?: (unitIndex: number) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
  onNavigateUnit?: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number, overrideScope?: "unit" | "book") => void;
  onCreateFlashcard?: (front: string, back: string, unitIndex: number) => void;
}

function getInitials(name?: string): string {
  const clean = (name || "").replace(/^[@u/]+/, "").trim();
  if (!clean) return "W";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
}

function stripRawUrlOnlyCaption(html: string, sourceUrl?: string | null): string {
  const plain = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!plain) return "";
  if (sourceUrl && plain === sourceUrl.trim()) return "";
  if (/^https?:\/\/\S+$/i.test(plain)) return "";
  return html;
}

function stripGalleryFigures(html: string, gallery: WebMediaItem[]): string {
  if (!html || gallery.length === 0) return html;
  const srcs = new Set(gallery.map((g) => g.src));
  return html
    .replace(
      /<figure\b[^>]*>\s*<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*\/?>\s*<\/figure>/gi,
      (full, dSrc?: string, sSrc?: string) => {
        const raw = (dSrc || sSrc || "").replace(/&amp;/g, "&");
        return srcs.has(raw) ? "" : full;
      }
    )
    .trim();
}

function collectHeroVideos(webMeta: WebDocumentMeta, meta?: WebSectionMeta): WebVideoItem[] {
  const list = [...(meta?.videos || []), ...(webMeta.videos || [])];
  const seen = new Set<string>();
  return list.filter((v) => {
    const key = v.src || v.embedUrl || "";
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function EngagementBar({ webMeta }: { webMeta: WebDocumentMeta }) {
  const { t } = useApp();
  const s = webMeta.stats;
  if (!s) return null;
  const hasAny =
    (s.views ?? 0) > 0 || (s.likes ?? 0) > 0 || (s.comments ?? 0) > 0 || (s.shares ?? 0) > 0;
  if (!hasAny) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 font-sans text-xs">
      {s.views !== undefined && s.views > 0 && (
        <span className="inline-flex items-center gap-1 rounded-lg bg-bg-secondary px-2.5 py-1 font-medium text-text-primary">
          <Eye className="h-3.5 w-3.5 text-accent" />
          {formatCompactStat(s.views)}
          <span className="text-text-secondary">{t("webViewsCount")}</span>
        </span>
      )}
      {s.likes !== undefined && s.likes > 0 && (
        <span className="inline-flex items-center gap-1 rounded-lg bg-bg-secondary px-2.5 py-1 font-medium text-text-primary">
          <Heart className="h-3.5 w-3.5 text-rose-500" />
          {formatCompactStat(s.likes)}
        </span>
      )}
      {s.comments !== undefined && s.comments > 0 && (
        <span className="inline-flex items-center gap-1 rounded-lg bg-bg-secondary px-2.5 py-1 font-medium text-text-primary">
          <MessageSquare className="h-3.5 w-3.5 text-accent" />
          {formatCompactStat(s.comments)}
          <span className="text-text-secondary">{t("webCommentsCount")}</span>
        </span>
      )}
      {s.shares !== undefined && s.shares > 0 && (
        <span className="inline-flex items-center gap-1 rounded-lg bg-bg-secondary px-2.5 py-1 font-medium text-text-primary">
          <Share2 className="h-3.5 w-3.5 text-emerald-500" />
          {formatCompactStat(s.shares)}
          <span className="text-text-secondary">{t("webSharesCount")}</span>
        </span>
      )}
    </div>
  );
}

function ReelInfoPanel({ props, galleryItems, isMediaHero, canRefresh, durationLabel }: {
  props: WebHeroCardProps;
  galleryItems: WebMediaItem[];
  isMediaHero: boolean;
  canRefresh: boolean;
  durationLabel: ReturnType<typeof formatVideoDuration>;
}) {
  const {
    documentId, documentTitle, author, webMeta, section, meta, sourceUrl, sectionHighlights,
    activeHighlightId, searchQuery = "", activeSearchIndex = -1, noteCount,
    refreshing, refreshMsg, onRefresh, onCleanMode, onQuickNote, onInspectHighlight,
    onNavigateUnit, onAskTutor, onCreateFlashcard,
  } = props;
  const { t } = useApp();
  const contentRef = useRef<HTMLDivElement | null>(null);
  const badge = formatPlatformBadge(webMeta.platform, webMeta.domain);
  const rawProse = stripGalleryFigures(section.content, galleryItems);
  const proseHtml = isMediaHero ? stripRawUrlOnlyCaption(rawProse, sourceUrl) : rawProse;
  const displayAuthor = meta?.author || author || webMeta.siteName || webMeta.domain;
  const readableDate = formatReadableDate(meta?.timestamp || webMeta.publishedAt);
  const hlCount = sectionHighlights?.length || 0;

  useLayoutEffect(() => {
    const container = contentRef.current;
    if (!container) return;
    applyUnitDomDecorations(container, {
      highlights: sectionHighlights,
      activeHighlightId,
      searchQuery,
      activeSearchIndexInUnit: activeSearchIndex,
    });
    return () => unwrapManagedMarks(container);
  }, [proseHtml, sectionHighlights, activeHighlightId, searchQuery, activeSearchIndex]);

  const handleProseClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const sel = window.getSelection();
    const hasSelection = Boolean(sel && !sel.isCollapsed && sel.toString().trim());
    const anchor = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>("a[href]");
    if (anchor) {
      e.preventDefault();
      if (!hasSelection) {
        const href = (anchor.getAttribute("href") || "").trim();
        if (/^(https?:|mailto:)/i.test(href)) window.open(href, "_blank", "noopener,noreferrer");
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
    onInspectHighlight(found, { top: box.top, left: box.left, width: box.width, height: box.height });
  };

  const showSeparateTitle = Boolean(
    documentTitle &&
      proseHtml &&
      !proseHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().startsWith(documentTitle.replace(/…$/, "").slice(0, 48))
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-xs"
            style={{ backgroundColor: badge.color }}
          >
            {getInitials(displayAuthor)}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate font-sans text-sm font-bold text-text-primary">
                {displayAuthor}
              </span>
              {meta?.authorHandle && (
                <span className="font-sans text-xs text-text-muted">{meta.authorHandle}</span>
              )}
              <span
                className="inline-flex items-center rounded-full px-2 py-0.5 font-sans text-[10.5px] font-semibold text-white"
                style={{ backgroundColor: badge.color }}
              >
                {badge.label}
              </span>
              <span className="rounded-full bg-bg-secondary px-2 py-0.5 font-sans text-[10.5px] font-medium text-text-secondary">
                {t(webKindTranslationKey(webMeta.kind))}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-sans text-[11.5px] text-text-muted">
              {webMeta.groupName && <span className="truncate max-w-[220px]">{webMeta.groupName}</span>}
              {readableDate && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {readableDate}
                </span>
              )}
              {durationLabel && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {durationLabel}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-sans">
          {noteCount > 0 && (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-accent">
              <StickyNote className="h-3 w-3" />
              {noteCount}
            </span>
          )}
          {hlCount > 0 && <span className="text-[11px] text-accent">{hlCount} hl</span>}
          {onQuickNote && (
            <button
              type="button"
              onClick={() => onQuickNote(section.unitIndex)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1 text-xs font-medium text-text-secondary hover:border-accent hover:text-accent"
            >
              <MessageSquare className="h-3 w-3" />
              <span>+ Note</span>
            </button>
          )}
          {canRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              title={t("webRefreshBtn")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-bg-secondary px-2.5 py-1 text-xs font-medium text-text-secondary hover:border-accent hover:text-accent disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">
                {refreshing ? t("webRefreshing") : t("webRefreshBtn")}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onCleanMode}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-bg-secondary px-2.5 py-1 text-xs font-medium text-text-secondary hover:border-accent hover:text-accent"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("webCleanMode")}</span>
          </button>
        </div>
      </div>

      {refreshMsg && (
        <p className="rounded-lg bg-bg-secondary px-3 py-1.5 font-sans text-xs text-text-secondary">
          {refreshMsg}
        </p>
      )}

      {(showSeparateTitle || (isMediaHero && documentTitle)) && (
        <h1 className="font-sans text-lg leading-snug font-bold text-text-primary sm:text-xl">
          {documentTitle}
        </h1>
      )}

      {proseHtml && (
        <div
          ref={contentRef}
          onClick={handleProseClick}
          className="[&_img]:cursor-zoom-in [&_img]:rounded-xl [&_mark.pw-hashtag]:rounded [&_mark.pw-hashtag]:bg-accent-soft [&_mark.pw-hashtag]:px-1 [&_mark.pw-hashtag]:font-medium [&_mark.pw-hashtag]:text-accent"
        >
          <HtmlRichContent
            html={proseHtml}
            documentId={documentId}
            documentTitle={documentTitle}
            unitIndex={section.unitIndex}
            onNavigateUnit={onNavigateUnit}
            onAskTutor={onAskTutor}
            onCreateFlashcard={onCreateFlashcard}
          />
        </div>
      )}

      {meta?.hashtags && meta.hashtags.length > 0 && <WebHashtagBar hashtags={meta.hashtags} />}

      {meta?.quotedPost && <WebQuotedPostCardView quote={meta.quotedPost} />}
      {meta?.sharedLink && <WebSharedLinkCardView card={meta.sharedLink} />}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 font-sans">
        <EngagementBar webMeta={webMeta} />
        {sourceUrl && /^https?:\/\//i.test(sourceUrl) && (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-accent no-underline hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>{t("webOpenOriginal")}</span>
          </a>
        )}
      </div>
    </div>
  );
}

/**
 * Adaptive Smart Card for Reels, Videos, and single-unit Social Posts.
 * - Vertical 9:16 Reels render as a 2-column Studio Theater on desktop (player + info/caption/notes).
 * - Landscape Videos render as a full-width Cinema Theater with integrated metadata & caption.
 * - Social Posts render as a cohesive editorial card with avatar chip, prose, mosaic gallery & stats.
 */
export const WebReelTheater = React.memo(function WebReelTheater(props: WebHeroCardProps) {
  const {
    documentId, webMeta, section, meta, sourceUrl, isFlashed, refreshing, onRefresh, onOpenLightbox,
  } = props;
  const videos = collectHeroVideos(webMeta, meta);
  const primaryVideo = videos[0];
  const isVerticalReel = Boolean(primaryVideo && primaryVideo.aspectRatio === "9:16");
  const isMediaHero = videos.length > 0 && webMeta.kind === "media";

  const galleryItems: WebMediaItem[] =
    meta?.mediaItems && meta.mediaItems.length > 0
      ? meta.mediaItems
      : meta?.mediaUrls && meta.mediaUrls.length > 0
        ? meta.mediaUrls.map((src) => ({ src }))
        : [];
  const durationLabel = formatVideoDuration(primaryVideo?.durationSeconds);
  const canRefresh = Boolean(
    sourceUrl &&
      documentId &&
      webMeta.captureSource !== "clipper" &&
      webMeta.captureSource !== "mhtml"
  );
  const infoPanel = <ReelInfoPanel {...{ props, galleryItems, isMediaHero, canRefresh, durationLabel }} />;

  return (
    <article
      data-unit-index={section.unitIndex}
      data-unit-label={section.unitLabel}
      className="mb-6 rounded-2xl border bg-bg-elevated p-4 shadow-xs transition-all sm:p-5"
      style={{
        borderColor: isFlashed ? "var(--accent)" : "var(--border-strong)",
        boxShadow: isFlashed ? "0 0 0 2px var(--accent)" : undefined,
      }}
    >
      {isVerticalReel && videos.length > 0 ? (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(280px,360px)_1fr]">
          <WebVideoPlayer
            videos={videos}
            theaterMode
            onRefreshSource={canRefresh ? onRefresh : undefined}
            refreshing={refreshing}
          />
          {infoPanel}
        </div>
      ) : (
        <div className="space-y-4">
          {isMediaHero && videos.length > 0 && (
            <WebVideoPlayer
              videos={videos}
              theaterMode
              onRefreshSource={canRefresh ? onRefresh : undefined}
              refreshing={refreshing}
            />
          )}

          {infoPanel}

          {!isMediaHero && videos.length > 0 && (
            <WebVideoPlayer
              videos={videos}
              onRefreshSource={canRefresh ? onRefresh : undefined}
              refreshing={refreshing}
            />
          )}

          {(meta?.audios?.length || webMeta.audios?.length) ? (
            <WebAudioPlayerView audios={meta?.audios || webMeta.audios || []} />
          ) : null}

          {galleryItems.length > 0 && (
            <WebMediaGallery images={galleryItems} onOpenLightbox={onOpenLightbox} />
          )}
        </div>
      )}
    </article>
  );
});
