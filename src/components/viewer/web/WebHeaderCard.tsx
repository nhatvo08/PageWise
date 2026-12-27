"use client";

import React from "react";
import {
  BookOpen,
  Clock,
  ExternalLink,
  Filter,
  Loader2,
  MessageSquare,
  RefreshCw,
  Sparkles,
  User,
} from "lucide-react";
import type { WebDocumentMeta } from "@/core";
import { useApp } from "@/components/providers/AppProvider";
import { formatPlatformBadge, webKindTranslationKey } from "./platform-meta";

export type ThreadFilter = "all" | "top" | "op";
export type ThreadSort = "default" | "score";

interface WebHeaderCardProps {
  documentId?: string;
  documentTitle?: string;
  author?: string;
  webMeta: WebDocumentMeta;
  sourceUrl?: string | null;
  isDiscussion: boolean;
  summaryLoading: boolean;
  refreshing: boolean;
  refreshMsg: string | null;
  threadFilter: ThreadFilter;
  threadSort: ThreadSort;
  onSummarize: () => void;
  onRefresh: () => void;
  onCleanMode: () => void;
  onThreadFilterChange: (f: ThreadFilter) => void;
  onThreadSortChange: (s: ThreadSort) => void;
}

export function WebHeaderCard({
  documentId,
  documentTitle,
  author,
  webMeta,
  sourceUrl,
  isDiscussion,
  summaryLoading,
  refreshing,
  refreshMsg,
  threadFilter,
  threadSort,
  onSummarize,
  onRefresh,
  onCleanMode,
  onThreadFilterChange,
  onThreadSortChange,
}: WebHeaderCardProps) {
  const { t } = useApp();
  const badge = formatPlatformBadge(webMeta.platform, webMeta.domain);
  const canRefresh = Boolean(
    sourceUrl &&
      documentId &&
      webMeta.captureSource !== "clipper" &&
      webMeta.captureSource !== "mhtml"
  );

  return (
    <>
      <header className="mb-5 rounded-2xl border border-border-subtle bg-bg-elevated p-4 font-sans shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
              style={{ backgroundColor: badge.color }}
            >
              {badge.label}
            </span>
            <span className="rounded-full bg-bg-secondary px-2 py-0.5 text-[11px] font-medium text-text-secondary">
              {t(webKindTranslationKey(webMeta.kind))}
            </span>
            {webMeta.groupName && (
              <span className="truncate max-w-[200px] text-text-secondary">
                · {webMeta.groupName}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isDiscussion && documentId && (
              <button
                type="button"
                onClick={onSummarize}
                disabled={summaryLoading}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground hover:bg-accent-hover disabled:opacity-60"
              >
                {summaryLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{t("webSummarizeDiscussion")}</span>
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
              <span>{t("webCleanMode")}</span>
            </button>
          </div>
        </div>

        {documentTitle && (
          <h1 className="mt-3 text-lg leading-snug font-bold text-text-primary sm:text-xl">
            {documentTitle}
          </h1>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-text-secondary">
          {author && (
            <span className="inline-flex items-center gap-1">
              <User className="h-3.5 w-3.5 opacity-70" />
              {author}
            </span>
          )}
          {webMeta.readingTimeMinutes && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 opacity-70" />
              {webMeta.readingTimeMinutes} {t("webReadingMin")}
            </span>
          )}
          {webMeta.stats?.comments !== undefined && webMeta.stats.comments > 0 && (
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="h-3.5 w-3.5 opacity-70" />
              {webMeta.stats.comments} {t("webCommentsCount")}
            </span>
          )}
          {sourceUrl && /^https?:\/\//i.test(sourceUrl) && (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-accent no-underline hover:underline"
            >
              <ExternalLink className="h-3 w-3" />
              <span className="truncate max-w-[240px]">{webMeta.domain}</span>
            </a>
          )}
        </div>

        {refreshMsg && (
          <p className="mt-2 rounded-lg bg-bg-secondary px-2.5 py-1.5 text-xs text-text-secondary">
            {refreshMsg}
          </p>
        )}
      </header>

      {isDiscussion && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-bg-secondary/60 px-3 py-2 font-sans text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-text-muted" />
            {(["all", "top", "op"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onThreadFilterChange(f)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  threadFilter === f
                    ? "bg-accent text-accent-foreground"
                    : "text-text-secondary hover:bg-bg-elevated"
                }`}
              >
                {t(
                  f === "all"
                    ? "webFilterAll"
                    : f === "top"
                      ? "webFilterTop"
                      : "webFilterOpOnly"
                )}
              </button>
            ))}
          </div>
          <select
            aria-label="Sort comments"
            value={threadSort}
            onChange={(e) => onThreadSortChange(e.target.value as ThreadSort)}
            className="rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1 text-xs outline-none focus:border-accent"
          >
            <option value="default">{t("webSortDefault")}</option>
            <option value="score">{t("webSortTopVotes")}</option>
          </select>
        </div>
      )}
    </>
  );
}
