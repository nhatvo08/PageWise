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

interface ActionSpec {
  id: string;
  group: string;
  vi: string;
  en: string;
  shortcut?: string;
  run?: () => void;
}

const LAYOUT_SPECS: ReadonlyArray<{
  id: string;
  vi: string;
  en: string;
  kind: "tree-tb" | "tree-lr" | "grid";
}> = [
  { id: "lay_tb", vi: "Tự sắp xếp dạng cây (Trên → Dưới)", en: "Auto Layout Tree (Top → Bottom)", kind: "tree-tb" },
  { id: "lay_lr", vi: "Tự sắp xếp dạng cây (Trái → Phải)", en: "Auto Layout Tree (Left → Right)", kind: "tree-lr" },
  { id: "lay_grid", vi: "Tự sắp xếp dạng lưới", en: "Auto Layout Grid", kind: "grid" },
];

const TEMPLATE_SPECS: ReadonlyArray<{
  id: string;
  label: string;
  tpl: ExtendedCanvasTemplateId;
}> = [
  { id: "tpl_flow", label: "Template: Flowchart", tpl: "flowchart" },
  { id: "tpl_arch", label: "Template: Architecture", tpl: "architecture" },
  { id: "tpl_uml", label: "Template: UML Class Diagram", tpl: "uml_class_diagram" },
  { id: "tpl_erd", label: "Template: ERD Schema", tpl: "erd_schema" },
  { id: "tpl_mm", label: "Template: Mindmap", tpl: "mindmap" },
  { id: "tpl_swim", label: "Template: Swimlane", tpl: "swimlane" },
  { id: "tpl_cmap", label: "Template: Concept Map", tpl: "concept_map" },
  { id: "tpl_cmp", label: "Template: Comparison", tpl: "comparison" },
  { id: "tpl_corn", label: "Template: Cornell Notes", tpl: "cornell" },
];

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

function buildCommandActions(
  props: Omit<CanvasCommandBarProps, "open" | "onClose">,
  vi: boolean
): CommandAction[] {
  const specs: ActionSpec[] = [
    { id: "ins_text", group: "Insert", vi: "Thêm thẻ văn bản", en: "Add Text Card", shortcut: "T", run: props.onInsertText },
    { id: "ins_grp", group: "Insert", vi: "Thêm khung nhóm (Group)", en: "Add Group Container", run: props.onInsertGroup },
    { id: "ins_tbl", group: "Insert", vi: "Chèn bảng tương tác", en: "Insert Interactive Table", run: props.onInsertTable },
    { id: "act_page", group: "Page", vi: "Thêm trang mới", en: "Add New Page", run: props.onAddPage },
    { id: "act_find", group: "Tools", vi: "Tìm kiếm trên Canvas", en: "Find on Canvas", shortcut: "Ctrl+F", run: props.onOpenSearch },
    { id: "act_ai", group: "Tools", vi: "Mở AI Studio", en: "Open AI Studio", run: props.onOpenAi },
    { id: "act_mermaid", group: "Tools", vi: "Mở trình chuyển đổi Mermaid / SQL / CSV / PlantUML", en: "Open Mermaid / SQL / CSV / PlantUML Importer", run: props.onOpenMermaid },
    { id: "act_meta", group: "Tools", vi: "Sửa dữ liệu & Tags", en: "Edit Data & Tags", shortcut: "Ctrl+M", run: props.onOpenMetadata },
    { id: "act_present", group: "View", vi: "Bắt đầu trình chiếu", en: "Start Presentation", run: props.onStartPresentation },
    { id: "act_undo", group: "Edit", vi: "Hoàn tác (Undo)", en: "Undo", shortcut: "Ctrl+Z", run: props.onUndo },
    { id: "act_redo", group: "Edit", vi: "Làm lại (Redo)", en: "Redo", shortcut: "Ctrl+Y", run: props.onRedo },
    { id: "view_fit", group: "View", vi: "Vừa khung hình (Fit View)", en: "Fit View", shortcut: "Shift+1", run: props.onFitView },
    { id: "view_100", group: "View", vi: "Zoom 100%", en: "Reset Zoom 100%", shortcut: "Ctrl+0", run: props.onResetZoom },
    { id: "view_zen", group: "View", vi: "Chế độ tập trung (Focus Mode)", en: "Toggle Focus Mode", shortcut: "F11", run: props.onToggleFocusMode },
    { id: "view_map", group: "View", vi: "Bật / Tắt Minimap", en: "Toggle Minimap", run: props.onToggleMinimap },
    { id: "act_rulers", group: "View", vi: "Bật / Tắt thước kẻ (Rulers)", en: "Toggle Rulers", run: props.onToggleRulers },
    { id: "act_pageview", group: "View", vi: "Bật / Tắt khung trang in (Page View)", en: "Toggle Page View", run: props.onTogglePageView },
    { id: "act_adapt", group: "View", vi: "Bật / Tắt màu thích nghi Dark Mode", en: "Toggle Adaptive Colors (Dark Mode)", run: props.onToggleAdaptiveColors },
    { id: "act_html", group: "Export", vi: "Xuất HTML Viewer tương tác", en: "Export Interactive HTML Viewer", run: props.onExportHtml },
    { id: "exp_svg", group: "Export", vi: "Xuất .drawio.svg (vector)", en: "Export .drawio.svg (Vector)", run: props.onExportSvg },
    { id: "exp_png", group: "Export", vi: "Xuất .drawio.png (lossless)", en: "Export .drawio.png (Lossless)", run: props.onExportPng },
    { id: "exp_pdf", group: "Export", vi: "In / Xuất PDF", en: "Print / Export PDF", run: props.onExportPdf },
    { id: "exp_dio", group: "Export", vi: "Xuất .drawio XML", en: "Export .drawio XML", run: props.onExportDrawio },
    { id: "exp_json", group: "Export", vi: "Xuất JSON Canvas (.canvas)", en: "Export JSON Canvas (.canvas)", run: props.onExportJson },
    { id: "exp_md", group: "Export", vi: "Xuất dàn ý Markdown (.md)", en: "Export Markdown Outline (.md)", run: props.onExportMarkdown },
  ];

  const baseActions: CommandAction[] = [];
  for (const s of specs) {
    if (!s.run) continue;
    baseActions.push({
      id: s.id,
      group: s.group,
      label: vi ? s.vi : s.en,
      shortcut: s.shortcut,
      run: s.run,
    });
  }

  const layoutActions: CommandAction[] = LAYOUT_SPECS.map((s) => ({
    id: s.id,
    group: "Layout",
    label: vi ? s.vi : s.en,
    run: () => props.onAutoLayout(s.kind),
  }));

  const templateActions: CommandAction[] = TEMPLATE_SPECS.map((s) => ({
    id: s.id,
    group: "Template",
    label: s.label,
    run: () => props.onApplyTemplate(s.tpl),
  }));

  const shapes: CommandAction[] = CANVAS_SHAPE_CATALOG.map((s) => ({
    id: `shp_${s.type}`,
    group: "Shape",
    label: `${vi ? "Chèn" : "Insert"}: ${vi ? s.labelVi : s.labelEn}`,
    run: () => props.onInsertShape(s.type),
  }));

  return [...baseActions, ...layoutActions, ...templateActions, ...shapes];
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

  const actions = useMemo<CommandAction[]>(
    () =>
      buildCommandActions(
        {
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
        },
        locale === "vi"
      ),
    [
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
    ]
  );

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
