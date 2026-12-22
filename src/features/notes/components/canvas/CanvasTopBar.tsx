"use client";

import { useRef } from "react";
import {
  AlertCircle,
  BookOpen,
  Code2,
  FolderPlus,
  Hand,
  Highlighter,
  Image as ImageIcon,
  Link2,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  Paintbrush,
  PanelLeft,
  PanelRight,
  PenTool,
  Presentation,
  Redo2,
  Search,
  Shapes,
  Sparkles,
  StickyNote,
  Table2,
  Type,
  Undo2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasToolMode } from "./canvas-prefs";
import type { ExtendedCanvasTemplateId } from "./canvas-templates";
import { CanvasFileMenu } from "./CanvasFileMenu";

interface CanvasTopBarProps {
  title: string;
  saveState: "idle" | "saving" | "saved" | "error";
  canUndo: boolean;
  canRedo: boolean;
  searchOpen: boolean;
  toolMode: CanvasToolMode;
  shapesOpen: boolean;
  inspectorOpen: boolean;
  focusMode: boolean;
  hasSelection: boolean;
  hasCopiedStyle: boolean;
  onTitleChange: (next: string) => void;
  onRetrySave: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSetToolMode: (mode: CanvasToolMode) => void;
  onToggleShapes: () => void;
  onToggleInspector: () => void;
  onToggleFocusMode: () => void;
  onToggleSearch: () => void;
  onCopyStyle: () => void;
  onPasteStyle: () => void;
  onAddText: () => void;
  onAddGroup: () => void;
  onAddTable?: () => void;
  onOpenNotePicker: () => void;
  onOpenDocPicker: () => void;
  onOpenHighlightPicker: () => void;
  onOpenLinkPicker: () => void;
  onUploadImage: (file: File) => void;
  onOpenMermaid: () => void;
  onOpenAi: () => void;
  onStartPresentation: () => void;
  onAutoLayout: (kind: "tree-tb" | "tree-lr" | "grid") => void;
  onApplyTemplate: (templateId: ExtendedCanvasTemplateId) => void;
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

export function CanvasTopBar(props: CanvasTopBarProps) {
  const { t, locale } = useApp();
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const toolBtn = (mode: CanvasToolMode, Icon: typeof MousePointer2, label: string) => {
    const active = props.toolMode === mode;
    return (
      <button
        type="button"
        onClick={() => props.onSetToolMode(mode)}
        title={label}
        className="rounded-lg p-1.5 transition-colors cursor-pointer"
        style={{
          backgroundColor: active ? "var(--accent-soft)" : "transparent",
          color: active ? "var(--accent)" : "var(--text-secondary)",
        }}
      >
        <Icon className="h-3.5 w-3.5" />
      </button>
    );
  };

  return (
    <header
      onPointerDown={(e) => e.stopPropagation()}
      className="z-30 flex h-11 shrink-0 items-center justify-between gap-2 border-b px-2.5 select-none"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          onClick={props.onToggleShapes}
          title={t("canvasShapesPanel")}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{
            backgroundColor: props.shapesOpen ? "var(--accent-soft)" : "transparent",
            color: props.shapesOpen ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <PanelLeft className="h-4 w-4" />
        </button>
        <input
          value={props.title}
          onChange={(e) => props.onTitleChange(e.target.value)}
          className="w-28 sm:w-40 truncate rounded-md bg-transparent px-1.5 py-0.5 text-xs font-bold outline-none focus:bg-[var(--bg-primary)]"
          aria-label="Canvas title"
        />
        {props.saveState === "error" ? (
          <button
            type="button"
            onClick={props.onRetrySave}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
            style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
          >
            <AlertCircle className="h-3 w-3" />
            <span>{locale === "vi" ? "Thử lại" : "Retry"}</span>
          </button>
        ) : (
          <span className="hidden md:inline text-[10px] whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
            {props.saveState === "saving" ? t("autoSaving") : props.saveState === "saved" ? t("autoSaved") : ""}
          </span>
        )}
        <div className="mx-1 h-4 w-px" style={{ backgroundColor: "var(--border-subtle)" }} />
        <button type="button" disabled={!props.canUndo} onClick={props.onUndo} title="Undo (Ctrl+Z)" className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer">
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button type="button" disabled={!props.canRedo} onClick={props.onRedo} title="Redo (Ctrl+Y)" className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer">
          <Redo2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex items-center gap-0.5 overflow-x-auto">
        {toolBtn("select", MousePointer2, "Select (V)")}
        {toolBtn("pan", Hand, "Hand / Pan (H)")}
        {toolBtn("shape", Shapes, "Draw Shape (S)")}
        {toolBtn("pen", PenTool, "Freehand Pen (P)")}
        {toolBtn("line", Minus, "Line / Arrow (L)")}
        <div className="mx-1 h-4 w-px" style={{ backgroundColor: "var(--border-subtle)" }} />
        <button
          type="button"
          onClick={props.hasCopiedStyle ? props.onPasteStyle : props.onCopyStyle}
          disabled={!props.hasSelection}
          title={props.hasCopiedStyle ? "Paste Style" : "Copy Style (Format Painter)"}
          className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"
          style={{
            backgroundColor: props.hasCopiedStyle ? "var(--accent-soft)" : "transparent",
            color: props.hasCopiedStyle ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <Paintbrush className="h-3.5 w-3.5" />
        </button>
        <div className="mx-1 h-4 w-px" style={{ backgroundColor: "var(--border-subtle)" }} />
        <button type="button" onClick={props.onAddText} title={t("canvasAddText")} className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"><Type className="h-3.5 w-3.5" /></button>
        <button type="button" onClick={props.onAddGroup} title={t("canvasAddGroup")} className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"><FolderPlus className="h-3.5 w-3.5" /></button>
        {props.onAddTable && (
          <button type="button" onClick={props.onAddTable} title={locale === "vi" ? "Chèn bảng tương tác" : "Insert Table"} className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"><Table2 className="h-3.5 w-3.5" /></button>
        )}
        <button type="button" onClick={props.onOpenNotePicker} title={t("canvasAddNote")} className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"><StickyNote className="h-3.5 w-3.5" /></button>
        <button type="button" onClick={props.onOpenDocPicker} title={t("canvasAddDoc")} className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"><BookOpen className="h-3.5 w-3.5" /></button>
        <button type="button" onClick={props.onOpenHighlightPicker} title={t("canvasAddHighlight")} className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"><Highlighter className="h-3.5 w-3.5" /></button>
        <button type="button" onClick={props.onOpenLinkPicker} title={t("canvasAddLink")} className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"><Link2 className="h-3.5 w-3.5" /></button>
        <button type="button" onClick={() => imageInputRef.current?.click()} title={t("canvasAddImage")} className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"><ImageIcon className="h-3.5 w-3.5" /></button>
        <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) props.onUploadImage(f); e.target.value = ""; }} />
      </div>

      <div className="flex items-center gap-1">
        <button type="button" onClick={props.onOpenMermaid} title="Text → Diagram" className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: "var(--border-subtle)" }}>
          <Code2 className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span className="hidden lg:inline">Mermaid</span>
        </button>
        <button type="button" onClick={props.onOpenAi} title={t("canvasAiMenu")} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer" style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}>
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">AI Studio</span>
        </button>
        <button type="button" onClick={props.onStartPresentation} title={locale === "vi" ? "Trình chiếu" : "Present"} className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"><Presentation className="h-3.5 w-3.5" /></button>
        <button type="button" onClick={props.onToggleSearch} title="Search (Ctrl+F)" className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer" style={{ backgroundColor: props.searchOpen ? "var(--accent-soft)" : "transparent", color: props.searchOpen ? "var(--accent)" : "var(--text-secondary)" }}><Search className="h-3.5 w-3.5" /></button>
        <CanvasFileMenu
          onAutoLayout={props.onAutoLayout}
          onExportJson={props.onExportJson}
          onExportMarkdown={props.onExportMarkdown}
          onExportToVaultNote={props.onExportToVaultNote}
          onExportSvg={props.onExportSvg}
          onExportHtml={props.onExportHtml}
          onExportPng={props.onExportPng}
          onExportPdf={props.onExportPdf}
          onExportDrawio={props.onExportDrawio}
          onImportFile={props.onImportFile}
          onOpenShortcuts={props.onOpenShortcuts}
        />
        <button type="button" onClick={props.onToggleInspector} title={t("canvasInspectorPanel")} className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer" style={{ backgroundColor: props.inspectorOpen ? "var(--accent-soft)" : "transparent", color: props.inspectorOpen ? "var(--accent)" : "var(--text-secondary)" }}><PanelRight className="h-4 w-4" /></button>
        <button type="button" onClick={props.onToggleFocusMode} title="Focus / Zen Mode (F11)" className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] cursor-pointer" style={{ backgroundColor: props.focusMode ? "var(--accent-soft)" : "transparent", color: props.focusMode ? "var(--accent)" : "var(--text-secondary)" }}>{props.focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}</button>
      </div>
    </header>
  );
}
