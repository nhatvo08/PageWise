"use client";

import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Lock,
  MoveRight,
  Plus,
  Trash2,
  Unlock,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasLayer } from "@/contracts";

interface InspectorLayersTabProps {
  layers: CanvasLayer[];
  activeLayerId: string;
  hasSelectedNodes: boolean;
  onSelectActiveLayer: (layerId: string) => void;
  onAddLayer: () => void;
  onRenameLayer: (layerId: string, name: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onToggleLayerVisible: (layerId: string) => void;
  onToggleLayerLocked: (layerId: string) => void;
  onSetLayerOpacity: (layerId: string, opacity: number) => void;
  onReorderLayers: (fromIdx: number, toIdx: number) => void;
  onMoveSelectionToLayer: (layerId: string) => void;
}

export function InspectorLayersTab({
  layers,
  activeLayerId,
  hasSelectedNodes,
  onSelectActiveLayer,
  onAddLayer,
  onRenameLayer,
  onDeleteLayer,
  onToggleLayerVisible,
  onToggleLayerLocked,
  onSetLayerOpacity,
  onReorderLayers,
  onMoveSelectionToLayer,
}: InspectorLayersTabProps) {
  const { t, locale } = useApp();

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span
          className="text-[10px] font-bold uppercase"
          style={{ color: "var(--text-muted)" }}
        >
          {t("canvasTabLayers")} ({layers.length})
        </span>
        <button
          type="button"
          onClick={onAddLayer}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <Plus className="h-3 w-3" />
          <span>{t("canvasLayerAdd")}</span>
        </button>
      </div>

      <div className="space-y-1.5">
        {layers.map((layer, idx) => {
          const isActive = layer.id === activeLayerId;
          return (
            <div
              key={layer.id}
              onClick={() => onSelectActiveLayer(layer.id)}
              className="rounded-xl border p-2 space-y-1.5 cursor-pointer"
              style={{
                borderColor: isActive ? "var(--accent)" : "var(--border-subtle)",
                backgroundColor: isActive
                  ? "var(--accent-soft)"
                  : "var(--bg-primary)",
              }}
            >
              <div className="flex items-center gap-1">
                <input
                  value={layer.name}
                  onChange={(e) => onRenameLayer(layer.id, e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  className="min-w-0 flex-1 bg-transparent text-[11px] font-semibold outline-none"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleLayerVisible(layer.id);
                  }}
                  className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                  title="Visibility"
                >
                  {layer.visible ? (
                    <Eye className="h-3 w-3" />
                  ) : (
                    <EyeOff className="h-3 w-3 opacity-45" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleLayerLocked(layer.id);
                  }}
                  className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                  title="Lock"
                >
                  {layer.locked ? (
                    <Lock className="h-3 w-3 text-amber-500" />
                  ) : (
                    <Unlock className="h-3 w-3 opacity-60" />
                  )}
                </button>
                {layers.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteLayer(layer.id);
                    }}
                    className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ color: "var(--danger)" }}
                    title="Delete layer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-1 text-[10px]">
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={layer.opacity ?? 1}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    onSetLayerOpacity(layer.id, Number(e.target.value))
                  }
                  className="w-24"
                />
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      onReorderLayers(idx, idx - 1);
                    }}
                    className="rounded p-0.5 hover:bg-[var(--bg-hover)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === layers.length - 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      onReorderLayers(idx, idx + 1);
                    }}
                    className="rounded p-0.5 hover:bg-[var(--bg-hover)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  {hasSelectedNodes && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveSelectionToLayer(layer.id);
                      }}
                      title={
                        locale === "vi"
                          ? "Chuyển vùng chọn vào lớp này"
                          : "Move selection to layer"
                      }
                      className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <MoveRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
