"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Grid, LayoutPanelLeft, NotebookPen, Presentation } from "lucide-react";
import type { Layer } from "../scene";
import { translations } from "@/lib/i18n/translations";
import { Tool } from "./ArtifactControls";
import { ArtifactSlideRibbon, type SlideViewMode } from "./ArtifactSlideRibbon";
import { OfficeStatusBar } from "./office-ui/OfficeShell";
import { useOfficeHistory } from "./office-ui/useOfficeHistory";
import { applySlideTheme, relayoutSlide, sceneForSlide } from "../slide-scene";
import {
  parseSlideDeckFromCode,
  type SlideDeckData,
  type SlideItemData,
  type SlideLayoutId,
} from "../structured-types";
import {
  SlideNormalWorkspace,
  SlidePresenterDialog,
  SlideSorterGrid,
  createNewSlideItem,
  exportSlideDeckPptx,
  handleSlideEditorKeyDown,
} from "./ArtifactSlideEditorParts";

interface ArtifactSlideEditorProps {
  title: string;
  code: string;
  locale: "vi" | "en";
  onChangeCode: (nextCode: string) => void;
}

export const ArtifactSlideEditor = React.memo(function ArtifactSlideEditor({
  title,
  code,
  locale,
  onChangeCode,
}: ArtifactSlideEditorProps) {
  const isVi = locale === "vi";
  const t = translations[locale];
  const deck = useMemo(() => parseSlideDeckFromCode(code), [code]);
  const [idx, setIdx] = useState(0);
  const [clipboard, setClipboard] = useState<Layer[]>([]);
  const [presenting, setPresenting] = useState(false);
  const [presenterView, setPresenterView] = useState(false);
  const [animStep, setAnimStep] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [notes, setNotes] = useState(false);
  const [viewMode, setViewMode] = useState<SlideViewMode>("normal");
  const [exporting, setExporting] = useState(false);
  const [failed, setFailed] = useState(false);

  const history = useOfficeHistory<string>(code);
  history.sync(code);

  const safeIdx = Math.min(idx, Math.max(0, deck.slides.length - 1));
  const slide = deck.slides[safeIdx] ?? { title: "Slide 1", bullets: [] };
  const scene = sceneForSlide(slide, deck.theme);
  const strip = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const full = deck.slides.length >= 60;

  useEffect(() => {
    strip.current?.children[safeIdx]?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [safeIdx]);

  useEffect(() => {
    if (presenting) screen.current?.focus();
  }, [presenting, safeIdx]);

  useEffect(() => {
    if (!presenting) return;
    const timer = setInterval(() => setElapsedSec(s => s + 1), 1000);
    return () => clearInterval(timer);
  }, [presenting]);

  useEffect(() => {
    if (!presenting || !slide.transition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const effects = {
      fade: [{ opacity: 0 }, { opacity: 1 }],
      push: [{ transform: "translateX(100%)" }, { transform: "translateX(0)" }],
      wipe: [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0)" }],
      zoom: [{ transform: "scale(0.85)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }],
    };
    const animation = frame.current?.animate(effects[slide.transition], { duration: 420, easing: "ease-out" });
    return () => animation?.cancel();
  }, [safeIdx, presenting, slide.transition]);

  const commitDeck = (next: SlideDeckData) => {
    const serialized = JSON.stringify(next, null, 2);
    if (serialized !== code) history.push(code, serialized);
    onChangeCode(serialized);
  };

  const updateSlide = (patch: Partial<SlideItemData>) => {
    commitDeck({ ...deck, slides: deck.slides.map((s, i) => (i === safeIdx ? { ...s, ...patch } : s)) });
  };

  const rearrange = (delta: number) => {
    const slides = deck.slides.slice();
    if (delta !== 0) slides.splice(safeIdx, 1);
    const at = safeIdx + (delta || 1);
    slides.splice(at, 0, slide);
    commitDeck({ ...deck, slides });
    setIdx(at);
  };

  const addSlide = (layout: SlideLayoutId = "content") => {
    const nextSlides = [...deck.slides, createNewSlideItem(deck.slides.length, layout, scene, isVi)];
    commitDeck({ ...deck, slides: nextSlides });
    setIdx(nextSlides.length - 1);
  };

  const deleteSlide = (targetIdx = safeIdx) => {
    if (deck.slides.length <= 1) return;
    commitDeck({ ...deck, slides: deck.slides.filter((_, i) => i !== targetIdx) });
    setIdx(Math.max(0, Math.min(targetIdx, deck.slides.length - 2)));
  };

  const moveSlide = (from: number, to: number) => {
    if (from === to || from < 0 || from >= deck.slides.length) return;
    const slides = deck.slides.slice();
    slides.splice(to, 0, ...slides.splice(from, 1));
    commitDeck({ ...deck, slides });
    setIdx(to);
  };

  const handleExportPptx = async () => {
    setFailed(false);
    setExporting(true);
    try { await exportSlideDeckPptx(title, deck); }
    catch { setFailed(true); }
    finally { setExporting(false); }
  };

  const shown = deck.slides.flatMap((s, i) => (s.hidden ? [] : [i]));
  const order = presenting ? shown : deck.slides.map((_, i) => i);
  const at = order.indexOf(safeIdx);
  const totalAnimSteps = slide.animations?.length ?? 0;

  function present(start: boolean, usePresenter: boolean) {
    const target = start ? shown[0] : shown.find(i => i >= safeIdx) ?? shown[0];
    if (target === undefined) return;
    setIdx(target);
    setAnimStep(0);
    setElapsedSec(0);
    setPresenterView(usePresenter);
    setPresenting(true);
    screen.current?.showModal();
  }

  function advancePresent() {
    if (animStep < totalAnimSteps) { setAnimStep(s => s + 1); return; }
    if (at < order.length - 1) { setIdx(order[at + 1]); setAnimStep(0); }
  }

  function retreatPresent() {
    if (animStep > 0) { setAnimStep(s => s - 1); return; }
    if (at > 0) { setIdx(order[at - 1]); setAnimStep(0); }
  }

  const presentedScene = useMemo(() => {
    if (!presenting || !slide.animations?.length) return scene;
    const hiddenSet = new Set(slide.animations.slice(animStep).map(a => a.layerIndex));
    return { ...scene, layers: scene.layers.filter((_, i) => !hiddenSet.has(i)) };
  }, [presenting, scene, slide.animations, animStep]);

  const nextSlideIdx = order[at + 1];
  const nextSlideScene = nextSlideIdx !== undefined ? sceneForSlide(deck.slides[nextSlideIdx], deck.theme) : null;

  return (
    <div
      tabIndex={0}
      className="flex h-full flex-col overflow-hidden"
      onKeyDown={e =>
        handleSlideEditorKeyDown(e, {
          presenting,
          screenEl: screen.current,
          canGoNext: order[at + 1] !== undefined,
          nextIdx: order[at + 1] ?? safeIdx,
          prevIdx: order[at - 1] ?? safeIdx,
          undo: history.undo,
          redo: history.redo,
          onChangeCode,
          onAdvancePresent: advancePresent,
          onRetreatPresent: retreatPresent,
          onSelectSlide: setIdx,
        })
      }
    >
      <ArtifactSlideRibbon
        locale={locale}
        theme={deck.theme}
        slide={slide}
        slideIndex={safeIdx}
        slideCount={deck.slides.length}
        layerCount={scene.layers.length}
        full={full}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        hasVisibleSlides={shown.length > 0}
        canHide={shown.length > 1}
        notesOpen={notes}
        viewMode={viewMode}
        exporting={exporting}
        onUndo={() => { const v = history.undo(); if (v !== null) onChangeCode(v); }}
        onRedo={() => { const v = history.redo(); if (v !== null) onChangeCode(v); }}
        onAddSlide={addSlide}
        onDuplicate={() => rearrange(0)}
        onDelete={() => deleteSlide()}
        onMove={rearrange}
        onToggleHidden={() => updateSlide({ hidden: !slide.hidden })}
        onThemeChange={theme => commitDeck({ theme, slides: deck.slides.map(s => applySlideTheme(s, theme)) })}
        onLayoutChange={layout => updateSlide(relayoutSlide(slide, layout, deck.theme))}
        onTransitionChange={transition => updateSlide({ transition })}
        onApplyTransitionAll={() => commitDeck({ ...deck, slides: deck.slides.map(s => ({ ...s, transition: slide.transition })) })}
        onSetAllAnimations={eff =>
          updateSlide({
            animations: eff ? scene.layers.map((_, li) => ({ layerIndex: li, effect: eff })) : undefined,
          })
        }
        onPresent={present}
        onToggleNotes={() => setNotes(n => !n)}
        onViewModeChange={setViewMode}
        onExport={handleExportPptx}
      />

      {failed && <p className="bg-red-500/10 px-3 py-1 text-xs text-red-500" role="alert">{t.studioDownloadError}</p>}

      <SlidePresenterDialog
        screenRef={screen}
        frameRef={frame}
        presenterView={presenterView}
        presentedScene={presentedScene}
        nextSlideScene={nextSlideScene}
        slideNotes={slide.notes}
        elapsedSec={elapsedSec}
        safeIdx={safeIdx}
        slideCount={deck.slides.length}
        at={at}
        orderLength={order.length}
        animStep={animStep}
        totalAnimSteps={totalAnimSteps}
        isVi={isVi}
        t={t}
        onClose={() => setPresenting(false)}
        onResetTimer={() => setElapsedSec(0)}
        onAdvance={advancePresent}
        onRetreat={retreatPresent}
        onTogglePresenterView={() => setPresenterView(v => !v)}
      />

      {viewMode === "sorter" ? (
        <SlideSorterGrid
          slides={deck.slides}
          theme={deck.theme}
          safeIdx={safeIdx}
          onSelect={setIdx}
          onOpenNormal={i => { setIdx(i); setViewMode("normal"); }}
          onMoveSlide={moveSlide}
          onDuplicate={i => { setIdx(i); rearrange(0); }}
          onDelete={deleteSlide}
        />
      ) : (
        <SlideNormalWorkspace
          stripRef={strip}
          slides={deck.slides}
          theme={deck.theme}
          slide={slide}
          scene={scene}
          safeIdx={safeIdx}
          budget={6_000_000 - code.length}
          clipboard={clipboard}
          locale={locale}
          title={title}
          notes={notes}
          isVi={isVi}
          t={t}
          onCopyLayers={setClipboard}
          onUpdateSlide={updateSlide}
          onMoveSlide={moveSlide}
          onSelectSlide={setIdx}
        />
      )}

      <OfficeStatusBar
        brand="powerpoint"
        left={
          <span>
            {isVi ? `Slide ${safeIdx + 1} / ${deck.slides.length}` : `Slide ${safeIdx + 1} of ${deck.slides.length}`}
            {slide.transition ? ` · ${slide.transition}` : ""}
          </span>
        }
        right={
          <div className="flex items-center gap-1">
            <Tool title={t.studioNotes} aria-pressed={notes} onClick={() => setNotes(n => !n)}><NotebookPen /></Tool>
            <Tool title={isVi ? "Chế độ Thường" : "Normal"} aria-pressed={viewMode === "normal"} onClick={() => setViewMode("normal")}><LayoutPanelLeft /></Tool>
            <Tool title="Slide Sorter" aria-pressed={viewMode === "sorter"} onClick={() => setViewMode("sorter")}><Grid /></Tool>
            <Tool title={isVi ? "Trình chiếu" : "Slide Show"} disabled={!shown.length} onClick={() => present(false, false)}><Presentation /></Tool>
          </div>
        }
      />
    </div>
  );
});
