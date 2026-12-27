"use client";

import {
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  LayoutTemplate,
  Trash2,
} from "lucide-react";
import type { CanvasShapeType } from "@/contracts";
import type { ShapeCategoryDescriptor, ShapeDefinition } from "@/core/shapes";
import { CanvasShapeSvg } from "./canvas-shapes";
import type { ScratchpadItem } from "./canvas-scratchpad";
import type { ExtendedCanvasTemplateId } from "./canvas-templates";

export function ShapesScratchpadSection({
  scratchpad,
  hasSelection,
  locale,
  onSave,
  onInsert,
  onDelete,
}: {
  scratchpad: ScratchpadItem[];
  hasSelection: boolean;
  locale: string;
  onSave: () => void;
  onInsert?: (item: ScratchpadItem) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div
      className="rounded-xl border p-2 space-y-1.5"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-primary)",
      }}
    >
      <div className="flex items-center justify-between">
        <span
          className="text-[10px] font-bold uppercase tracking-wide"
          style={{ color: "var(--text-muted)" }}
        >
          Scratchpad ({scratchpad.length})
        </span>
        <button
          type="button"
          disabled={!hasSelection}
          onClick={onSave}
          title={
            locale === "vi"
              ? "Lưu hình đang chọn vào Scratchpad"
              : "Save selected shape to Scratchpad"
          }
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
          style={{ color: "var(--accent)" }}
        >
          <BookmarkPlus className="h-3 w-3" />
          <span>{locale === "vi" ? "Lưu" : "Save"}</span>
        </button>
      </div>
      {scratchpad.length === 0 ? (
        <div className="text-[10px] leading-snug" style={{ color: "var(--text-muted)" }}>
          {locale === "vi"
            ? "Chọn 1 hình bất kỳ rồi bấm Lưu để tái sử dụng nhanh."
            : "Select any shape and click Save for quick reuse."}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1">
          {scratchpad.map((item) => (
            <div key={item.id} className="group relative">
              <button
                type="button"
                onClick={() => onInsert?.(item)}
                title={item.label}
                className="flex w-full flex-col items-center gap-0.5 rounded-lg border p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-elevated)",
                }}
              >
                <div className="relative h-6 w-9">
                  <CanvasShapeSvg
                    shape={item.shape}
                    width={36}
                    height={24}
                    fill={item.style?.fill || "var(--bg-primary)"}
                    stroke={item.style?.stroke || "var(--text-secondary)"}
                    strokeWidth={1.4}
                  />
                </div>
                <span className="w-full truncate text-center text-[9px]">
                  {item.label}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full border group-hover:flex cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--danger)",
                }}
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ShapesCategorySection({
  cat,
  items,
  isOpen,
  limit,
  activeShape,
  locale,
  onToggle,
  onSelectShape,
  onInsertShape,
  onShowMore,
}: {
  cat: ShapeCategoryDescriptor;
  items: ShapeDefinition[];
  isOpen: boolean;
  limit: number;
  activeShape: CanvasShapeType;
  locale: string;
  onToggle: () => void;
  onSelectShape: (shape: CanvasShapeType) => void;
  onInsertShape: (shape: CanvasShapeType) => void;
  onShowMore: () => void;
}) {
  const visibleItems = items.slice(0, limit);
  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between rounded-md px-1 py-1 text-[10px] font-bold uppercase tracking-wide hover:bg-[var(--bg-hover)] cursor-pointer"
        style={{ color: "var(--text-muted)" }}
      >
        <span>
          {locale === "vi" ? cat.labelVi : cat.labelEn} ({items.length})
        </span>
        {isOpen ? (
          <ChevronDown className="h-3 w-3" />
        ) : (
          <ChevronRight className="h-3 w-3" />
        )}
      </button>

      {isOpen && (
        <div className="space-y-1">
          <div className="grid grid-cols-3 gap-1">
            {visibleItems.map((meta) => {
              const label = locale === "vi" ? meta.labelVi : meta.labelEn;
              const active = activeShape === meta.id;
              return (
                <button
                  key={meta.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-pw-shape", meta.id);
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => {
                    onSelectShape(meta.id);
                    onInsertShape(meta.id);
                  }}
                  title={label}
                  className="flex flex-col items-center gap-0.5 rounded-lg border p-1 transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{
                    borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                    backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                  }}
                >
                  <div className="relative h-7 w-10">
                    {meta.isPlainText ? (
                      <div className="flex h-full w-full items-center justify-center text-xs font-bold">
                        Aa
                      </div>
                    ) : (
                      <CanvasShapeSvg
                        shape={meta.id}
                        width={40}
                        height={28}
                        fill="var(--bg-elevated)"
                        stroke={active ? "var(--accent)" : "var(--text-secondary)"}
                        strokeWidth={1.4}
                      />
                    )}
                  </div>
                  <span
                    className="w-full truncate text-center text-[9px]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
          {items.length > visibleItems.length && (
            <button
              type="button"
              onClick={onShowMore}
              className="w-full rounded border py-0.5 text-[9.5px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
            >
              {locale === "vi"
                ? `Xem thêm (${items.length - visibleItems.length} khối)`
                : `Show more (${items.length - visibleItems.length} left)`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function ShapesTemplatesSection({
  title,
  templates,
  open,
  onToggle,
  onApplyTemplate,
}: {
  title: string;
  templates: Array<{ id: ExtendedCanvasTemplateId; label: string }>;
  open: boolean;
  onToggle: () => void;
  onApplyTemplate: (templateId: ExtendedCanvasTemplateId) => void;
}) {
  return (
    <div
      className="space-y-1 border-t pt-2"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between rounded-md px-1 py-1 text-[10px] font-bold uppercase tracking-wide hover:bg-[var(--bg-hover)] cursor-pointer"
        style={{ color: "var(--text-muted)" }}
      >
        <span className="inline-flex items-center gap-1">
          <LayoutTemplate className="h-3 w-3" />
          <span>{title}</span>
        </span>
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
      </button>
      {open && (
        <div className="space-y-1">
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onApplyTemplate(tpl.id)}
              className="flex w-full items-center rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-primary)",
              }}
            >
              <span className="truncate">{tpl.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
