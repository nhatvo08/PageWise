"use client";

import React, { useMemo } from "react";
import { Film, FileText, Globe, Image as ImageIcon, Sparkles } from "lucide-react";
import { detectWebUrlInfo } from "@/core";
import { useApp } from "@/components/providers/AppProvider";

export const UrlPreviewBadge = React.memo(function UrlPreviewBadge({
  urlInput,
}: {
  urlInput: string;
}) {
  const { locale, t } = useApp();
  const info = useMemo(() => detectWebUrlInfo(urlInput), [urlInput]);

  if (!info) return null;

  const Icon = info.isVideo
    ? Film
    : info.directFileKind === "image"
      ? ImageIcon
      : info.isDirectFile
        ? FileText
        : Globe;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-bg-secondary/70 px-3 py-2 text-xs transition-all"
    >
      <span
        className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
        style={{ backgroundColor: info.badgeColor }}
      >
        <Icon className="h-3 w-3" />
        <span>{locale === "vi" ? info.labelVi : info.labelEn}</span>
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-1.5 text-[11px] text-text-muted">
          <Sparkles className="h-3 w-3 shrink-0 text-accent" />
          <span className="font-medium text-text-secondary">{t("webDetectedLabel")}</span>
          <span className="truncate">· {info.domain}</span>
        </div>
        <p className="text-[11.5px] leading-snug text-text-secondary">
          {locale === "vi" ? info.hintVi : info.hintEn}
        </p>
      </div>
    </div>
  );
});
