"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  Code2,
  Copy,
  Download,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  MoreHorizontal,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { TranslationKey } from "@/lib/i18n/translations";

interface MermaidToolsMenuProps {
  t: (key: TranslationKey) => string;
  canEditTree: boolean;
  canUseAi: boolean;
  canExportCanvas: boolean;
  hasError: boolean;
  aiBusy: boolean;
  exportBusy: boolean;
  copiedCode: boolean;
  showSource: boolean;
  hasCustomEditSource: boolean;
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

export function MermaidToolsMenu({
  t,
  canEditTree,
  canUseAi,
  canExportCanvas,
  hasError,
  aiBusy,
  exportBusy,
  copiedCode,
  showSource,
  hasCustomEditSource,
  onToggleDirection,
  onAiSimplify,
  onAiRepair,
  onDownloadPng,
  onDownloadSvg,
  onCopyImage,
  onExportCanvas,
  onToggleSource,
  onCopyCode,
}: MermaidToolsMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const run = (fn?: () => void) => {
    setOpen(false);
    fn?.();
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="rounded-md p-1 hover:opacity-80 cursor-pointer"
        style={{
          backgroundColor: open ? "var(--accent-soft)" : "transparent",
          color: open ? "var(--accent)" : "var(--text-secondary)",
        }}
        title={t("mapToolsMore")}
        aria-label={t("mapToolsMore")}
        aria-expanded={open}
      >
        {aiBusy || exportBusy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <MoreHorizontal className="h-3.5 w-3.5" />
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 top-full z-40 mt-1 w-56 rounded-xl border p-1.5 shadow-xl space-y-0.5 text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
          }}
        >
          {canEditTree && onToggleDirection && (
            <button
              type="button"
              onClick={() => run(onToggleDirection)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
              <span>{t("mapToggleDirection")}</span>
            </button>
          )}

          {canUseAi && onAiSimplify && (
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => run(onAiSimplify)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-50"
            >
              <Sparkles
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span>{t("mapAiSimplify")}</span>
            </button>
          )}

          {canUseAi && hasError && onAiRepair && (
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => run(onAiRepair)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-50"
              style={{ color: "var(--danger)" }}
            >
              <Wrench className="h-3.5 w-3.5 shrink-0" />
              <span>{t("mapAiRepair")}</span>
            </button>
          )}

          {(canEditTree || canUseAi) && (
            <div
              className="my-1 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            />
          )}

          <button
            type="button"
            disabled={exportBusy}
            onClick={() => run(onDownloadPng)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-50"
          >
            <ImageIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{t("mapDownloadPng")}</span>
          </button>

          <button
            type="button"
            disabled={exportBusy}
            onClick={() => run(onDownloadSvg)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>{t("downloadSvg")}</span>
          </button>

          <button
            type="button"
            disabled={exportBusy}
            onClick={() => run(onCopyImage)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-50"
          >
            <Copy className="h-3.5 w-3.5 shrink-0" />
            <span>{t("mapCopyImage")}</span>
          </button>

          {canExportCanvas && onExportCanvas && (
            <button
              type="button"
              disabled={exportBusy}
              onClick={() => run(onExportCanvas)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-50"
            >
              <LayoutDashboard
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span>{t("mapExportCanvas")}</span>
            </button>
          )}

          <div
            className="my-1 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />

          <button
            type="button"
            onClick={() => run(onToggleSource)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
          >
            <Code2 className="h-3.5 w-3.5 shrink-0" />
            <span>
              {hasCustomEditSource
                ? t("editMermaidCode")
                : showSource
                  ? t("mapModeMermaid")
                  : t("editMermaidCode")}
            </span>
          </button>

          <button
            type="button"
            onClick={() => run(onCopyCode)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
          >
            {copiedCode ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-green-600" />
            ) : (
              <Copy className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{t("copyMermaid")}</span>
          </button>
        </div>
      )}
    </div>
  );
}
