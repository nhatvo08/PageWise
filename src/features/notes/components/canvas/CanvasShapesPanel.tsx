"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasShapeType, JsonCanvasNode } from "@/contracts";
import {
  listShapeCategoriesSorted,
  searchRegisteredShapes,
  type ShapeCategoryDescriptor,
  type ShapeDefinition,
} from "@/core/shapes";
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
import {
  ShapesCategorySection,
  ShapesScratchpadSection,
  ShapesTemplatesSection,
} from "./CanvasShapesPanelParts";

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
        <ShapesScratchpadSection
          scratchpad={scratchpad}
          hasSelection={selectedNodes.length > 0}
          locale={locale}
          onSave={handleSaveToScratchpad}
          onInsert={onInsertScratchpad}
          onDelete={handleDeleteScratchpad}
        />

        {categories.map((cat) => {
          const items = filtered.filter((s) => s.category === cat.id);
          if (items.length === 0) return null;
          const limit = catLimits[cat.id] ?? 60;
          return (
            <ShapesCategorySection
              key={cat.id}
              cat={cat}
              items={items}
              isOpen={q.length > 0 || openCats.has(cat.id)}
              limit={limit}
              activeShape={activeShape}
              locale={locale}
              onToggle={() => toggleCat(cat.id)}
              onSelectShape={onSelectShape}
              onInsertShape={onInsertShape}
              onShowMore={() =>
                setCatLimits((prev) => ({ ...prev, [cat.id]: limit + 60 }))
              }
            />
          );
        })}

        <CanvasCustomLibrarySection
          selectedNodes={selectedNodes}
          onInsertCustomStencil={onInsertCustomStencil}
        />

        <ShapesTemplatesSection
          title={t("canvasTemplatesTitle")}
          templates={templates}
          open={templatesOpen}
          onToggle={() => setTemplatesOpen((v) => !v)}
          onApplyTemplate={onApplyTemplate}
        />
      </div>
    </aside>
  );
}
