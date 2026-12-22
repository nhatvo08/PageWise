"use client";

import {
  Eye,
  EyeOff,
  Maximize2,
  Network,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import type { Locale, TranslationKey } from "@/lib/i18n/translations";
import { MermaidToolsMenu } from "./MermaidToolsMenu";

interface MermaidHeaderToolbarProps {
  t: (key: TranslationKey) => string;
  locale: Locale;
  diagramBadge: string;
  isFullscreen: boolean;
  canOcclude: boolean;
  occlusionMode: boolean;
  revealedCount: number;
  totalMasks: number;
  showSource: boolean;
  hasSvg: boolean;
  searchOpen: boolean;
  searchQuery: string;
  searchMatches: number;
  canEditTree: boolean;
  canUseAi: boolean;
  canExportCanvas: boolean;
  hasError: boolean;
  isRepairBusy: boolean;
  exportBusy: boolean;
  copiedCode: boolean;
  hasCustomEditSource: boolean;
  onToggleOcclusion: () => void;
  onRevealAllMasks: () => void;
  onResetMasks: () => void;
  onSearchOpenChange: (open: boolean) => void;
  onSearchQueryChange: (query: string) => void;
  onFullscreenChange: (fullscreen: boolean) => void;
  onToggleDirection?: () => void;
  onAiSimplify?: () => void;
  onAiRepair?: () => void;
  onDownloadPng: () => void;
  onDownloadSvg: () => void;
  onCopyImage: () => void;
  onExportCanvas?: () => void;
  onToggleSource: () => void;
  onCopyCode: () => void;
}

export function MermaidHeaderToolbar({
  t,
  locale,
  diagramBadge,
  isFullscreen,
  canOcclude,
  occlusionMode,
  revealedCount,
  totalMasks,
  showSource,
  hasSvg,
  searchOpen,
  searchQuery,
  searchMatches,
  canEditTree,
  canUseAi,
  canExportCanvas,
  hasError,
  isRepairBusy,
  exportBusy,
  copiedCode,
  hasCustomEditSource,
  onToggleOcclusion,
  onRevealAllMasks,
  onResetMasks,
  onSearchOpenChange,
  onSearchQueryChange,
  onFullscreenChange,
  onToggleDirection,
  onAiSimplify,
  onAiRepair,
  onDownloadPng,
  onDownloadSvg,
  onCopyImage,
  onExportCanvas,
  onToggleSource,
  onCopyCode,
}: MermaidHeaderToolbarProps) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-[11px] shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-secondary)",
      }}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold tracking-tight"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <Network className="h-3 w-3 shrink-0" />
          <span>{diagramBadge}</span>
        </span>

        {canOcclude && (
          <button
            type="button"
            onClick={onToggleOcclusion}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer transition-colors"
            style={{
              backgroundColor: occlusionMode
                ? "var(--accent)"
                : "var(--bg-elevated)",
              borderColor: occlusionMode
                ? "var(--accent)"
                : "var(--border-subtle)",
              color: occlusionMode
                ? "var(--accent-foreground)"
                : "var(--text-primary)",
            }}
            title={
              locale === "vi"
                ? "Ẩn nhãn các nhánh để tự kiểm tra trí nhớ — bấm vào từng nút để lật"
                : "Mask branch labels for active recall self-testing — click nodes to reveal"
            }
          >
            {occlusionMode ? (
              <EyeOff className="h-3 w-3" />
            ) : (
              <Eye className="h-3 w-3" />
            )}
            <span>
              {occlusionMode
                ? `${t("mapModeOcclusion")} (${revealedCount}/${totalMasks})`
                : t("mapModeOcclusion")}
            </span>
          </button>
        )}

        {occlusionMode && totalMasks > 0 && (
          <>
            <button
              type="button"
              onClick={onRevealAllMasks}
              className="rounded-md border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {t("mapOcclusionRevealAll")}
            </button>
            <button
              type="button"
              onClick={onResetMasks}
              className="rounded-md border p-1 cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
              title={t("mapOcclusionReset")}
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </>
        )}
      </div>

      <div className="flex items-center gap-1">
        {!showSource &&
          hasSvg &&
          (searchOpen ? (
            <div
              className="flex items-center gap-1 rounded-md border px-2 py-0.5"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--accent)",
              }}
            >
              <Search
                className="h-3 w-3 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    onSearchQueryChange("");
                    onSearchOpenChange(false);
                  }
                }}
                placeholder={t("mapSearchNodes")}
                className="w-28 sm:w-36 bg-transparent text-[11px] outline-none"
                style={{ color: "var(--text-primary)" }}
                autoFocus
              />
              {searchQuery.trim().length >= 2 && (
                <span
                  className="rounded px-1 text-[9.5px] font-mono font-semibold"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  {searchMatches}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  onSearchQueryChange("");
                  onSearchOpenChange(false);
                }}
                className="p-0.5 cursor-pointer opacity-60 hover:opacity-100"
                aria-label={t("cancel")}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onSearchOpenChange(true)}
              className="rounded-md p-1 hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
              title={t("mapSearchNodes")}
              aria-label={t("mapSearchNodes")}
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          ))}

        {isFullscreen ? (
          <button
            type="button"
            onClick={() => onFullscreenChange(false)}
            className="rounded-md border p-1 hover:opacity-80 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
            title={locale === "vi" ? "Đóng" : "Close"}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onFullscreenChange(true)}
            className="rounded-md p-1 hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
            title={t("mapFullscreen")}
            aria-label={t("mapFullscreen")}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        )}

        <MermaidToolsMenu
          t={t}
          canEditTree={canEditTree}
          canUseAi={canUseAi}
          canExportCanvas={canExportCanvas}
          hasError={hasError}
          aiBusy={isRepairBusy}
          exportBusy={exportBusy}
          copiedCode={copiedCode}
          showSource={showSource}
          hasCustomEditSource={hasCustomEditSource}
          onToggleDirection={onToggleDirection}
          onAiSimplify={onAiSimplify}
          onAiRepair={onAiRepair}
          onDownloadPng={onDownloadPng}
          onDownloadSvg={onDownloadSvg}
          onCopyImage={onCopyImage}
          onExportCanvas={onExportCanvas}
          onToggleSource={onToggleSource}
          onCopyCode={onCopyCode}
        />
      </div>
    </div>
  );
}
