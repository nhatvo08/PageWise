"use client";

import { useState } from "react";
import {
  ArrowLeft, ArrowRight, Copy, Download, EyeOff, FilePlus2, Grid, LayoutPanelLeft,
  MonitorPlay, NotebookPen, Play, Plus, Redo2, Sparkles, Trash2, Undo2,
} from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { SLIDE_THEMES } from "../slide-scene";
import type {
  SlideAnimationEffect,
  SlideItemData,
  SlideLayoutId,
  SlideThemeId,
  Transition,
} from "../structured-types";
import { Tool, fieldStyle } from "./ArtifactControls";
import { OfficeRibbon, OfficeRibbonGroup } from "./office-ui/OfficeShell";

export type SlideViewMode = "normal" | "sorter";

const LAYOUT_LABELS: Record<SlideLayoutId, [string, string]> = {
  title: ["Bìa (Title)", "Title Slide"],
  section_header: ["Tiêu đề phần", "Section Header"],
  content: ["Nội dung", "Title & Content"],
  two_column: ["Hai cột", "Two Columns"],
  comparison: ["So sánh", "Comparison"],
  big_stat: ["Số liệu lớn", "Big KPI / Stat"],
  picture_caption: ["Ảnh & Chú thích", "Picture & Caption"],
  blank: ["Trống", "Blank"],
};

const THEME_LABELS: Record<SlideThemeId, string> = {
  corporate: "Corporate",
  academic: "Academic",
  light: "Light",
  dark: "Dark",
  modern_teal: "Teal",
  executive_gold: "Gold",
};

interface ArtifactSlideRibbonProps {
  locale: Locale;
  theme: SlideThemeId;
  slide: SlideItemData;
  slideIndex: number;
  slideCount: number;
  layerCount: number;
  full: boolean;
  canUndo: boolean;
  canRedo: boolean;
  hasVisibleSlides: boolean;
  canHide: boolean;
  notesOpen: boolean;
  viewMode: SlideViewMode;
  exporting: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onAddSlide: (layout?: SlideLayoutId) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (delta: -1 | 1) => void;
  onToggleHidden: () => void;
  onThemeChange: (theme: SlideThemeId) => void;
  onLayoutChange: (layout: SlideLayoutId) => void;
  onTransitionChange: (transition?: Transition) => void;
  onApplyTransitionAll: () => void;
  onSetAllAnimations: (effect: SlideAnimationEffect | null) => void;
  onPresent: (fromStart: boolean, presenterMode: boolean) => void;
  onToggleNotes: () => void;
  onViewModeChange: (mode: SlideViewMode) => void;
  onExport: () => void;
}

export function ArtifactSlideRibbon({
  locale, theme, slide, slideIndex, slideCount, layerCount, full, canUndo, canRedo,
  hasVisibleSlides, canHide, notesOpen, viewMode, exporting,
  onUndo, onRedo, onAddSlide, onDuplicate, onDelete, onMove, onToggleHidden,
  onThemeChange, onLayoutChange, onTransitionChange, onApplyTransitionAll,
  onSetAllAnimations, onPresent, onToggleNotes, onViewModeChange, onExport,
}: ArtifactSlideRibbonProps) {
  const t = translations[locale];
  const vi = locale === "vi";
  const [tab, setTab] = useState("home");
  const [collapsed, setCollapsed] = useState(false);

  const tabs = [
    { id: "home", label: vi ? "Trang chủ" : "Home" },
    { id: "design", label: vi ? "Thiết kế" : "Design" },
    { id: "transitions", label: vi ? "Chuyển cảnh" : "Transitions" },
    { id: "animations", label: vi ? "Hoạt ảnh" : "Animations", badge: slide.animations?.length ? String(slide.animations.length) : undefined },
    { id: "slideshow", label: vi ? "Trình chiếu" : "Slide Show" },
    { id: "view", label: vi ? "Xem" : "View" },
  ];

  return (
    <OfficeRibbon
      brand="powerpoint"
      tabs={tabs}
      activeTab={tab}
      onTabChange={setTab}
      collapsed={collapsed}
      onToggleCollapse={() => setCollapsed(c => !c)}
      quickAccess={
        <>
          <Tool title={vi ? "Hoàn tác (Ctrl+Z)" : "Undo (Ctrl+Z)"} disabled={!canUndo} onClick={onUndo}><Undo2 /></Tool>
          <Tool title={vi ? "Làm lại (Ctrl+Y)" : "Redo (Ctrl+Y)"} disabled={!canRedo} onClick={onRedo}><Redo2 /></Tool>
          <Tool title={t.officeFromStart} disabled={!hasVisibleSlides} onClick={() => onPresent(true, false)}><Play /></Tool>
        </>
      }
      rightSlot={
        <Tool title="Export .pptx" disabled={exporting} onClick={onExport}>
          <Download />.pptx
        </Tool>
      }
    >
      {tab === "home" && (
        <>
          <OfficeRibbonGroup label={vi ? "Trang chiếu" : "Slides"}>
            <Tool title={t.studioAddSlide} disabled={full} onClick={() => onAddSlide("content")}><Plus />{t.studioAddSlide}</Tool>
            <Tool title={t.officeBlank} disabled={full} onClick={() => onAddSlide("blank")}><FilePlus2 /></Tool>
            <Tool title={t.studioDuplicate} disabled={full} onClick={onDuplicate}><Copy /></Tool>
            <Tool title={t.studioRemoveSlide} disabled={slideCount <= 1} onClick={onDelete}><Trash2 /></Tool>
          </OfficeRibbonGroup>
          <OfficeRibbonGroup label={vi ? "Bố cục" : "Layout"}>
            <select
              aria-label={t.officeLayout}
              className={fieldStyle}
              value={slide.layout ?? "content"}
              onChange={e => onLayoutChange(e.target.value as SlideLayoutId)}
            >
              {(Object.keys(LAYOUT_LABELS) as SlideLayoutId[]).map(l => (
                <option key={l} value={l}>{vi ? LAYOUT_LABELS[l][0] : LAYOUT_LABELS[l][1]}</option>
              ))}
            </select>
          </OfficeRibbonGroup>
          <OfficeRibbonGroup label={vi ? "Sắp xếp" : "Organize"}>
            <Tool title={t.studioMoveLeft} disabled={slideIndex === 0} onClick={() => onMove(-1)}><ArrowLeft /></Tool>
            <Tool title={t.studioMoveRight} disabled={slideIndex >= slideCount - 1} onClick={() => onMove(1)}><ArrowRight /></Tool>
            <Tool title={t.officeHideSlide} aria-pressed={!!slide.hidden} disabled={!slide.hidden && !canHide} onClick={onToggleHidden}><EyeOff /></Tool>
          </OfficeRibbonGroup>
        </>
      )}

      {tab === "design" && (
        <>
          <OfficeRibbonGroup label={vi ? "Chủ đề (Themes)" : "Themes"}>
            <div className="flex items-center gap-1">
              {(Object.keys(SLIDE_THEMES) as SlideThemeId[]).map(id => {
                const [bg, fg, acc] = SLIDE_THEMES[id];
                const active = theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onThemeChange(id)}
                    className={`flex cursor-pointer items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-medium transition-all ${
                      active ? "border-[#D24726] ring-1 ring-[#D24726]" : "border-[var(--border-subtle)] hover:border-[#D24726]/60"
                    }`}
                    style={{ backgroundColor: bg, color: fg }}
                  >
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: acc }} />
                    {THEME_LABELS[id]}
                  </button>
                );
              })}
            </div>
          </OfficeRibbonGroup>
          <OfficeRibbonGroup label={vi ? "Bố cục nhanh" : "Quick Layouts"}>
            {(["title", "section_header", "content", "two_column", "comparison", "big_stat", "picture_caption", "blank"] as SlideLayoutId[]).map(l => (
              <Tool key={l} title={vi ? LAYOUT_LABELS[l][0] : LAYOUT_LABELS[l][1]} aria-pressed={(slide.layout ?? "content") === l} onClick={() => onLayoutChange(l)}>
                {vi ? LAYOUT_LABELS[l][0] : LAYOUT_LABELS[l][1]}
              </Tool>
            ))}
          </OfficeRibbonGroup>
        </>
      )}

      {tab === "transitions" && (
        <OfficeRibbonGroup label={vi ? "Hiệu ứng chuyển trang" : "Transition to This Slide"}>
          {([undefined, "fade", "push", "wipe", "zoom"] as (Transition | undefined)[]).map(tr => (
            <Tool key={tr ?? "none"} title={tr ?? t.officeNone} aria-pressed={slide.transition === tr} onClick={() => onTransitionChange(tr)}>
              {tr ? tr.charAt(0).toUpperCase() + tr.slice(1) : t.officeNone}
            </Tool>
          ))}
          <Tool title={t.officeAllSlides} onClick={onApplyTransitionAll}>{t.officeAllSlides}</Tool>
        </OfficeRibbonGroup>
      )}

      {tab === "animations" && (
        <OfficeRibbonGroup label={vi ? "Hoạt ảnh xuất hiện theo lượt click" : "Click-Order Entrance Animations"}>
          {(["appear", "fade", "fly_in", "zoom"] as SlideAnimationEffect[]).map(eff => (
            <Tool key={eff} title={eff} disabled={layerCount === 0} onClick={() => onSetAllAnimations(eff)}>
              <Sparkles />{eff.replace("_", " ")}
            </Tool>
          ))}
          <Tool title={vi ? "Xóa hoạt ảnh" : "Clear Animations"} disabled={!slide.animations?.length} onClick={() => onSetAllAnimations(null)}>
            {vi ? "Xóa" : "Clear"}
          </Tool>
        </OfficeRibbonGroup>
      )}

      {tab === "slideshow" && (
        <OfficeRibbonGroup label={vi ? "Bắt đầu trình chiếu" : "Start Slide Show"}>
          <Tool title={t.officeFromStart} disabled={!hasVisibleSlides} onClick={() => onPresent(true, false)}>
            <Play />{vi ? "Từ đầu" : "From Beginning"}
          </Tool>
          <Tool title={t.studioPresent} disabled={!hasVisibleSlides} onClick={() => onPresent(false, false)}>
            <Play />{vi ? "Từ trang này" : "From Current"}
          </Tool>
          <Tool title={vi ? "Chế độ Diễn giả (Ghi chú + Đồng hồ)" : "Presenter View (Notes + Timer)"} disabled={!hasVisibleSlides} onClick={() => onPresent(false, true)}>
            <MonitorPlay />{vi ? "Chế độ Diễn giả" : "Presenter View"}
          </Tool>
        </OfficeRibbonGroup>
      )}

      {tab === "view" && (
        <OfficeRibbonGroup label={vi ? "Chế độ xem" : "Presentation Views"}>
          <Tool title={vi ? "Chế độ Thường" : "Normal View"} aria-pressed={viewMode === "normal"} onClick={() => onViewModeChange("normal")}>
            <LayoutPanelLeft />{vi ? "Thường" : "Normal"}
          </Tool>
          <Tool title={vi ? "Sắp xếp Slide (Slide Sorter)" : "Slide Sorter"} aria-pressed={viewMode === "sorter"} onClick={() => onViewModeChange("sorter")}>
            <Grid />{vi ? "Slide Sorter" : "Slide Sorter"}
          </Tool>
          <Tool title={t.studioNotes} aria-pressed={notesOpen} onClick={onToggleNotes}>
            <NotebookPen />{t.studioNotes}
          </Tool>
        </OfficeRibbonGroup>
      )}
    </OfficeRibbon>
  );
}
