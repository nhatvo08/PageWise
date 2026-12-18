"use client";

import { useEffect, useRef, useState } from "react";
import {
  Undo2,
  Redo2,
  Search,
  MoreHorizontal,
  AlertCircle,
  Network,
  Columns3,
  LayoutGrid,
  Download,
  FileText,
  Image as ImageIcon,
  FileCode2,
  GitFork,
  ArrowDownWideNarrow,
  Grid2x2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasTemplateId } from "./canvas-layout";

interface CanvasTopBarProps {
  title: string;
  saveState: "idle" | "saving" | "saved" | "error";
  canUndo: boolean;
  canRedo: boolean;
  searchOpen: boolean;
  onTitleChange: (next: string) => void;
  onRetrySave: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleSearch: () => void;
  onAutoLayout: (kind: "tree-tb" | "tree-lr" | "grid") => void;
  onApplyTemplate: (templateId: CanvasTemplateId) => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onExportToVaultNote: () => void;
  onExportSvg: () => void;
  onExportPng: () => void;
}

export function CanvasTopBar({
  title,
  saveState,
  canUndo,
  canRedo,
  searchOpen,
  onTitleChange,
  onRetrySave,
  onUndo,
  onRedo,
  onToggleSearch,
  onAutoLayout,
  onApplyTemplate,
  onExportJson,
  onExportMarkdown,
  onExportToVaultNote,
  onExportSvg,
  onExportPng,
}: CanvasTopBarProps) {
  const { t, locale } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [menuOpen]);

  const runAndClose = (fn: () => void) => {
    fn();
    setMenuOpen(false);
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute left-3 top-3 z-30 flex items-center gap-1.5"
    >
      {/* Title & Save Pill */}
      <div
        className="flex items-center gap-2 rounded-xl border px-2.5 py-1.5 shadow-md"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--bg-elevated) 92%, transparent)",
          borderColor: "var(--border-subtle)",
          backdropFilter: "blur(8px)",
        }}
      >
        <input
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          className="w-36 sm:w-44 bg-transparent text-xs font-bold outline-none"
          aria-label="Canvas title"
        />
        {saveState === "error" ? (
          <button
            type="button"
            onClick={onRetrySave}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="h-3 w-3" />
            <span>{locale === "vi" ? "Thử lại" : "Retry"}</span>
          </button>
        ) : (
          <span
            className="text-[10px] whitespace-nowrap"
            style={{ color: "var(--text-muted)" }}
          >
            {saveState === "saving"
              ? t("autoSaving")
              : saveState === "saved"
                ? t("autoSaved")
                : ""}
          </span>
        )}
      </div>

      {/* Undo / Redo / Search / Overflow Menu */}
      <div
        className="flex items-center gap-0.5 rounded-xl border p-1 shadow-md"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--bg-elevated) 92%, transparent)",
          borderColor: "var(--border-subtle)",
          backdropFilter: "blur(8px)",
        }}
      >
        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-35"
          title={locale === "vi" ? "Hoàn tác (Ctrl+Z)" : "Undo (Ctrl+Z)"}
          aria-label="Undo"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          onClick={onRedo}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-35"
          title={
            locale === "vi" ? "Làm lại (Ctrl+Shift+Z)" : "Redo (Ctrl+Shift+Z)"
          }
          aria-label="Redo"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>

        <div className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={onToggleSearch}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={
            searchOpen
              ? {
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }
              : undefined
          }
          title="Ctrl+F"
          aria-label="Search Canvas"
        >
          <Search className="h-3.5 w-3.5" />
        </button>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={
              menuOpen
                ? {
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }
                : undefined
            }
            title={t("moreActions")}
            aria-label={t("moreActions")}
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>

          {menuOpen && (
            <div
              className="absolute left-0 top-full mt-1.5 w-56 rounded-xl border p-1.5 shadow-xl text-xs space-y-0.5"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
              }}
            >
              <div
                className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {t("canvasAutoLayout")}
              </div>
              <button
                type="button"
                onClick={() => runAndClose(() => onAutoLayout("tree-tb"))}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ArrowDownWideNarrow className="h-3.5 w-3.5 opacity-75" />
                <span>{t("canvasLayoutTreeTB")}</span>
              </button>
              <button
                type="button"
                onClick={() => runAndClose(() => onAutoLayout("tree-lr"))}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <GitFork className="h-3.5 w-3.5 opacity-75" />
                <span>{t("canvasLayoutTreeLR")}</span>
              </button>
              <button
                type="button"
                onClick={() => runAndClose(() => onAutoLayout("grid"))}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Grid2x2 className="h-3.5 w-3.5 opacity-75" />
                <span>{t("canvasLayoutGrid")}</span>
              </button>

              <div
                className="my-1 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <div
                className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {t("canvasTemplates")}
              </div>
              <button
                type="button"
                onClick={() => runAndClose(() => onApplyTemplate("concept_map"))}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Network className="h-3.5 w-3.5 opacity-75" />
                <span>{t("canvasTplConceptMap")}</span>
              </button>
              <button
                type="button"
                onClick={() => runAndClose(() => onApplyTemplate("comparison"))}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Columns3 className="h-3.5 w-3.5 opacity-75" />
                <span>{t("canvasTplComparison")}</span>
              </button>
              <button
                type="button"
                onClick={() => runAndClose(() => onApplyTemplate("cornell"))}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <LayoutGrid className="h-3.5 w-3.5 opacity-75" />
                <span>{t("canvasTplCornell")}</span>
              </button>

              <div
                className="my-1 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <div
                className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {t("canvasExportMenu")}
              </div>
              <button
                type="button"
                onClick={() => runAndClose(onExportJson)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <FileCode2 className="h-3.5 w-3.5 opacity-75" />
                <span>{t("canvasExportJson")}</span>
              </button>
              <button
                type="button"
                onClick={() => runAndClose(onExportMarkdown)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 opacity-75" />
                <span>{t("canvasExportMarkdown")}</span>
              </button>
              <button
                type="button"
                onClick={() => runAndClose(onExportToVaultNote)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 opacity-75" />
                <span>{t("canvasExportToNote")}</span>
              </button>
              <button
                type="button"
                onClick={() => runAndClose(onExportSvg)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ImageIcon className="h-3.5 w-3.5 opacity-75" />
                <span>{t("canvasExportSvg")}</span>
              </button>
              <button
                type="button"
                onClick={() => runAndClose(onExportPng)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ImageIcon className="h-3.5 w-3.5 opacity-75" />
                <span>{t("canvasExportPng")}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
