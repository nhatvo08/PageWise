"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  LayoutTemplate,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasShapeType, JsonCanvasNode } from "@/contracts";
import {
  listShapeCategoriesSorted,
  searchRegisteredShapes,
  type ShapeCategoryDescriptor,
  type ShapeDefinition,
} from "@/core/shapes";
import {
  CanvasShapeSvg,
} from "./canvas-shapes";
import {
  ensureCustomPacksHydrated,
  subscribeShapeLibraryChanges,
} from "./shapes";
import {
  createScratchpadFromSelection,
  loadScratchpadItems,
  saveScratchpadItems,
  type ScratchpadItem,
} from "./canvas-scratchpad";
import type { CustomLibraryStencil } from "./engine/custom-stencils";
import { makeCanvasId } from "./canvas-prefs";
import type { ExtendedCanvasTemplateId } from "./canvas-templates";
import { CanvasCustomLibrarySection } from "./CanvasCustomLibrarySection";

export type { ExtendedCanvasTemplateId } from "./canvas-templates";

interface CanvasShapesPanelProps {
  activeShape: CanvasShapeType;
  selectedNodes?: JsonCanvasNode[];
  onSelectShape: (shape: CanvasShapeType) => void;
  onInsertShape: (shape: CanvasShapeType) => void;
  onInsertScratchpad?: (item: ScratchpadItem) => void;
  onInsertCustomStencil?: (stencil: CustomLibraryStencil) => void;
  onApplyTemplate: (templateId: ExtendedCanvasTemplateId) => void;
  onClose: () => void;
}

export function CanvasShapesPanel({
  activeShape,
  selectedNodes = [],
  onSelectShape,
  onInsertShape,
  onInsertScratchpad,
  onInsertCustomStencil,
  onApplyTemplate,
  onClose,
}: CanvasShapesPanelProps) {
  const { t, locale } = useApp();
  const [query, setQuery] = useState("");
  const [openCats, setOpenCats] = useState<Set<string>>(
    () => new Set<string>(["basic", "flowchart", "architecture"])
  );
  const [catLimits, setCatLimits] = useState<Record<string, number>>({});
  const [templatesOpen, setTemplatesOpen] = useState(true);
  const [scratchpad, setScratchpad] = useState<ScratchpadItem[]>([]);
  const [registryVersion, setRegistryVersion] = useState(0);

  useEffect(() => {
    setScratchpad(loadScratchpadItems());
    ensureCustomPacksHydrated();
    setRegistryVersion((v) => v + 1);
    return subscribeShapeLibraryChanges(() => setRegistryVersion((v) => v + 1));
  }, []);

  const toggleCat = (cat: string) => {
    setOpenCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const handleSaveToScratchpad = () => {
    const item = createScratchpadFromSelection(selectedNodes, makeCanvasId("sp"));
    if (!item) return;
    const next = [item, ...scratchpad];
    setScratchpad(next);
    saveScratchpadItems(next);
  };

  const handleDeleteScratchpad = (id: string) => {
    const next = scratchpad.filter((s) => s.id !== id);
    setScratchpad(next);
    saveScratchpadItems(next);
  };

  const q = query.trim().toLowerCase();
  const categories = useMemo<ShapeCategoryDescriptor[]>(() => {
    void registryVersion;
    ensureCustomPacksHydrated();
    return listShapeCategoriesSorted();
  }, [registryVersion]);

  const filtered = useMemo<ShapeDefinition[]>(() => {
    void registryVersion;
    ensureCustomPacksHydrated();
    return searchRegisteredShapes(q);
  }, [q, registryVersion]);

  const templates: Array<{ id: ExtendedCanvasTemplateId; label: string }> = [
    { id: "flowchart", label: t("canvasTplFlowchart") },
    { id: "architecture", label: t("canvasTplArchitecture") },
    { id: "uml_class_diagram", label: t("canvasTplUmlClass") },
    { id: "erd_schema", label: t("canvasTplErdSchema") },
    { id: "mindmap", label: t("canvasTplMindmap") },
    { id: "swimlane", label: t("canvasTplSwimlane") },
    { id: "concept_map", label: t("canvasTplConceptMap") },
    { id: "comparison", label: t("canvasTplComparison") },
    { id: "cornell", label: t("canvasTplCornell") },
  ];

  return (
    <aside
      className="flex h-full w-60 shrink-0 flex-col overflow-hidden border-r select-none"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        className="flex items-center justify-between border-b px-3 py-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <span className="text-[11px] font-bold uppercase tracking-wider">
          {t("canvasShapesPanel")}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          aria-label="Close"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="p-2 border-b" style={{ borderColor: "var(--border-subtle)" }}>
        <div
          className="flex items-center gap-1.5 rounded-lg border px-2 py-1"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-primary)",
          }}
        >
          <Search
            className="h-3 w-3 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("canvasSearchShapes")}
            className="w-full bg-transparent text-[11px] outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="text-[10px] opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-2.5">
        {/* Scratchpad Section */}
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
              disabled={selectedNodes.length === 0}
              onClick={handleSaveToScratchpad}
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
                    onClick={() => onInsertScratchpad?.(item)}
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
                    onClick={() => handleDeleteScratchpad(item.id)}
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

        {/* Collapsible Shape Categories (powered by core shapeRegistry) */}
        {categories.map((cat) => {
          const items = filtered.filter((s) => s.category === cat.id);
          if (items.length === 0) return null;
          const isOpen = q.length > 0 || openCats.has(cat.id);
          return (
            <div key={cat.id} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleCat(cat.id)}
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

              {isOpen && (() => {
                const limit = catLimits[cat.id] ?? 60;
                const visibleItems = items.slice(0, limit);
                return (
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
                              e.dataTransfer.setData(
                                "application/x-pw-shape",
                                meta.id
                              );
                              e.dataTransfer.effectAllowed = "copy";
                            }}
                            onClick={() => {
                              onSelectShape(meta.id);
                              onInsertShape(meta.id);
                            }}
                            title={label}
                            className="flex flex-col items-center gap-0.5 rounded-lg border p-1 transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
                            style={{
                              borderColor: active
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "var(--bg-primary)",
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
                                  stroke={
                                    active ? "var(--accent)" : "var(--text-secondary)"
                                  }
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
                        onClick={() =>
                          setCatLimits((prev) => ({
                            ...prev,
                            [cat.id]: limit + 60,
                          }))
                        }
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
                );
              })()}
            </div>
          );
        })}

        <CanvasCustomLibrarySection
          selectedNodes={selectedNodes}
          onInsertCustomStencil={onInsertCustomStencil}
        />

        {/* Diagram Templates */}
        <div
          className="space-y-1 border-t pt-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={() => setTemplatesOpen((v) => !v)}
            className="flex w-full items-center justify-between rounded-md px-1 py-1 text-[10px] font-bold uppercase tracking-wide hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <span className="inline-flex items-center gap-1">
              <LayoutTemplate className="h-3 w-3" />
              <span>{t("canvasTemplatesTitle")}</span>
            </span>
            {templatesOpen ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
          </button>
          {templatesOpen && (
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
      </div>
    </aside>
  );
}
