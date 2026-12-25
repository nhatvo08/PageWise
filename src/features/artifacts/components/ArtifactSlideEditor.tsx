"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft, ChevronRight, Clock, Copy, EyeOff, Grid, LayoutPanelLeft,
  MonitorPlay, NotebookPen, Presentation, RotateCcw, Trash2, X,
} from "lucide-react";
import type { Layer } from "../scene";
import { translations } from "@/lib/i18n/translations";
import { Tool, fieldStyle } from "./ArtifactControls";
import { ArtifactSceneEditor } from "./ArtifactSceneEditor";
import { SceneThumbnail } from "./ArtifactSceneStage";
import { ArtifactSlideRibbon, type SlideViewMode } from "./ArtifactSlideRibbon";
import { OfficeStatusBar } from "./office-ui/OfficeShell";
import { useOfficeHistory } from "./office-ui/useOfficeHistory";
import { applySlideTheme, relayoutSlide, sceneForSlide, slideFromScene } from "../slide-scene";
import { exportArtifactBinaryApi } from "../api";
import {
  parseSlideDeckFromCode,
  type SlideDeckData,
  type SlideItemData,
  type SlideLayoutId,
} from "../structured-types";

interface ArtifactSlideEditorProps {
  title: string;
  code: string;
  locale: "vi" | "en";
  onChangeCode: (nextCode: string) => void;
}

function formatTimer(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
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
    const blank = layout === "blank";
    const nextSlides = [
      ...deck.slides,
      {
        title: blank ? "" : `Slide ${deck.slides.length + 1}`,
        ...(blank && { scene: { ...scene, layers: [] } }),
        bullets: blank ? [] : [isVi ? "Ý chính 1" : "Key point 1"],
        layout,
      },
    ];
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
    try {
      const blob = await exportArtifactBinaryApi({
        format: "pptx",
        title,
        fileName: title,
        content: JSON.stringify(deck),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${title.replace(/\.[^.]+$/, "") || "presentation"}.pptx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setFailed(true);
    } finally {
      setExporting(false);
    }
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
    if (animStep < totalAnimSteps) {
      setAnimStep(s => s + 1);
      return;
    }
    if (at < order.length - 1) {
      setIdx(order[at + 1]);
      setAnimStep(0);
    }
  }

  function retreatPresent() {
    if (animStep > 0) {
      setAnimStep(s => s - 1);
      return;
    }
    if (at > 0) {
      setIdx(order[at - 1]);
      setAnimStep(0);
    }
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
      onKeyDown={e => {
        if ((e.target as HTMLElement).matches("input,textarea,select")) return;
        const mod = e.ctrlKey || e.metaKey;
        if (mod && e.key.toLowerCase() === "z") {
          e.preventDefault();
          const val = e.shiftKey ? history.redo() : history.undo();
          if (val !== null) onChangeCode(val);
          return;
        }
        if (mod && e.key.toLowerCase() === "y") {
          e.preventDefault();
          const val = history.redo();
          if (val !== null) onChangeCode(val);
          return;
        }
        if (e.key === "Escape" && screen.current?.open) {
          e.preventDefault();
          e.stopPropagation();
          screen.current.close();
        }
        if (e.key === "ArrowRight" || e.key === "PageDown" || (presenting && e.key === " ")) {
          e.preventDefault();
          if (presenting) advancePresent();
          else setIdx(order[at + 1] ?? safeIdx);
        }
        if (e.key === "ArrowLeft" || e.key === "PageUp") {
          e.preventDefault();
          if (presenting) retreatPresent();
          else setIdx(order[at - 1] ?? safeIdx);
        }
      }}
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

      {/* Fullscreen Slide Show + Presenter View Dialog */}
      <dialog
        tabIndex={-1}
        ref={screen}
        onClose={() => setPresenting(false)}
        className="m-auto h-dvh max-h-none w-screen max-w-none bg-zinc-950 text-white backdrop:bg-black"
      >
        <div className="flex h-full flex-col">
          {presenterView ? (
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 md:grid-cols-3">
              <div className="flex flex-col items-center justify-center md:col-span-2">
                <div ref={frame} className="w-full max-w-4xl cursor-pointer overflow-hidden rounded-lg shadow-2xl" onClick={advancePresent}>
                  <SceneThumbnail scene={presentedScene} />
                </div>
              </div>
              <div className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2 text-xs">
                  <span className="flex items-center gap-1.5 font-mono text-sm font-semibold text-[#f97316]">
                    <Clock className="size-4" />{formatTimer(elapsedSec)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setElapsedSec(0)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  >
                    <RotateCcw className="size-3" />Reset
                  </button>
                </div>
                <div>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                    {isVi ? "Slide kế tiếp" : "Next Slide"}
                  </div>
                  <div className="overflow-hidden rounded border border-zinc-800 bg-black">
                    {nextSlideScene ? (
                      <SceneThumbnail scene={nextSlideScene} />
                    ) : (
                      <div className="grid aspect-video place-items-center text-xs text-zinc-500">
                        {isVi ? "Hết bài trình chiếu" : "End of presentation"}
                      </div>
                    )}
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto">
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                    {t.studioNotes}
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
                    {slide.notes || (isVi ? "(Không có ghi chú diễn giả cho slide này)" : "(No speaker notes for this slide)")}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 items-center justify-center p-4">
              <div ref={frame} className="w-[min(100vw,calc(177.78dvh-96px))] cursor-pointer" onClick={advancePresent}>
                <SceneThumbnail scene={presentedScene} />
              </div>
            </div>
          )}

          <div className="flex items-center justify-center gap-3 border-t border-zinc-800 bg-zinc-900 px-4 py-2 text-xs">
            <Tool title={t.studioPrevious} disabled={at <= 0 && animStep === 0} onClick={retreatPresent}><ChevronLeft /></Tool>
            <span className="font-mono">{safeIdx + 1} / {deck.slides.length}{totalAnimSteps > 0 ? ` · Step ${animStep}/${totalAnimSteps}` : ""}</span>
            <Tool title={t.studioNextItem} disabled={at >= order.length - 1 && animStep >= totalAnimSteps} onClick={advancePresent}><ChevronRight /></Tool>
            <Tool title={isVi ? "Bật/tắt chế độ Diễn giả" : "Toggle Presenter View"} aria-pressed={presenterView} onClick={() => setPresenterView(v => !v)}>
              <MonitorPlay />{isVi ? "Diễn giả" : "Presenter"}
            </Tool>
            <Tool title={t.studioClose} onClick={() => screen.current?.close()}><X /></Tool>
          </div>
        </div>
      </dialog>

      {/* Main Workspace: Slide Sorter Grid OR Normal Scene Editor */}
      {viewMode === "sorter" ? (
        <div className="min-h-0 flex-1 overflow-auto bg-[var(--bg-secondary)] p-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {deck.slides.map((s, i) => (
              <div
                key={i}
                draggable
                onDragStart={e => e.dataTransfer.setData("application/x-pagewise-slide", String(i))}
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  const from = e.dataTransfer.getData("application/x-pagewise-slide");
                  if (/^\d+$/.test(from)) moveSlide(Number(from), i);
                }}
                onClick={() => setIdx(i)}
                onDoubleClick={() => { setIdx(i); setViewMode("normal"); }}
                className={`group relative cursor-pointer overflow-hidden rounded-lg border bg-[var(--bg-primary)] shadow-xs transition-all ${
                  i === safeIdx ? "border-[#D24726] ring-2 ring-[#D24726]/40" : "border-[var(--border-subtle)] hover:border-[#D24726]/60"
                }`}
              >
                <SceneThumbnail scene={sceneForSlide(s, deck.theme)} />
                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-2 py-1 text-[11px]">
                  <span className="truncate font-medium">{i + 1}. {s.title || "Untitled"}</span>
                  <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                    <button type="button" onClick={e => { e.stopPropagation(); setIdx(i); rearrange(0); }} className="rounded p-0.5 hover:bg-[var(--bg-elevated)]"><Copy className="size-3" /></button>
                    <button type="button" disabled={deck.slides.length <= 1} onClick={e => { e.stopPropagation(); deleteSlide(i); }} className="rounded p-0.5 text-red-500 hover:bg-[var(--bg-elevated)] disabled:opacity-30"><Trash2 className="size-3" /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1">
            <ArtifactSceneEditor
              key={safeIdx}
              variant="slides"
              scene={scene}
              budget={6_000_000 - code.length}
              clipboard={clipboard}
              copyLayers={setClipboard}
              locale={locale}
              title={title + "-" + (safeIdx + 1)}
              onChange={value => updateSlide(slideFromScene(slide, value))}
            />
          </div>

          {notes && (
            <textarea
              aria-label={t.studioNotes}
              placeholder={isVi ? "Nhập ghi chú diễn giả cho slide này..." : "Add speaker notes for this slide..."}
              className={fieldStyle + " mx-2 mb-1 min-h-14 shrink-0 resize-y"}
              rows={2}
              value={slide.notes ?? ""}
              onChange={e => updateSlide({ notes: e.target.value })}
            />
          )}

          <div ref={strip} className="flex shrink-0 gap-2.5 overflow-x-auto border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2">
            {deck.slides.map((s, i) => (
              <button
                key={i}
                type="button"
                draggable
                aria-label={`${i + 1} ${s.title}`}
                aria-current={i === safeIdx}
                className="relative w-24 shrink-0 cursor-pointer overflow-hidden rounded border border-[var(--border-subtle)] aria-current:ring-2 aria-current:ring-[#D24726]"
                onDragStart={e => e.dataTransfer.setData("application/x-pagewise-slide", String(i))}
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  const from = e.dataTransfer.getData("application/x-pagewise-slide");
                  if (/^\d+$/.test(from)) moveSlide(Number(from), i);
                }}
                onClick={() => setIdx(i)}
              >
                <SceneThumbnail scene={sceneForSlide(s, deck.theme)} />
                {s.hidden && <span title={t.officeHideSlide} className="absolute inset-0 grid place-items-center bg-black/60 text-white"><EyeOff size={16} /></span>}
                <span className="absolute bottom-0 left-0 rounded-tr bg-black/70 px-1.5 text-[10px] text-white">{i + 1}</span>
              </button>
            ))}
          </div>
        </>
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
