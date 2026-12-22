"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDownWideNarrow,
  Download,
  FileCode2,
  FileText,
  GitFork,
  Grid2x2,
  Image as ImageIcon,
  Keyboard,
  MoreHorizontal,
  Printer,
  StickyNote,
  Upload,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface CanvasFileMenuProps {
  onAutoLayout: (kind: "tree-tb" | "tree-lr" | "grid") => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onExportToVaultNote: () => void;
  onExportSvg: () => void;
  onExportHtml?: () => void;
  onExportPng: () => void;
  onExportPdf?: () => void;
  onExportDrawio?: () => void;
  onImportFile?: (file: File) => void;
  onOpenShortcuts?: () => void;
}

export function CanvasFileMenu({
  onAutoLayout,
  onExportJson,
  onExportMarkdown,
  onExportToVaultNote,
  onExportSvg,
  onExportHtml,
  onExportPng,
  onExportPdf,
  onExportDrawio,
  onImportFile,
  onOpenShortcuts,
}: CanvasFileMenuProps) {
  const { t, locale } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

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
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        title="File & Layout"
        className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {menuOpen && (
        <div
          className="absolute right-0 top-9 z-50 w-56 rounded-xl border p-1.5 text-xs shadow-2xl space-y-1"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="px-2 py-0.5 text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            Auto Layout
          </div>
          <button type="button" onClick={() => runAndClose(() => onAutoLayout("tree-tb"))} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
            <ArrowDownWideNarrow className="h-3.5 w-3.5" />
            <span>{t("canvasLayoutTreeTB")}</span>
          </button>
          <button type="button" onClick={() => runAndClose(() => onAutoLayout("tree-lr"))} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
            <GitFork className="h-3.5 w-3.5" />
            <span>{t("canvasLayoutTreeLR")}</span>
          </button>
          <button type="button" onClick={() => runAndClose(() => onAutoLayout("grid"))} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
            <Grid2x2 className="h-3.5 w-3.5" />
            <span>{t("canvasLayoutGrid")}</span>
          </button>

          <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
          <div className="px-2 py-0.5 text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            Export / Import
          </div>
          {onExportDrawio && (
            <button type="button" onClick={() => runAndClose(onExportDrawio)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
              <FileCode2 className="h-3.5 w-3.5" />
              <span>{t("canvasExportDrawio")}</span>
            </button>
          )}
          <button type="button" onClick={() => runAndClose(onExportSvg)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
            <Download className="h-3.5 w-3.5" />
            <span>{t("canvasExportSvg")}</span>
          </button>
          {onExportHtml && (
            <button type="button" onClick={() => runAndClose(onExportHtml)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
              <FileCode2 className="h-3.5 w-3.5" />
              <span>{locale === "vi" ? "Xuất HTML Viewer tương tác" : "Export HTML Viewer"}</span>
            </button>
          )}
          <button type="button" onClick={() => runAndClose(onExportPng)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
            <ImageIcon className="h-3.5 w-3.5" />
            <span>{t("canvasExportPng")}</span>
          </button>
          {onExportPdf && (
            <button type="button" onClick={() => runAndClose(onExportPdf)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
              <Printer className="h-3.5 w-3.5" />
              <span>{t("canvasExportPdf")}</span>
            </button>
          )}
          <button type="button" onClick={() => runAndClose(onExportJson)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
            <FileCode2 className="h-3.5 w-3.5" />
            <span>{t("canvasExportJson")}</span>
          </button>
          <button type="button" onClick={() => runAndClose(onExportMarkdown)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
            <FileText className="h-3.5 w-3.5" />
            <span>{t("canvasExportMarkdown")}</span>
          </button>
          <button type="button" onClick={() => runAndClose(onExportToVaultNote)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
            <StickyNote className="h-3.5 w-3.5" />
            <span>{t("canvasExportToNote")}</span>
          </button>
          {onImportFile && (
            <>
              <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t("canvasImportDrawio")}</span>
              </button>
            </>
          )}
          {onOpenShortcuts && (
            <>
              <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
              <button
                type="button"
                onClick={() => runAndClose(onOpenShortcuts)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>{locale === "vi" ? "Phím tắt (Shortcuts)" : "Keyboard Shortcuts"}</span>
              </button>
            </>
          )}
        </div>
      )}
      <input
        ref={importInputRef}
        type="file"
        accept=".drawio,.xml,.canvas,.json,.svg,.png,.sql,.csv,.puml,.plantuml,.mmd,.mermaid"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && onImportFile) onImportFile(f);
          setMenuOpen(false);
          e.target.value = "";
        }}
      />
    </div>
  );
}
