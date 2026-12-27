"use client";

import { Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasDiagramSettings } from "@/contracts";
import type { CanvasInputMode } from "./canvas-prefs";

const BG_SWATCHES = [
  "",
  "#ffffff",
  "#f8fafc",
  "#fffbeb",
  "#f0fdf4",
  "#eff6ff",
  "#0f172a",
  "#1e293b",
];

const INPUT_MODES = [
  { id: "trackpad", labelVi: "Trackpad (Kéo)", labelEn: "Trackpad (Pan)" },
  { id: "mouse", labelVi: "Chuột (Zoom)", labelEn: "Mouse (Zoom)" },
] as const;

interface InspectorDiagramTabProps {
  diagram?: CanvasDiagramSettings;
  guidesCount: number;
  snapEnabled?: boolean;
  inputMode?: CanvasInputMode;
  onToggleSnap?: (enabled: boolean) => void;
  onChangeInputMode?: (mode: CanvasInputMode) => void;
  onUpdateDiagram: (patch: Partial<CanvasDiagramSettings>) => void;
  onClearGuides: () => void;
}

function GridSettingsSection({
  d,
  locale,
  onUpdateDiagram,
}: {
  d: CanvasDiagramSettings;
  locale: string;
  onUpdateDiagram: (patch: Partial<CanvasDiagramSettings>) => void;
}) {
  const gridStyle = d.gridStyle ?? "dot";

  return (
    <div className="space-y-1.5">
      <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
        {locale === "vi" ? "Lưới (Grid)" : "Grid"}
      </label>
      <div className="grid grid-cols-3 gap-1">
        {(["dot", "line", "none"] as const).map((gs) => (
          <button
            key={gs}
            type="button"
            onClick={() => onUpdateDiagram({ gridStyle: gs, gridEnabled: gs !== "none" })}
            className="rounded-lg border px-1.5 py-1 text-[10px] capitalize cursor-pointer"
            style={{
              borderColor: gridStyle === gs ? "var(--accent)" : "var(--border-subtle)",
              backgroundColor: gridStyle === gs ? "var(--accent-soft)" : "transparent",
            }}
          >
            {gs}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between text-[10px]">
        <span style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Kích thước ô" : "Grid Size"}: {d.gridSize ?? 20}px
        </span>
        <input
          type="range"
          min={12}
          max={48}
          step={4}
          value={d.gridSize ?? 20}
          onChange={(e) => onUpdateDiagram({ gridSize: Number(e.target.value) })}
          className="w-28"
        />
      </div>
      {gridStyle !== "none" && (
        <div className="flex items-center justify-between text-[10px]">
          <span style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Màu lưới" : "Grid Color"}
          </span>
          <div className="flex items-center gap-1">
            <input
              type="color"
              value={d.gridColor?.startsWith("#") ? d.gridColor : "#94a3b8"}
              onChange={(e) => onUpdateDiagram({ gridColor: e.target.value })}
              className="h-5 w-7 cursor-pointer rounded border"
            />
            {d.gridColor && (
              <button
                type="button"
                onClick={() => onUpdateDiagram({ gridColor: undefined })}
                className="rounded border px-1.5 py-0.5 text-[9px] cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                Auto
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PageViewSection({
  d,
  locale,
  onUpdateDiagram,
}: {
  d: CanvasDiagramSettings;
  locale: string;
  onUpdateDiagram: (patch: Partial<CanvasDiagramSettings>) => void;
}) {
  return (
    <div className="space-y-2 border-t pt-2.5" style={{ borderColor: "var(--border-subtle)" }}>
      <label className="flex items-center justify-between text-[11px] font-semibold cursor-pointer">
        <span>{locale === "vi" ? "Khung trang in (Page View)" : "Page View"}</span>
        <input
          type="checkbox"
          checked={Boolean(d.pageView)}
          onChange={(e) => onUpdateDiagram({ pageView: e.target.checked })}
        />
      </label>
      {d.pageView && (
        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={d.pageFormat ?? "a4"}
            onChange={(e) =>
              onUpdateDiagram({
                pageFormat: e.target.value as CanvasDiagramSettings["pageFormat"],
              })
            }
            className="rounded-lg border px-1.5 py-1 text-[10px]"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <option value="a4">A4</option>
            <option value="letter">Letter</option>
            <option value="16_9">16:9 Slide</option>
            <option value="a3">A3</option>
          </select>
          <select
            value={d.pageOrientation ?? "landscape"}
            onChange={(e) =>
              onUpdateDiagram({
                pageOrientation: e.target.value as CanvasDiagramSettings["pageOrientation"],
              })
            }
            className="rounded-lg border px-1.5 py-1 text-[10px]"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <option value="landscape">{locale === "vi" ? "Ngang" : "Landscape"}</option>
            <option value="portrait">{locale === "vi" ? "Dọc" : "Portrait"}</option>
          </select>
        </div>
      )}
    </div>
  );
}

function GuidesAndSnappingSection({
  d,
  locale,
  guidesCount,
  snapEnabled,
  inputMode,
  onToggleSnap,
  onChangeInputMode,
  onUpdateDiagram,
  onClearGuides,
}: {
  d: CanvasDiagramSettings;
  locale: string;
  guidesCount: number;
  snapEnabled: boolean;
  inputMode: CanvasInputMode;
  onToggleSnap?: (enabled: boolean) => void;
  onChangeInputMode?: (mode: CanvasInputMode) => void;
  onUpdateDiagram: (patch: Partial<CanvasDiagramSettings>) => void;
  onClearGuides: () => void;
}) {
  const defaultEdgeStyle = d.defaultEdgeStyle ?? "orthogonal";

  return (
    <div className="space-y-1.5 border-t pt-2.5" style={{ borderColor: "var(--border-subtle)" }}>
      {onToggleSnap && (
        <label className="flex items-center justify-between text-[11px] cursor-pointer">
          <span>{locale === "vi" ? "Bắt lưới & căn lề (Snap)" : "Snap to Grid & Guides"}</span>
          <input
            type="checkbox"
            checked={snapEnabled}
            onChange={(e) => onToggleSnap(e.target.checked)}
          />
        </label>
      )}
      {onChangeInputMode && (
        <div className="space-y-1 pt-0.5">
          <span className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Cuộn chuột / Trackpad" : "Scroll Wheel Mode"}
          </span>
          <div className="grid grid-cols-2 gap-1">
            {INPUT_MODES.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeInputMode(opt.id)}
                className="rounded-lg border py-1 text-[10px] cursor-pointer"
                style={{
                  borderColor: inputMode === opt.id ? "var(--accent)" : "var(--border-subtle)",
                  backgroundColor: inputMode === opt.id ? "var(--accent-soft)" : "transparent",
                }}
              >
                {locale === "vi" ? opt.labelVi : opt.labelEn}
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="flex items-center justify-between text-[11px] cursor-pointer">
        <span>{locale === "vi" ? "Thước kẻ (Rulers)" : "Show Rulers"}</span>
        <input
          type="checkbox"
          checked={Boolean(d.showRulers)}
          onChange={(e) => onUpdateDiagram({ showRulers: e.target.checked })}
        />
      </label>
      <label className="flex items-center justify-between text-[11px] cursor-pointer">
        <span>
          {locale === "vi" ? "Mũi tên nối nhanh (4 hướng)" : "Quick-Connect Hover Arrows"}
        </span>
        <input
          type="checkbox"
          checked={d.showConnectionArrows !== false}
          onChange={(e) => onUpdateDiagram({ showConnectionArrows: e.target.checked })}
        />
      </label>
      <label className="flex items-center justify-between text-[11px] cursor-pointer">
        <span>
          {locale === "vi" ? "Điểm neo kết nối (Green ×)" : "Connection Points (Green ×)"}
        </span>
        <input
          type="checkbox"
          checked={d.showConnectionPoints !== false}
          onChange={(e) => onUpdateDiagram({ showConnectionPoints: e.target.checked })}
        />
      </label>
      <div className="space-y-1 pt-1">
        <span className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Kiểu dây mặc định" : "Default Connector"}
        </span>
        <div className="grid grid-cols-3 gap-1">
          {(["orthogonal", "bezier", "straight"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onUpdateDiagram({ defaultEdgeStyle: st })}
              className="rounded-lg border py-1 text-[10px] capitalize cursor-pointer"
              style={{
                borderColor: defaultEdgeStyle === st ? "var(--accent)" : "var(--border-subtle)",
                backgroundColor: defaultEdgeStyle === st ? "var(--accent-soft)" : "transparent",
              }}
            >
              {st}
            </button>
          ))}
        </div>
      </div>
      {guidesCount > 0 && (
        <button
          type="button"
          onClick={onClearGuides}
          className="flex w-full items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[10px] hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <Trash2 className="h-3 w-3" />
          <span>
            {locale === "vi"
              ? `Xóa ${guidesCount} đường dẫn thước`
              : `Clear ${guidesCount} Manual Guides`}
          </span>
        </button>
      )}
    </div>
  );
}

export function InspectorDiagramTab({
  diagram,
  guidesCount,
  snapEnabled = true,
  inputMode = "trackpad",
  onToggleSnap,
  onChangeInputMode,
  onUpdateDiagram,
  onClearGuides,
}: InspectorDiagramTabProps) {
  const { locale } = useApp();
  const d = diagram ?? {};

  return (
    <div className="space-y-3">
      <GridSettingsSection d={d} locale={locale} onUpdateDiagram={onUpdateDiagram} />

      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Màu nền bảng" : "Background"}
        </label>
        <div className="flex flex-wrap gap-1.5">
          {BG_SWATCHES.map((c) => (
            <button
              key={c || "auto"}
              type="button"
              onClick={() => onUpdateDiagram({ backgroundColor: c || undefined })}
              title={c || "Theme Default"}
              className="h-5 w-5 rounded border text-[8px] cursor-pointer"
              style={{
                backgroundColor: c || "var(--bg-primary)",
                borderColor:
                  (d.backgroundColor || "") === c ? "var(--accent)" : "var(--border-subtle)",
              }}
            >
              {!c ? "A" : ""}
            </button>
          ))}
        </div>
      </div>

      <PageViewSection d={d} locale={locale} onUpdateDiagram={onUpdateDiagram} />

      <GuidesAndSnappingSection
        d={d}
        locale={locale}
        guidesCount={guidesCount}
        snapEnabled={snapEnabled}
        inputMode={inputMode}
        onToggleSnap={onToggleSnap}
        onChangeInputMode={onChangeInputMode}
        onUpdateDiagram={onUpdateDiagram}
        onClearGuides={onClearGuides}
      />
    </div>
  );
}
