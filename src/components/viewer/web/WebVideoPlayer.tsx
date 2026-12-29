"use client";

import React, { useState } from "react";
import { Clock, ExternalLink, Film, PlayCircle, RefreshCw } from "lucide-react";
import { isAllowedVideoEmbedUrl, type WebVideoItem } from "@/core";
import { useApp } from "@/components/providers/AppProvider";

export function formatVideoDuration(seconds?: number): string | null {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function aspectBoxClass(
  ratio?: WebVideoItem["aspectRatio"],
  theaterMode?: boolean
): { wrapper: string; frame: string } {
  if (ratio === "9:16") {
    return {
      wrapper: theaterMode ? "mx-auto w-full max-w-[380px]" : "mx-auto w-full max-w-[340px]",
      frame: "aspect-[9/16]",
    };
  }
  if (ratio === "1:1") {
    return {
      wrapper: "mx-auto w-full max-w-[480px]",
      frame: "aspect-square",
    };
  }
  if (ratio === "4:3") {
    return {
      wrapper: "w-full",
      frame: "aspect-[4/3]",
    };
  }
  return {
    wrapper: "w-full",
    frame: "aspect-video",
  };
}

function providerDisplayName(provider?: string): string {
  switch ((provider || "").toLowerCase()) {
    case "facebook":
      return "Facebook Video";
    case "youtube":
      return "YouTube";
    case "vimeo":
      return "Vimeo";
    case "tiktok":
      return "TikTok";
    case "instagram":
      return "Instagram";
    case "bilibili":
      return "Bilibili";
    case "reddit":
      return "Reddit Video";
    case "x":
      return "X Video";
    case "loom":
      return "Loom";
    default:
      return "Video";
  }
}

export function SingleWebVideo({
  video,
  theaterMode = false,
  onRefreshSource,
  refreshing = false,
}: {
  video: WebVideoItem;
  theaterMode?: boolean;
  onRefreshSource?: () => void;
  refreshing?: boolean;
}) {
  const { t } = useApp();
  const safeEmbed = video.embedUrl && isAllowedVideoEmbedUrl(video.embedUrl) ? video.embedUrl : null;
  const hasNative = Boolean(video.src && /^https?:\/\//i.test(video.src));
  const initialMode: "native" | "embed" =
    video.kind === "native" && hasNative ? "native" : safeEmbed ? "embed" : "native";

  const [mode, setMode] = useState<"native" | "embed">(initialMode);
  const [fellBack, setFellBack] = useState(false);
  const [nativeFailed, setNativeFailed] = useState(false);

  const { wrapper, frame } = aspectBoxClass(video.aspectRatio, theaterMode);
  const sourceHref = video.originalUrl || video.src || safeEmbed || "";
  const durationText = formatVideoDuration(video.durationSeconds);

  const handleNativeError = () => {
    setNativeFailed(true);
    if (safeEmbed) {
      setMode("embed");
      setFellBack(true);
    }
  };

  return (
    <div
      className={`overflow-hidden font-sans ${
        theaterMode
          ? "rounded-2xl border border-border-subtle bg-black shadow-sm"
          : "rounded-2xl border border-border-subtle bg-bg-secondary/50 shadow-xs"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-bg-elevated/90 px-3.5 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <Film className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="font-semibold text-text-primary">
            {providerDisplayName(video.provider)}
          </span>
          {durationText && (
            <span className="inline-flex items-center gap-1 rounded-full bg-bg-secondary px-2 py-0.5 text-[10.5px] font-medium text-text-secondary">
              <Clock className="h-2.5 w-2.5" />
              {durationText}
            </span>
          )}
          {!theaterMode && video.title && (
            <span className="truncate text-text-secondary">· {video.title}</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {hasNative && safeEmbed && (
            <button
              type="button"
              onClick={() => {
                setFellBack(false);
                setMode((prev) => (prev === "native" ? "embed" : "native"));
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border-subtle bg-bg-primary px-2 py-0.5 text-[11px] font-medium text-text-secondary hover:border-accent hover:text-accent"
            >
              <RefreshCw className="h-3 w-3" />
              <span>{mode === "native" ? t("webVideoEmbed") : t("webVideoDirect")}</span>
            </button>
          )}
          {sourceHref && /^https?:\/\//i.test(sourceHref) && (
            <a
              href={sourceHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-bg-primary px-2 py-0.5 text-[11px] font-medium text-accent no-underline hover:border-accent"
            >
              <ExternalLink className="h-3 w-3" />
              <span>{t("webVideoOpenSource")}</span>
            </a>
          )}
        </div>
      </div>

      <div className="bg-black p-1.5 sm:p-2.5">
        <div className={wrapper}>
          {mode === "native" && hasNative && !nativeFailed ? (
            <video
              controls
              playsInline
              preload="metadata"
              poster={video.poster}
              src={video.src}
              onError={handleNativeError}
              className={`w-full rounded-xl bg-black ${frame} object-contain`}
            />
          ) : safeEmbed ? (
            <iframe
              src={safeEmbed}
              title={video.title || providerDisplayName(video.provider)}
              loading="lazy"
              referrerPolicy="no-referrer"
              allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen; web-share"
              allowFullScreen
              className={`w-full rounded-xl border-0 bg-black ${frame}`}
            />
          ) : (
            <div
              className={`relative flex flex-col items-center justify-center gap-3 overflow-hidden rounded-xl bg-bg-secondary p-6 text-center text-xs text-text-secondary ${frame}`}
            >
              {video.poster && (
                <img
                  src={video.poster}
                  alt={video.title || ""}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 blur-[2px]"
                />
              )}
              <div className="relative z-10 flex max-w-sm flex-col items-center gap-2.5 rounded-xl bg-bg-elevated/90 p-4 shadow-sm backdrop-blur-xs">
                <PlayCircle className="h-8 w-8 text-accent" />
                <p className="text-text-primary font-medium">{t("videoUnavailable")}</p>
                <p className="text-[11px] leading-relaxed text-text-secondary">
                  {t("webVideoExpiredHint")}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {onRefreshSource && (
                    <button
                      type="button"
                      disabled={refreshing}
                      onClick={onRefreshSource}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-strong bg-bg-primary px-3 py-1.5 font-medium text-text-primary hover:border-accent hover:text-accent disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                      <span>{refreshing ? t("webRefreshing") : t("webRefreshBtn")}</span>
                    </button>
                  )}
                  {sourceHref && /^https?:\/\//i.test(sourceHref) && (
                    <a
                      href={sourceHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 font-medium text-accent-foreground no-underline hover:bg-accent-hover"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{t("webVideoOpenSource")}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {fellBack && (
        <p className="border-t border-border-subtle bg-bg-elevated px-3.5 py-1.5 text-[11px] text-text-secondary">
          {t("webVideoFallbackNotice")}
        </p>
      )}
    </div>
  );
}

export const WebVideoPlayer = React.memo(function WebVideoPlayer({
  videos,
  theaterMode = false,
  onRefreshSource,
  refreshing = false,
}: {
  videos: WebVideoItem[];
  theaterMode?: boolean;
  onRefreshSource?: () => void;
  refreshing?: boolean;
}) {
  if (!videos || videos.length === 0) return null;
  return (
    <div className={theaterMode ? "space-y-3" : "mt-3 space-y-3"}>
      {videos.map((v, idx) => (
        <SingleWebVideo
          key={`${v.src || v.embedUrl || "vid"}-${idx}`}
          video={v}
          theaterMode={theaterMode}
          onRefreshSource={onRefreshSource}
          refreshing={refreshing}
        />
      ))}
    </div>
  );
});
