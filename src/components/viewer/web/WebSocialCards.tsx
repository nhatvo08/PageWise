"use client";

import React from "react";
import { ExternalLink, Headphones, Link2, Quote } from "lucide-react";
import type { WebAudioItem, WebQuotedPost, WebSharedLinkCard } from "@/core";
import { useApp } from "@/components/providers/AppProvider";

export function WebSharedLinkCardView({ card }: { card: WebSharedLinkCard }) {
  const { t } = useApp();
  if (!card.url || !/^https?:\/\//i.test(card.url)) return null;
  return (
    <a
      href={card.url}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-3 flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-secondary/50 font-sans no-underline transition-colors hover:border-accent sm:flex-row"
    >
      {card.image && (
        <div className="h-32 w-full shrink-0 overflow-hidden bg-bg-secondary sm:h-auto sm:w-40">
          <img
            src={card.image}
            alt={card.title || card.domain || ""}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-3">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-text-muted">
          <Link2 className="h-3 w-3" />
          <span className="truncate">{card.domain || t("webSharedLink")}</span>
          <ExternalLink className="h-2.5 w-2.5 opacity-70" />
        </span>
        {card.title && (
          <span className="line-clamp-2 text-sm font-semibold text-text-primary">
            {card.title}
          </span>
        )}
        {card.description && (
          <span className="line-clamp-2 text-xs text-text-secondary">
            {card.description}
          </span>
        )}
      </div>
    </a>
  );
}

export function WebQuotedPostCardView({ quote }: { quote: WebQuotedPost }) {
  const { t } = useApp();
  return (
    <div className="mt-3 rounded-xl border-l-3 border border-border-subtle border-l-accent bg-bg-secondary/45 p-3 font-sans text-sm">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
        <span className="inline-flex items-center gap-1.5 font-semibold text-text-primary">
          <Quote className="h-3.5 w-3.5 text-accent" />
          <span>{quote.author || t("webQuotedPost")}</span>
          {quote.authorHandle && (
            <span className="font-normal text-text-muted">{quote.authorHandle}</span>
          )}
        </span>
        {quote.url && /^https?:\/\//i.test(quote.url) && (
          <a
            href={quote.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] text-accent no-underline hover:underline"
          >
            <ExternalLink className="h-3 w-3" />
            <span>{t("webOpenOriginal")}</span>
          </a>
        )}
      </div>
      <p className="whitespace-pre-line text-[13px] leading-relaxed text-text-primary">
        {quote.text}
      </p>
      {quote.image && (
        <img
          src={quote.image}
          alt=""
          loading="lazy"
          className="mt-2 max-h-56 rounded-lg object-cover"
        />
      )}
    </div>
  );
}

export function WebAudioPlayerView({ audios }: { audios: WebAudioItem[] }) {
  if (!audios || audios.length === 0) return null;
  return (
    <div className="mt-3 space-y-2 font-sans">
      {audios.map((audio, i) => (
        <div
          key={`${audio.src}-${i}`}
          className="rounded-xl border border-border-subtle bg-bg-secondary/60 p-3"
        >
          <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-text-primary">
            <Headphones className="h-3.5 w-3.5 text-accent" />
            <span className="truncate">{audio.title || `Audio #${i + 1}`}</span>
          </div>
          <audio controls preload="metadata" src={audio.src} className="w-full" />
        </div>
      ))}
    </div>
  );
}

export function WebHashtagBar({ hashtags }: { hashtags: string[] }) {
  if (!hashtags || hashtags.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5 font-sans">
      {hashtags.slice(0, 12).map((tag) => (
        <span
          key={tag}
          className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent"
        >
          #{tag}
        </span>
      ))}
    </div>
  );
}
