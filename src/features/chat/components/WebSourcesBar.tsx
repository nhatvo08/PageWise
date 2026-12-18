"use client";

import React, { useState } from "react";
import { ArrowUpRight, Globe, Search } from "lucide-react";
import type { ChatWebSource } from "../types";

interface WebSourcesBarProps {
  sources: ChatWebSource[];
  searchQueries?: string[];
  locale?: "vi" | "en";
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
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
  const visibleQueries = expanded
    ? searchQueries ?? []
    : (searchQueries ?? []).slice(0, 3);
  const visibleSources = expanded ? sources : sources.slice(0, 6);
  const hiddenCount =
    Math.max(0, sources.length - visibleSources.length) +
    Math.max(0, (searchQueries?.length ?? 0) - visibleQueries.length);

  return (
    <div className="mt-3 space-y-2 not-prose">
      {/* Header + Search query pills */}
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

      {/* Perplexity-style scannable source cards */}
      {sources.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {visibleSources.map((src, idx) => {
            const host = getHostname(src.url);
            const title =
              src.title && src.title !== src.url ? src.title : host;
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
                title={src.title || src.url}
              >
                <div
                  className="line-clamp-2 text-[12px] font-medium leading-snug group-hover:text-[var(--accent)] transition-colors"
                  style={{ color: "var(--text-primary)" }}
                >
                  {title}
                </div>
                <div className="flex items-center justify-between gap-1.5 text-[10.5px]">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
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
                  </span>
                  <ArrowUpRight
                    className="h-3 w-3 shrink-0 opacity-40 group-hover:opacity-90 transition-opacity"
                    style={{ color: "var(--text-muted)" }}
                  />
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
