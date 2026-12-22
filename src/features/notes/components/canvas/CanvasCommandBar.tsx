"use client";

import { useEffect, useMemo, useState } from "react";
import { Command, Shapes, Workflow, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasShapeType } from "@/contracts";
import { CANVAS_SHAPE_CATALOG } from "./canvas-shapes";
import type { ExtendedCanvasTemplateId } from "./canvas-templates";

interface CommandAction {
  id: string;
  group: string;
  label: string;
  shortcut?: string;
  run: () => void;
}

interface CanvasCommandBarProps {
  open: boolean;
  onInsertShape: (shape: CanvasShapeType) => void;
  onInsertText?: () => void;
  onInsertGroup?: () => void;
  onInsertTable?: () => void;
  onApplyTemplate: (tpl: ExtendedCanvasTemplateId) => void;
  onAutoLayout: (kind: "tree-tb" | "tree-lr" | "grid") => void;
  onOpenMermaid: () => void;
  onOpenMetadata: () => void;
  onOpenSearch?: () => void;
  onOpenAi?: () => void;
  onStartPresentation?: () => void;
  onFitView?: () => void;
  onResetZoom?: () => void;
  onToggleFocusMode?: () => void;
  onAddPage?: () => void;
  onToggleMinimap?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onExportHtml: () => void;
  onExportSvg?: () => void;
  onExportPng?: () => void;
  onExportPdf?: () => void;
  onExportDrawio?: () => void;
  onExportJson?: () => void;
  onExportMarkdown?: () => void;
  onToggleRulers: () => void;
  onTogglePageView: () => void;
  onToggleAdaptiveColors: () => void;
  onClose: () => void;
}

export function CanvasCommandBar({
  open,
  onInsertShape,
  onInsertText,
  onInsertGroup,
  onInsertTable,
  onApplyTemplate,
  onAutoLayout,
  onOpenMermaid,
  onOpenMetadata,
  onOpenSearch,
  onOpenAi,
  onStartPresentation,
  onFitView,
  onResetZoom,
  onToggleFocusMode,
  onAddPage,
  onToggleMinimap,
  onUndo,
  onRedo,
  onExportHtml,
  onExportSvg,
  onExportPng,
  onExportPdf,
  onExportDrawio,
  onExportJson,
  onExportMarkdown,
  onToggleRulers,
  onTogglePageView,
  onToggleAdaptiveColors,
  onClose,
}: CanvasCommandBarProps) {
  const { locale } = useApp();
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
    }
  }, [open]);

  const actions = useMemo<CommandAction[]>(() => {
    const vi = locale === "vi";
    const builtIn: CommandAction[] = [
      ...(onInsertText ? [{ id: "ins_text", group: "Insert", label: vi ? "Thêm thẻ văn bản" : "Add Text Card", shortcut: "T", run: onInsertText }] : []),
      ...(onInsertGroup ? [{ id: "ins_grp", group: "Insert", label: vi ? "Thêm khung nhóm (Group)" : "Add Group Container", run: onInsertGroup }] : []),
      ...(onInsertTable ? [{ id: "ins_tbl", group: "Insert", label: vi ? "Chèn bảng tương tác" : "Insert Interactive Table", run: onInsertTable }] : []),
      ...(onAddPage ? [{ id: "act_page", group: "Page", label: vi ? "Thêm trang mới" : "Add New Page", run: onAddPage }] : []),
      ...(onOpenSearch ? [{ id: "act_find", group: "Tools", label: vi ? "Tìm kiếm trên Canvas" : "Find on Canvas", shortcut: "Ctrl+F", run: onOpenSearch }] : []),
      ...(onOpenAi ? [{ id: "act_ai", group: "Tools", label: vi ? "Mở AI Studio" : "Open AI Studio", run: onOpenAi }] : []),
      { id: "act_mermaid", group: "Tools", label: vi ? "Mở trình chuyển đổi Mermaid / SQL / CSV / PlantUML" : "Open Mermaid / SQL / CSV / PlantUML Importer", run: onOpenMermaid },
      { id: "act_meta", group: "Tools", label: vi ? "Sửa dữ liệu & Tags" : "Edit Data & Tags", shortcut: "Ctrl+M", run: onOpenMetadata },
      ...(onStartPresentation ? [{ id: "act_present", group: "View", label: vi ? "Bắt đầu trình chiếu" : "Start Presentation", run: onStartPresentation }] : []),
      ...(onUndo ? [{ id: "act_undo", group: "Edit", label: vi ? "Hoàn tác (Undo)" : "Undo", shortcut: "Ctrl+Z", run: onUndo }] : []),
      ...(onRedo ? [{ id: "act_redo", group: "Edit", label: vi ? "Làm lại (Redo)" : "Redo", shortcut: "Ctrl+Y", run: onRedo }] : []),
      ...(onFitView ? [{ id: "view_fit", group: "View", label: vi ? "Vừa khung hình (Fit View)" : "Fit View", shortcut: "Shift+1", run: onFitView }] : []),
      ...(onResetZoom ? [{ id: "view_100", group: "View", label: vi ? "Zoom 100%" : "Reset Zoom 100%", shortcut: "Ctrl+0", run: onResetZoom }] : []),
      ...(onToggleFocusMode ? [{ id: "view_zen", group: "View", label: vi ? "Chế độ tập trung (Focus Mode)" : "Toggle Focus Mode", shortcut: "F11", run: onToggleFocusMode }] : []),
      ...(onToggleMinimap ? [{ id: "view_map", group: "View", label: vi ? "Bật / Tắt Minimap" : "Toggle Minimap", run: onToggleMinimap }] : []),
      { id: "act_rulers", group: "View", label: vi ? "Bật / Tắt thước kẻ (Rulers)" : "Toggle Rulers", run: onToggleRulers },
      { id: "act_pageview", group: "View", label: vi ? "Bật / Tắt khung trang in (Page View)" : "Toggle Page View", run: onTogglePageView },
      { id: "act_adapt", group: "View", label: vi ? "Bật / Tắt màu thích nghi Dark Mode" : "Toggle Adaptive Colors (Dark Mode)", run: onToggleAdaptiveColors },
      { id: "act_html", group: "Export", label: vi ? "Xuất HTML Viewer tương tác" : "Export Interactive HTML Viewer", run: onExportHtml },
      ...(onExportSvg ? [{ id: "exp_svg", group: "Export", label: vi ? "Xuất .drawio.svg (vector)" : "Export .drawio.svg (Vector)", run: onExportSvg }] : []),
      ...(onExportPng ? [{ id: "exp_png", group: "Export", label: vi ? "Xuất .drawio.png (lossless)" : "Export .drawio.png (Lossless)", run: onExportPng }] : []),
      ...(onExportPdf ? [{ id: "exp_pdf", group: "Export", label: vi ? "In / Xuất PDF" : "Print / Export PDF", run: onExportPdf }] : []),
      ...(onExportDrawio ? [{ id: "exp_dio", group: "Export", label: vi ? "Xuất .drawio XML" : "Export .drawio XML", run: onExportDrawio }] : []),
      ...(onExportJson ? [{ id: "exp_json", group: "Export", label: vi ? "Xuất JSON Canvas (.canvas)" : "Export JSON Canvas (.canvas)", run: onExportJson }] : []),
      ...(onExportMarkdown ? [{ id: "exp_md", group: "Export", label: vi ? "Xuất dàn ý Markdown (.md)" : "Export Markdown Outline (.md)", run: onExportMarkdown }] : []),
      { id: "lay_tb", group: "Layout", label: vi ? "Tự sắp xếp dạng cây (Trên → Dưới)" : "Auto Layout Tree (Top → Bottom)", run: () => onAutoLayout("tree-tb") },
      { id: "lay_lr", group: "Layout", label: vi ? "Tự sắp xếp dạng cây (Trái → Phải)" : "Auto Layout Tree (Left → Right)", run: () => onAutoLayout("tree-lr") },
      { id: "lay_grid", group: "Layout", label: vi ? "Tự sắp xếp dạng lưới" : "Auto Layout Grid", run: () => onAutoLayout("grid") },
      { id: "tpl_flow", group: "Template", label: "Template: Flowchart", run: () => onApplyTemplate("flowchart") },
      { id: "tpl_arch", group: "Template", label: "Template: Architecture", run: () => onApplyTemplate("architecture") },
      { id: "tpl_uml", group: "Template", label: "Template: UML Class Diagram", run: () => onApplyTemplate("uml_class_diagram") },
      { id: "tpl_erd", group: "Template", label: "Template: ERD Schema", run: () => onApplyTemplate("erd_schema") },
      { id: "tpl_mm", group: "Template", label: "Template: Mindmap", run: () => onApplyTemplate("mindmap") },
      { id: "tpl_swim", group: "Template", label: "Template: Swimlane", run: () => onApplyTemplate("swimlane") },
      { id: "tpl_cmap", group: "Template", label: "Template: Concept Map", run: () => onApplyTemplate("concept_map") },
      { id: "tpl_cmp", group: "Template", label: "Template: Comparison", run: () => onApplyTemplate("comparison") },
      { id: "tpl_corn", group: "Template", label: "Template: Cornell Notes", run: () => onApplyTemplate("cornell") },
    ];
    const shapes: CommandAction[] = CANVAS_SHAPE_CATALOG.map((s) => ({
      id: `shp_${s.type}`,
      group: "Shape",
      label: `${vi ? "Chèn" : "Insert"}: ${vi ? s.labelVi : s.labelEn}`,
      run: () => onInsertShape(s.type),
    }));
    return [...builtIn, ...shapes];
  }, [
    locale,
    onInsertShape,
    onInsertText,
    onInsertGroup,
    onInsertTable,
    onApplyTemplate,
    onAutoLayout,
    onOpenMermaid,
    onOpenMetadata,
    onOpenSearch,
    onOpenAi,
    onStartPresentation,
    onFitView,
    onResetZoom,
    onToggleFocusMode,
    onAddPage,
    onToggleMinimap,
    onUndo,
    onRedo,
    onExportHtml,
    onExportSvg,
    onExportPng,
    onExportPdf,
    onExportDrawio,
    onExportJson,
    onExportMarkdown,
    onToggleRulers,
    onTogglePageView,
    onToggleAdaptiveColors,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 22);
    return actions
      .filter(
        (a) =>
          a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)
      )
      .slice(0, 28);
  }, [actions, query]);

  const safeActive = filtered.length > 0 ? Math.min(activeIdx, filtered.length - 1) : 0;

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[var(--z-command,100)] flex items-start justify-center bg-black/40 pt-24 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--accent)",
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-2 border-b px-3 py-2.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <Command className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                if (filtered.length > 0) setActiveIdx((i) => (i + 1) % filtered.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                if (filtered.length > 0) setActiveIdx((i) => (i - 1 + filtered.length) % filtered.length);
              } else if (e.key === "Enter" && filtered[safeActive]) {
                e.preventDefault();
                filtered[safeActive].run();
                setQuery("");
                onClose();
              }
            }}
            placeholder={
              locale === "vi"
                ? "Tìm lệnh, hình khối, mẫu sơ đồ..."
                : "Search commands, shapes, templates..."
            }
            className="w-full bg-transparent text-xs outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="py-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              {locale === "vi" ? "Không tìm thấy lệnh phù hợp" : "No matching commands"}
            </div>
          ) : (
            filtered.map((a, idx) => (
              <button
                key={a.id}
                type="button"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  a.run();
                  setQuery("");
                  onClose();
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{
                  backgroundColor: idx === safeActive ? "var(--accent-soft)" : undefined,
                }}
              >
                <span className="flex items-center gap-2 truncate">
                  {a.group === "Shape" ? (
                    <Shapes className="h-3.5 w-3.5 opacity-60 shrink-0" />
                  ) : (
                    <Workflow className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                  )}
                  <span className="truncate">{a.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  {a.shortcut && (
                    <span className="text-[9px] font-mono opacity-60">{a.shortcut}</span>
                  )}
                  <span
                    className="rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      color: "var(--text-muted)",
                    }}
                  >
                    {a.group}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
