"use client";

import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical,
  AlignStartHorizontal, AlignStartVertical, FlipHorizontal2, FlipVertical2, Group,
  Lock, Presentation, RotateCcw, RotateCw, Ungroup, Unlock,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasNode } from "@/contracts";
import type { AlignMode } from "./canvas-layout";

interface InspectorArrangeTabProps {
  selectedNodes: JsonCanvasNode[];
  onUpdateGeometry: (patch: Partial<JsonCanvasNode>) => void;
  onRotate: (angle: number, absolute?: boolean) => void;
  onFlip: (axis: "x" | "y") => void;
  onReorderZ: (dir: "front" | "back" | "forward" | "backward") => void;
  onAlign: (mode: AlignMode) => void;
  onDistribute: (axis: "horizontal" | "vertical") => void;
  onMatchWidth: () => void;
  onMatchHeight: () => void;
  onGroupLogical: () => void;
  onUngroupLogical: () => void;
  onToggleLock: () => void;
}

const Z_ORDER_ACTIONS = [
  { dir: "front", vi: "Lên trên cùng", en: "Bring to Front" },
  { dir: "back", vi: "Xuống dưới cùng", en: "Send to Back" },
  { dir: "forward", vi: "Lên 1 bậc", en: "Bring Forward" },
  { dir: "backward", vi: "Xuống 1 bậc", en: "Send Backward" },
] as const;

const ALIGN_ACTIONS = [
  { m: "left", Icon: AlignStartVertical },
  { m: "center-h", Icon: AlignCenterVertical },
  { m: "right", Icon: AlignEndVertical },
  { m: "top", Icon: AlignStartHorizontal },
  { m: "center-v", Icon: AlignCenterHorizontal },
  { m: "bottom", Icon: AlignEndHorizontal },
] as const;

const ICON_BTN_CLS =
  "flex items-center justify-center rounded-lg border py-1 hover:bg-[var(--bg-hover)] cursor-pointer";

function PositionSizeSection({
  first, isLocked, locale, onUpdateGeometry,
}: {
  first: JsonCanvasNode;
  isLocked: boolean;
  locale: string;
  onUpdateGeometry: (patch: Partial<JsonCanvasNode>) => void;
}) {
  const fields = [
    { k: "x", label: "X", val: Math.round(first.x) },
    { k: "y", label: "Y", val: Math.round(first.y) },
    { k: "width", label: "W", val: Math.round(first.width) },
    { k: "height", label: "H", val: Math.round(first.height) },
  ] as const;

  return (
    <div className="space-y-1.5">
      <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
        {locale === "vi" ? "Vị trí & Kích thước" : "Position & Size"}
      </label>
      <div className="grid grid-cols-2 gap-1.5">
        {fields.map((f) => (
          <label
            key={f.k}
            className="flex items-center gap-1 rounded-lg border px-2 py-1"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-primary)" }}
          >
            <span className="text-[10px] font-bold" style={{ color: "var(--text-muted)" }}>
              {f.label}
            </span>
            <input
              type="number"
              disabled={isLocked}
              value={f.val}
              onChange={(e) => {
                const num = Number(e.target.value);
                if (!Number.isFinite(num)) return;
                if ((f.k === "width" || f.k === "height") && num < 24) return;
                onUpdateGeometry({ [f.k]: Math.round(num) });
              }}
              className="w-full bg-transparent text-right text-[11px] tabular-nums outline-none disabled:opacity-45"
            />
          </label>
        ))}
      </div>
    </div>
  );
}

function RotateFlipSection({
  first, isLocked, locale, onRotate, onFlip,
}: {
  first: JsonCanvasNode;
  isLocked: boolean;
  locale: string;
  onRotate: (angle: number, absolute?: boolean) => void;
  onFlip: (axis: "x" | "y") => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Xoay & Lật" : "Rotate & Flip"}
        </label>
        <span className="text-[10px] tabular-nums" style={{ color: "var(--text-muted)" }}>
          {Math.round(first.pwRotation ?? 0)}°
        </span>
      </div>
      <input
        type="range"
        disabled={isLocked}
        min={-180}
        max={180}
        step={5}
        value={first.pwRotation ?? 0}
        onChange={(e) => onRotate(Number(e.target.value), true)}
        className="w-full disabled:opacity-45"
      />
      <div className="grid grid-cols-5 gap-1">
        <button type="button" onClick={() => onRotate(-90)} className={ICON_BTN_CLS} style={{ borderColor: "var(--border-subtle)" }} title="-90°">
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onRotate(0, true)}
          className="rounded-lg border py-1 text-[10px] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
          title="Reset 0°"
        >
          0°
        </button>
        <button type="button" onClick={() => onRotate(90)} className={ICON_BTN_CLS} style={{ borderColor: "var(--border-subtle)" }} title="+90°">
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onFlip("x")}
          className={ICON_BTN_CLS}
          style={{
            borderColor: first.pwFlipX ? "var(--accent)" : "var(--border-subtle)",
            backgroundColor: first.pwFlipX ? "var(--accent-soft)" : "transparent",
          }}
          title="Flip Horizontal"
        >
          <FlipHorizontal2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onFlip("y")}
          className={ICON_BTN_CLS}
          style={{
            borderColor: first.pwFlipY ? "var(--accent)" : "var(--border-subtle)",
            backgroundColor: first.pwFlipY ? "var(--accent-soft)" : "transparent",
          }}
          title="Flip Vertical"
        >
          <FlipVertical2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function AlignDistributeSection({
  locale, onAlign, onDistribute, onMatchWidth, onMatchHeight,
}: {
  locale: string;
  onAlign: (mode: AlignMode) => void;
  onDistribute: (axis: "horizontal" | "vertical") => void;
  onMatchWidth: () => void;
  onMatchHeight: () => void;
}) {
  const distributeButtons = [
    { key: "dh", label: locale === "vi" ? "Đều ngang" : "Distribute H", onClick: () => onDistribute("horizontal") },
    { key: "dv", label: locale === "vi" ? "Đều dọc" : "Distribute V", onClick: () => onDistribute("vertical") },
    { key: "mw", label: locale === "vi" ? "Cùng rộng" : "Same Width", onClick: onMatchWidth },
    { key: "mh", label: locale === "vi" ? "Cùng cao" : "Same Height", onClick: onMatchHeight },
  ];

  return (
    <div className="space-y-1.5">
      <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
        {locale === "vi" ? "Căn chỉnh & Phân bố" : "Align & Distribute"}
      </label>
      <div className="grid grid-cols-6 gap-1">
        {ALIGN_ACTIONS.map(({ m, Icon }) => (
          <button
            key={m}
            type="button"
            onClick={() => onAlign(m)}
            className="flex items-center justify-center rounded border py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: "var(--border-subtle)" }}
            title={m}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1">
        {distributeButtons.map((btn) => (
          <button
            key={btn.key}
            type="button"
            onClick={btn.onClick}
            className="rounded-lg border px-2 py-1 text-[10px] hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {btn.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function PresentationSlideSection({
  first, locale, onUpdateGeometry,
}: {
  first: JsonCanvasNode;
  locale: string;
  onUpdateGeometry: (patch: Partial<JsonCanvasNode>) => void;
}) {
  return (
    <div className="space-y-1.5 border-t pt-2.5" style={{ borderColor: "var(--border-subtle)" }}>
      <div className="flex items-center gap-1 text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
        <Presentation className="h-3 w-3" />
        <span>{locale === "vi" ? "Bước trình chiếu (Slide)" : "Presentation Slide"}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <input
          type="number"
          min={0}
          max={100}
          placeholder="#"
          value={first.pwFrameOrder ?? ""}
          onChange={(e) => {
            const v = Number(e.target.value);
            onUpdateGeometry({ pwFrameOrder: v > 0 ? Math.round(v) : undefined });
          }}
          className="w-16 rounded-lg border px-2 py-1 text-[11px] outline-none"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        />
        <input
          value={first.pwFrameTitle ?? ""}
          onChange={(e) => onUpdateGeometry({ pwFrameTitle: e.target.value || undefined })}
          placeholder={locale === "vi" ? "Tên slide..." : "Slide title..."}
          className="flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        />
      </div>
    </div>
  );
}

export function InspectorArrangeTab({
  selectedNodes, onUpdateGeometry, onRotate, onFlip, onReorderZ, onAlign, onDistribute,
  onMatchWidth, onMatchHeight, onGroupLogical, onUngroupLogical, onToggleLock,
}: InspectorArrangeTabProps) {
  const { t, locale } = useApp();
  const first = selectedNodes[0] ?? null;

  if (!first) {
    return (
      <div className="py-8 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
        {t("canvasNoSelectionHint")}
      </div>
    );
  }

  const isMulti = selectedNodes.length >= 2;
  const hasGroup = selectedNodes.some((n) => Boolean(n.pwGroupId));
  const isLocked = Boolean(first.pwLocked);
  const lockLabel = first.pwLocked
    ? locale === "vi" ? "Mở khóa" : "Unlock"
    : locale === "vi" ? "Khóa" : "Lock";

  return (
    <div className="space-y-3">
      {selectedNodes.length === 1 && (
        <PositionSizeSection first={first} isLocked={isLocked} locale={locale} onUpdateGeometry={onUpdateGeometry} />
      )}
      <RotateFlipSection first={first} isLocked={isLocked} locale={locale} onRotate={onRotate} onFlip={onFlip} />
      <div className="space-y-1">
        <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Thứ tự lớp (Z-Order)" : "Order"}
        </label>
        <div className="grid grid-cols-2 gap-1">
          {Z_ORDER_ACTIONS.map((item) => (
            <button
              key={item.dir}
              type="button"
              onClick={() => onReorderZ(item.dir)}
              className="rounded-lg border px-2 py-1 text-[10px] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {locale === "vi" ? item.vi : item.en}
            </button>
          ))}
        </div>
      </div>
      {isMulti && (
        <AlignDistributeSection
          locale={locale}
          onAlign={onAlign}
          onDistribute={onDistribute}
          onMatchWidth={onMatchWidth}
          onMatchHeight={onMatchHeight}
        />
      )}
      <div className="grid grid-cols-2 gap-1.5">
        {isMulti && (
          <button
            type="button"
            onClick={onGroupLogical}
            className="inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Group className="h-3.5 w-3.5" />
            <span>{locale === "vi" ? "Nhóm (Group)" : "Group"}</span>
          </button>
        )}
        {hasGroup && (
          <button
            type="button"
            onClick={onUngroupLogical}
            className="inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Ungroup className="h-3.5 w-3.5" />
            <span>{locale === "vi" ? "Tách nhóm" : "Ungroup"}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onToggleLock}
          className="inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {first.pwLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          <span>{lockLabel}</span>
        </button>
      </div>
      {selectedNodes.length === 1 && (
        <PresentationSlideSection first={first} locale={locale} onUpdateGeometry={onUpdateGeometry} />
      )}
    </div>
  );
}
