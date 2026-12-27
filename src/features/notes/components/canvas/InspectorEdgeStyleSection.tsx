"use client";

import { useApp } from "@/components/providers/AppProvider";
import type {
  CanvasArrowHead,
  CanvasEdgeLineStyle,
  CanvasEdgePathStyle,
  JsonCanvasEdge,
} from "@/contracts";

const EDGE_COLOR_SWATCHES = [
  "#1e293b",
  "#2563eb",
  "#16a34a",
  "#d97706",
  "#dc2626",
  "#7c3aed",
  "#0284c7",
  "#64748b",
];

const ARROW_OPTIONS: Array<{ value: CanvasArrowHead; label: string }> = [
  { value: "none", label: "None" },
  { value: "arrow", label: "Arrow (Filled)" },
  { value: "open", label: "Open Arrow" },
  { value: "diamond", label: "Diamond (Filled)" },
  { value: "diamond_open", label: "Diamond (Open)" },
  { value: "circle", label: "Circle (Filled)" },
  { value: "circle_open", label: "Circle (Open)" },
  { value: "uml_inheritance", label: "UML Inheritance" },
  { value: "uml_composition", label: "UML Composition" },
  { value: "uml_aggregation", label: "UML Aggregation" },
  { value: "erd_one", label: "ERD One (|)" },
  { value: "erd_only_one", label: "ERD Only One (||)" },
  { value: "erd_zero_one", label: "ERD Zero or One (o|)" },
  { value: "erd_many", label: "ERD Many (<)" },
  { value: "erd_one_many", label: "ERD One or Many (|<)" },
  { value: "erd_zero_many", label: "ERD Zero or Many (o<)" },
];

type TranslateFn = ReturnType<typeof useApp>["t"];

function EdgeArrowSelectors({
  selectedEdge,
  t,
  onUpdateEdge,
}: {
  selectedEdge: JsonCanvasEdge;
  t: TranslateFn;
  onUpdateEdge: (patch: Partial<JsonCanvasEdge>) => void;
}) {
  const fromValue =
    selectedEdge.pwFromArrow || (selectedEdge.fromEnd === "arrow" ? "arrow" : "none");
  const toValue =
    selectedEdge.pwToArrow || (selectedEdge.toEnd === "none" ? "none" : "arrow");

  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {t("canvasStyleStartArrow")}
        </label>
        <select
          value={fromValue}
          onChange={(e) =>
            onUpdateEdge({
              pwFromArrow: e.target.value as CanvasArrowHead,
              fromEnd: e.target.value === "none" ? "none" : "arrow",
            })
          }
          className="w-full rounded-lg border px-1.5 py-1 text-[10px]"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          {ARROW_OPTIONS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {t("canvasStyleEndArrow")}
        </label>
        <select
          value={toValue}
          onChange={(e) =>
            onUpdateEdge({
              pwToArrow: e.target.value as CanvasArrowHead,
              toEnd: e.target.value === "none" ? "none" : "arrow",
            })
          }
          className="w-full rounded-lg border px-1.5 py-1 text-[10px]"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          {ARROW_OPTIONS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function EdgeSlidersAndLabelSection({
  selectedEdge,
  locale,
  t,
  onUpdateEdge,
}: {
  selectedEdge: JsonCanvasEdge;
  locale: string;
  t: TranslateFn;
  onUpdateEdge: (patch: Partial<JsonCanvasEdge>) => void;
}) {
  return (
    <>
      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {t("canvasStyleStrokeWidth")}: {selectedEdge.pwStrokeWidth ?? 2}px
        </label>
        <input
          type="range"
          min={1}
          max={8}
          step={0.5}
          value={selectedEdge.pwStrokeWidth ?? 2}
          onChange={(e) => onUpdateEdge({ pwStrokeWidth: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Vị trí nhãn" : "Label Position"}:{" "}
          {Math.round((selectedEdge.pwLabelOffset ?? 0.5) * 100)}%
        </label>
        <input
          type="range"
          min={0.15}
          max={0.85}
          step={0.05}
          value={selectedEdge.pwLabelOffset ?? 0.5}
          onChange={(e) => onUpdateEdge({ pwLabelOffset: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Cỡ chữ nhãn" : "Label Font Size"}: {selectedEdge.pwFontSize ?? 11}px
        </label>
        <input
          type="range"
          min={8}
          max={24}
          step={1}
          value={selectedEdge.pwFontSize ?? 11}
          onChange={(e) => onUpdateEdge({ pwFontSize: Number(e.target.value) })}
          className="w-full"
        />
      </div>

      <div className="flex items-center justify-between text-[10px]">
        <span className="font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Nền nhãn" : "Label Bg"}
        </span>
        <div className="flex items-center gap-1">
          <input
            type="color"
            value={selectedEdge.pwLabelBg?.startsWith("#") ? selectedEdge.pwLabelBg : "#ffffff"}
            onChange={(e) => onUpdateEdge({ pwLabelBg: e.target.value })}
            className="h-5 w-7 cursor-pointer rounded border"
          />
          {selectedEdge.pwLabelBg && (
            <button
              type="button"
              onClick={() => onUpdateEdge({ pwLabelBg: undefined })}
              className="rounded border px-1.5 py-0.5 text-[9px] cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              Auto
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function EdgeBehaviorToggles({
  selectedEdge,
  locale,
  t,
  onUpdateEdge,
}: {
  selectedEdge: JsonCanvasEdge;
  locale: string;
  t: TranslateFn;
  onUpdateEdge: (patch: Partial<JsonCanvasEdge>) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-2 text-[11px] cursor-pointer">
        <input
          type="checkbox"
          checked={selectedEdge.pwRounded !== false}
          onChange={(e) => onUpdateEdge({ pwRounded: e.target.checked })}
        />
        <span>{locale === "vi" ? "Bo góc đường nối" : "Rounded Corners"}</span>
      </label>
      <label className="flex items-center gap-2 text-[11px] cursor-pointer">
        <input
          type="checkbox"
          checked={Boolean(selectedEdge.pwAnimated)}
          onChange={(e) => onUpdateEdge({ pwAnimated: e.target.checked })}
        />
        <span>{locale === "vi" ? "Hiệu ứng dòng chảy (Animated)" : "Animated Flow"}</span>
      </label>
      <label className="flex items-center gap-2 text-[11px] cursor-pointer">
        <input
          type="checkbox"
          checked={Boolean(selectedEdge.pwAutoRoute)}
          onChange={(e) => onUpdateEdge({ pwAutoRoute: e.target.checked })}
        />
        <span>{t("canvasStyleAutoRoute")}</span>
      </label>
      <label className="flex items-center gap-2 text-[11px] cursor-pointer">
        <input
          type="checkbox"
          checked={Boolean(selectedEdge.pwFloatingFrom && selectedEdge.pwFloatingTo)}
          onChange={(e) =>
            onUpdateEdge({
              pwFloatingFrom: e.target.checked,
              pwFloatingTo: e.target.checked,
            })
          }
        />
        <span>{locale === "vi" ? "Bám đường biên (Floating)" : "Floating Perimeter"}</span>
      </label>
      <div className="flex items-center justify-between pt-1">
        <span className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Nhảy dây" : "Line Jump"}
        </span>
        <select
          value={selectedEdge.pwJumpStyle ?? ""}
          onChange={(e) =>
            onUpdateEdge({
              pwJumpStyle: (e.target.value || undefined) as "none" | "arc" | "gap" | undefined,
            })
          }
          className="rounded border px-1.5 py-0.5 text-[10px]"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <option value="">{locale === "vi" ? "Mặc định trang" : "Default"}</option>
          <option value="none">None</option>
          <option value="arc">Arc</option>
          <option value="gap">Gap</option>
        </select>
      </div>
    </div>
  );
}

export function InspectorEdgeStyleSection({
  selectedEdge,
  onUpdateEdge,
}: {
  selectedEdge: JsonCanvasEdge;
  onUpdateEdge: (patch: Partial<JsonCanvasEdge>) => void;
}) {
  const { t, locale } = useApp();
  const pathStyle = selectedEdge.pwPathStyle || "bezier";
  const lineStyle = selectedEdge.pwLineStyle || "solid";

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {t("canvasStylePath")}
        </label>
        <div className="grid grid-cols-3 gap-1">
          {(["bezier", "orthogonal", "straight"] as CanvasEdgePathStyle[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onUpdateEdge({ pwPathStyle: p })}
              className="rounded-lg border px-1.5 py-1 text-[10px] capitalize cursor-pointer"
              style={{
                borderColor: pathStyle === p ? "var(--accent)" : "var(--border-subtle)",
                backgroundColor: pathStyle === p ? "var(--accent-soft)" : "transparent",
              }}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {t("canvasStyleDash")}
        </label>
        <div className="grid grid-cols-3 gap-1">
          {(["solid", "dashed", "dotted"] as CanvasEdgeLineStyle[]).map((ls) => (
            <button
              key={ls}
              type="button"
              onClick={() => onUpdateEdge({ pwLineStyle: ls })}
              className="rounded-lg border px-1.5 py-1 text-[10px] capitalize cursor-pointer"
              style={{
                borderColor: lineStyle === ls ? "var(--accent)" : "var(--border-subtle)",
                backgroundColor: lineStyle === ls ? "var(--accent-soft)" : "transparent",
              }}
            >
              {ls}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {t("canvasStyleStroke")}
        </label>
        <div className="flex flex-wrap items-center gap-1">
          {EDGE_COLOR_SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onUpdateEdge({ color: c })}
              className="h-5 w-5 rounded border cursor-pointer"
              style={{
                backgroundColor: c,
                borderColor: selectedEdge.color === c ? "var(--accent)" : "var(--border-subtle)",
              }}
            />
          ))}
          <input
            type="color"
            value={selectedEdge.color?.startsWith("#") ? selectedEdge.color : "#64748b"}
            onChange={(e) => onUpdateEdge({ color: e.target.value })}
            title={locale === "vi" ? "Màu tùy chỉnh" : "Custom color"}
            className="h-5 w-6 cursor-pointer rounded border"
          />
        </div>
      </div>

      <EdgeArrowSelectors selectedEdge={selectedEdge} t={t} onUpdateEdge={onUpdateEdge} />
      <EdgeSlidersAndLabelSection
        selectedEdge={selectedEdge}
        locale={locale}
        t={t}
        onUpdateEdge={onUpdateEdge}
      />
      <EdgeBehaviorToggles
        selectedEdge={selectedEdge}
        locale={locale}
        t={t}
        onUpdateEdge={onUpdateEdge}
      />

      {(selectedEdge.pwWaypoints?.length ?? 0) > 0 && (
        <button
          type="button"
          onClick={() => onUpdateEdge({ pwWaypoints: [] })}
          className="w-full rounded-lg border px-2 py-1 text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {t("canvasStyleWaypointsClear")}
        </button>
      )}
    </div>
  );
}
