"use client";

import { useState } from "react";
import {
  Database,
  Grid3X3,
  Layers,
  Move,
  Palette,
  Type,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  CanvasDiagramSettings,
  CanvasLayer,
  CanvasNodeStyle,
  CanvasShapeType,
  JsonCanvasData,
  JsonCanvasEdge,
  JsonCanvasNode,
} from "@/contracts";
import type { AlignMode } from "./canvas-layout";
import type { CanvasInputMode } from "./canvas-prefs";
import { InspectorArrangeTab } from "./InspectorArrangeTab";
import { InspectorDataTab } from "./InspectorDataTab";
import { InspectorDiagramTab } from "./InspectorDiagramTab";
import { InspectorLayersTab } from "./InspectorLayersTab";
import { InspectorStyleTab } from "./InspectorStyleTab";
import { InspectorTextTab } from "./InspectorTextTab";

type FormatTab = "style" | "text" | "arrange" | "diagram" | "layers" | "data";

interface CanvasInspectorPanelProps {
  data: JsonCanvasData;
  selectedNodes: JsonCanvasNode[];
  selectedEdge: JsonCanvasEdge | null;
  layers: CanvasLayer[];
  activeLayerId: string;
  diagram?: CanvasDiagramSettings;
  guidesCount?: number;
  snapEnabled?: boolean;
  inputMode?: CanvasInputMode;
  onToggleSnap?: (enabled: boolean) => void;
  onChangeInputMode?: (mode: CanvasInputMode) => void;
  onSelectActiveLayer: (layerId: string) => void;
  onAddLayer: () => void;
  onRenameLayer: (layerId: string, name: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onToggleLayerVisible: (layerId: string) => void;
  onToggleLayerLocked: (layerId: string) => void;
  onSetLayerOpacity: (layerId: string, opacity: number) => void;
  onReorderLayers: (fromIdx: number, toIdx: number) => void;
  onMoveSelectionToLayer: (layerId: string) => void;
  onUpdateNodeStyle: (patch: Partial<CanvasNodeStyle>) => void;
  onUpdateNodeShape: (shape: CanvasShapeType) => void;
  onUpdateNodeGeometry?: (patch: Partial<JsonCanvasNode>) => void;
  onAutosizeSelection?: () => void;
  onUpdateTableRows?: (nodeId: string, rows: string[]) => void;
  onUpdateEdge: (patch: Partial<JsonCanvasEdge>) => void;
  onReorderZ: (dir: "front" | "back" | "forward" | "backward") => void;
  onRotate?: (angle: number, absolute?: boolean) => void;
  onFlip?: (axis: "x" | "y") => void;
  onAlign?: (mode: AlignMode) => void;
  onDistribute?: (axis: "horizontal" | "vertical") => void;
  onMatchWidth?: () => void;
  onMatchHeight?: () => void;
  onGroupLogical?: () => void;
  onUngroupLogical?: () => void;
  onToggleLock?: () => void;
  onUpdateDiagram?: (patch: Partial<CanvasDiagramSettings>) => void;
  onClearGuides?: () => void;
  onToggleTagHidden?: (tag: string) => void;
  onSelectNode?: (nodeId: string) => void;
  onOpenMetadataModal?: () => void;
  onOpenTableEditor?: () => void;
  onReplaceAllText?: (find: string, replace: string, caseSensitive?: boolean) => number;
  onClose: () => void;
}

export function CanvasInspectorPanel({
  data,
  selectedNodes,
  selectedEdge,
  layers,
  activeLayerId,
  diagram,
  guidesCount = 0,
  snapEnabled,
  inputMode,
  onToggleSnap,
  onChangeInputMode,
  onSelectActiveLayer,
  onAddLayer,
  onRenameLayer,
  onDeleteLayer,
  onToggleLayerVisible,
  onToggleLayerLocked,
  onSetLayerOpacity,
  onReorderLayers,
  onMoveSelectionToLayer,
  onUpdateNodeStyle,
  onUpdateNodeShape,
  onUpdateNodeGeometry,
  onAutosizeSelection,
  onUpdateTableRows,
  onUpdateEdge,
  onReorderZ,
  onRotate,
  onFlip,
  onAlign,
  onDistribute,
  onMatchWidth,
  onMatchHeight,
  onGroupLogical,
  onUngroupLogical,
  onToggleLock,
  onUpdateDiagram,
  onClearGuides,
  onToggleTagHidden,
  onSelectNode,
  onOpenMetadataModal,
  onOpenTableEditor,
  onReplaceAllText,
  onClose,
}: CanvasInspectorPanelProps) {
  const { locale } = useApp();
  const [tab, setTab] = useState<FormatTab>("style");

  const tabs: Array<{ id: FormatTab; label: string; Icon: typeof Palette }> = [
    { id: "style", label: locale === "vi" ? "Kiểu" : "Style", Icon: Palette },
    { id: "text", label: locale === "vi" ? "Chữ" : "Text", Icon: Type },
    { id: "arrange", label: locale === "vi" ? "Xếp" : "Arr", Icon: Move },
    { id: "diagram", label: locale === "vi" ? "Trang" : "Page", Icon: Grid3X3 },
    { id: "layers", label: locale === "vi" ? "Lớp" : "Layer", Icon: Layers },
    { id: "data", label: locale === "vi" ? "Data" : "Data", Icon: Database },
  ];

  return (
    <aside
      className="flex h-full w-64 shrink-0 flex-col overflow-hidden border-l select-none"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        className="flex items-center justify-between border-b px-2 py-1.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-0.5">
          {tabs.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                title={label}
                className="flex flex-col items-center gap-0.5 rounded-lg px-1.5 py-1 text-[9.5px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          aria-label="Close"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 text-[11px]">
        {tab === "style" && (
          <InspectorStyleTab
            selectedNodes={selectedNodes}
            selectedEdge={selectedEdge}
            onUpdateNodeStyle={onUpdateNodeStyle}
            onUpdateNodeShape={onUpdateNodeShape}
            onUpdateNode={onUpdateNodeGeometry}
            onAutosize={onAutosizeSelection}
            onUpdateEdge={onUpdateEdge}
          />
        )}
        {tab === "text" && (
          <InspectorTextTab
            selectedNodes={selectedNodes}
            onUpdateNodeStyle={onUpdateNodeStyle}
            onUpdateTableRows={(id, rows) => onUpdateTableRows?.(id, rows)}
          />
        )}
        {tab === "arrange" && (
          <InspectorArrangeTab
            selectedNodes={selectedNodes}
            onUpdateGeometry={(patch) => onUpdateNodeGeometry?.(patch)}
            onRotate={(a, abs) => onRotate?.(a, abs)}
            onFlip={(axis) => onFlip?.(axis)}
            onReorderZ={onReorderZ}
            onAlign={(m) => onAlign?.(m)}
            onDistribute={(ax) => onDistribute?.(ax)}
            onMatchWidth={() => onMatchWidth?.()}
            onMatchHeight={() => onMatchHeight?.()}
            onGroupLogical={() => onGroupLogical?.()}
            onUngroupLogical={() => onUngroupLogical?.()}
            onToggleLock={() => onToggleLock?.()}
          />
        )}
        {tab === "diagram" && (
          <InspectorDiagramTab
            diagram={diagram}
            guidesCount={guidesCount}
            snapEnabled={snapEnabled}
            inputMode={inputMode}
            onToggleSnap={onToggleSnap}
            onChangeInputMode={onChangeInputMode}
            onUpdateDiagram={(p) => onUpdateDiagram?.(p)}
            onClearGuides={() => onClearGuides?.()}
          />
        )}
        {tab === "layers" && (
          <InspectorLayersTab
            layers={layers}
            activeLayerId={activeLayerId}
            hasSelectedNodes={selectedNodes.length > 0}
            onSelectActiveLayer={onSelectActiveLayer}
            onAddLayer={onAddLayer}
            onRenameLayer={onRenameLayer}
            onDeleteLayer={onDeleteLayer}
            onToggleLayerVisible={onToggleLayerVisible}
            onToggleLayerLocked={onToggleLayerLocked}
            onSetLayerOpacity={onSetLayerOpacity}
            onReorderLayers={onReorderLayers}
            onMoveSelectionToLayer={onMoveSelectionToLayer}
          />
        )}
        {tab === "data" && (
          <InspectorDataTab
            data={data}
            selectedNodes={selectedNodes}
            diagram={diagram}
            onToggleTagHidden={(tag) => onToggleTagHidden?.(tag)}
            onSelectNode={(id) => onSelectNode?.(id)}
            onOpenMetadataModal={() => onOpenMetadataModal?.()}
            onOpenTableEditor={onOpenTableEditor}
            onUpdateDiagram={(p) => onUpdateDiagram?.(p)}
            onReplaceAllText={(f, r, cs) => onReplaceAllText?.(f, r, cs) ?? 0}
          />
        )}
      </div>
    </aside>
  );
}
