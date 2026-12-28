"use client";

import React, { useState } from "react";
import { ArrowUpRight, BookOpenCheck, Calendar, FileText, Globe, Search, ShieldCheck } from "lucide-react";
import type { ChatWebSource } from "../types";

interface WebSourcesBarProps {
  sources: ChatWebSource[];
  searchQueries?: string[];
  locale?: "vi" | "en";
}

function getHostname(src: ChatWebSource): string {
  if (src.domain) return src.domain;
  try {
    return new URL(src.url).hostname.replace(/^www\./, "");
  } catch {
    return src.url;
  }
}

const CATEGORY_BADGES: Record<
  NonNullable<ChatWebSource["category"]>,
  { vi: string; en: string; className: string }
> = {
  official: {
    vi: "Chính thức",
    en: "Official",
    className: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  },
  academic: {
    vi: "Học thuật",
    en: "Academic",
    className: "bg-violet-500/12 text-violet-700 dark:text-violet-300",
  },
  docs: {
    vi: "Tài liệu",
    en: "Docs",
    className: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
  news: {
    vi: "Tin tức",
    en: "News",
    className: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
  },
  reference: {
    vi: "Tham khảo",
    en: "Reference",
    className: "bg-blue-500/12 text-blue-700 dark:text-blue-300",
  },
  community: {
    vi: "Cộng đồng",
    en: "Community",
    className: "bg-zinc-500/12 text-zinc-600 dark:text-zinc-300",
  },
  web: {
    vi: "Web",
    en: "Web",
    className: "bg-zinc-500/10 text-zinc-500 dark:text-zinc-400",
  },
};

function getReadStatusLabel(
  status: ChatWebSource["readStatus"],
  locale: "vi" | "en"
): string | null {
  if (status === "pdf") return "PDF";
  if (status === "playwright") return locale === "vi" ? "Đã đọc (SPA)" : "Read (SPA)";
  if (status === "full") return locale === "vi" ? "Đã đọc" : "Read";
  return null;
}

export const WebSourcesBar = React.memo(function WebSourcesBar({
  sources,
  searchQueries,
  locale = "vi",
}: WebSourcesBarProps) {
  const [expanded, setExpanded] = useState(false);
  if (sources.length === 0 && (!searchQueries || searchQueries.length === 0)) {
    return null;
  }

  const deepReadCount = sources.filter(
    (s) => s.readStatus === "full" || s.readStatus === "pdf" || s.readStatus === "playwright"
  ).length;
  const visibleQueries = expanded
    ? searchQueries ?? []
    : (searchQueries ?? []).slice(0, 3);
  const visibleSources = expanded ? sources : sources.slice(0, 6);
  const hiddenCount =
    Math.max(0, sources.length - visibleSources.length) +
    Math.max(0, (searchQueries?.length ?? 0) - visibleQueries.length);

  return (
    <div className="mt-3 space-y-2 not-prose">
      {/* Header + DeepSeek-style search stats + query pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold"
          style={{ color: "var(--text-secondary)" }}
        >
          <Globe className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>
            {locale === "vi"
              ? `Nguồn tham khảo (${sources.length})`
              : `Sources (${sources.length})`}
          </span>
          {deepReadCount > 0 && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <BookOpenCheck className="h-2.5 w-2.5" />
              {locale === "vi"
                ? `Đã đọc sâu ${deepReadCount}`
                : `Deep-read ${deepReadCount}`}
            </span>
          )}
        </span>

        {searchQueries &&
          searchQueries.length > 0 &&
          visibleQueries.map((q) => (
            <span
              key={q}
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px]"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <Search className="h-2.5 w-2.5 opacity-70" />
              <span className="truncate max-w-[180px]">{q}</span>
            </span>
          ))}
      </div>

      {/* DeepSeek / Perplexity-style scannable source cards */}
      {sources.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {visibleSources.map((src, idx) => {
            const host = getHostname(src);
            const title =
              src.title && src.title !== src.url ? src.title : host;
            const catMeta =
              src.category && src.category !== "web"
                ? CATEGORY_BADGES[src.category]
                : null;
            const readLabel = getReadStatusLabel(src.readStatus, locale);
            const isPdf = src.readStatus === "pdf";

            return (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col justify-between gap-1.5 rounded-xl border p-2.5 transition-all hover:shadow-xs hover:border-[var(--border-strong)]"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  textDecoration: "none",
                }}
                title={src.snippet ? `${title}\n${src.snippet}` : title}
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <div
                      className="line-clamp-2 text-[12px] font-medium leading-snug group-hover:text-[var(--accent)] transition-colors"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {title}
                    </div>
                    <ArrowUpRight
                      className="h-3 w-3 mt-0.5 shrink-0 opacity-40 group-hover:opacity-90 transition-opacity"
                      style={{ color: "var(--text-muted)" }}
                    />
                  </div>

                  {src.snippet && (
                    <p
                      className="line-clamp-2 text-[10.5px] leading-relaxed"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {src.snippet}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  {(catMeta || readLabel || src.publishedDate) && (
                    <div className="flex flex-wrap items-center gap-1 text-[9.5px]">
                      {catMeta && (
                        <span
                          className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium ${catMeta.className}`}
                        >
                          {src.category === "official" && (
                            <ShieldCheck className="h-2.5 w-2.5" />
                          )}
                          {locale === "vi" ? catMeta.vi : catMeta.en}
                        </span>
                      )}
                      {readLabel && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {isPdf && <FileText className="h-2.5 w-2.5" />}
                          {readLabel}
                        </span>
                      )}
                      {src.publishedDate && (
                        <span
                          className="inline-flex items-center gap-0.5 font-mono"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <Calendar className="h-2.5 w-2.5 opacity-70" />
                          {src.publishedDate}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 text-[10.5px] min-w-0">
                    <span
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full font-mono text-[9.5px] font-semibold shrink-0"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      {idx + 1}
                    </span>
                    <span
                      className="truncate font-mono"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {host}
                    </span>
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      )}

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="rounded-full border px-2.5 py-1 text-[10.5px] font-medium cursor-pointer"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          {locale === "vi"
            ? `Xem thêm ${hiddenCount} mục`
            : `Show ${hiddenCount} more`}
        </button>
      )}
      {expanded && (sources.length > 6 || (searchQueries?.length ?? 0) > 3) && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="rounded-full border px-2.5 py-1 text-[10.5px] font-medium cursor-pointer"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          {locale === "vi" ? "Thu gọn" : "Show less"}
        </button>
      )}
    </div>
  );
});
