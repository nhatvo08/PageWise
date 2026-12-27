"use client";

import type React from "react";
import { ChevronLeft, ChevronRight, Clock, Copy, EyeOff, MonitorPlay, RotateCcw, Trash2, X } from "lucide-react";
import type { translations } from "@/lib/i18n/translations";
import type { Layer, Scene } from "../scene";
import { sceneForSlide, slideFromScene } from "../slide-scene";
import { exportArtifactBinaryApi } from "../api";
import type { SlideDeckData, SlideItemData, SlideLayoutId } from "../structured-types";
import { Tool, fieldStyle } from "./ArtifactControls";
import { ArtifactSceneEditor } from "./ArtifactSceneEditor";
import { SceneThumbnail } from "./ArtifactSceneStage";

type TranslationStrings = (typeof translations)[keyof typeof translations];

function formatTimer(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export async function exportSlideDeckPptx(title: string, deck: SlideDeckData): Promise<void> {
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
}

export function createNewSlideItem(
  slideCount: number,
  layout: SlideLayoutId,
  scene: Scene,
  isVi: boolean
): SlideItemData {
  const blank = layout === "blank";
  return {
    title: blank ? "" : `Slide ${slideCount + 1}`,
    ...(blank && { scene: { ...scene, layers: [] } }),
    bullets: blank ? [] : [isVi ? "Ý chính 1" : "Key point 1"],
    layout,
  };
}

export function handleSlideEditorKeyDown(
  e: React.KeyboardEvent,
  opts: {
    presenting: boolean;
    screenEl: HTMLDialogElement | null;
    canGoNext: boolean;
    nextIdx: number;
    prevIdx: number;
    undo: () => string | null;
    redo: () => string | null;
    onChangeCode: (next: string) => void;
    onAdvancePresent: () => void;
    onRetreatPresent: () => void;
    onSelectSlide: (idx: number) => void;
  }
) {
  if ((e.target as HTMLElement).matches("input,textarea,select")) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "z") {
    e.preventDefault();
    const val = e.shiftKey ? opts.redo() : opts.undo();
    if (val !== null) opts.onChangeCode(val);
    return;
  }
  if (mod && e.key.toLowerCase() === "y") {
    e.preventDefault();
    const val = opts.redo();
    if (val !== null) opts.onChangeCode(val);
    return;
  }
  if (e.key === "Escape" && opts.screenEl?.open) {
    e.preventDefault();
    e.stopPropagation();
    opts.screenEl.close();
  }
  if (e.key === "ArrowRight" || e.key === "PageDown" || (opts.presenting && e.key === " ")) {
    e.preventDefault();
    if (opts.presenting) opts.onAdvancePresent();
    else if (opts.canGoNext) opts.onSelectSlide(opts.nextIdx);
  }
  if (e.key === "ArrowLeft" || e.key === "PageUp") {
    e.preventDefault();
    if (opts.presenting) opts.onRetreatPresent();
    else opts.onSelectSlide(opts.prevIdx);
  }
}

export function SlidePresenterDialog({
  screenRef,
  frameRef,
  presenterView,
  presentedScene,
  nextSlideScene,
  slideNotes,
  elapsedSec,
  safeIdx,
  slideCount,
  at,
  orderLength,
  animStep,
  totalAnimSteps,
  isVi,
  t,
  onClose,
  onResetTimer,
  onAdvance,
  onRetreat,
  onTogglePresenterView,
}: {
  screenRef: React.RefObject<HTMLDialogElement | null>;
  frameRef: React.RefObject<HTMLDivElement | null>;
  presenterView: boolean;
  presentedScene: Scene;
  nextSlideScene: Scene | null;
  slideNotes?: string;
  elapsedSec: number;
  safeIdx: number;
  slideCount: number;
  at: number;
  orderLength: number;
  animStep: number;
  totalAnimSteps: number;
  isVi: boolean;
  t: TranslationStrings;
  onClose: () => void;
  onResetTimer: () => void;
  onAdvance: () => void;
  onRetreat: () => void;
  onTogglePresenterView: () => void;
}) {
  return (
    <dialog
      tabIndex={-1}
      ref={screenRef}
      onClose={onClose}
      className="m-auto h-dvh max-h-none w-screen max-w-none bg-zinc-950 text-white backdrop:bg-black"
    >
      <div className="flex h-full flex-col">
        {presenterView ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 md:grid-cols-3">
            <div className="flex flex-col items-center justify-center md:col-span-2">
              <div ref={frameRef} className="w-full max-w-4xl cursor-pointer overflow-hidden rounded-lg shadow-2xl" onClick={onAdvance}>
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
                  onClick={onResetTimer}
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
                  {slideNotes || (isVi ? "(Không có ghi chú diễn giả cho slide này)" : "(No speaker notes for this slide)")}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 items-center justify-center p-4">
            <div ref={frameRef} className="w-[min(100vw,calc(177.78dvh-96px))] cursor-pointer" onClick={onAdvance}>
              <SceneThumbnail scene={presentedScene} />
            </div>
          </div>
        )}

        <div className="flex items-center justify-center gap-3 border-t border-zinc-800 bg-zinc-900 px-4 py-2 text-xs">
          <Tool title={t.studioPrevious} disabled={at <= 0 && animStep === 0} onClick={onRetreat}><ChevronLeft /></Tool>
          <span className="font-mono">{safeIdx + 1} / {slideCount}{totalAnimSteps > 0 ? ` · Step ${animStep}/${totalAnimSteps}` : ""}</span>
          <Tool title={t.studioNextItem} disabled={at >= orderLength - 1 && animStep >= totalAnimSteps} onClick={onAdvance}><ChevronRight /></Tool>
          <Tool title={isVi ? "Bật/tắt chế độ Diễn giả" : "Toggle Presenter View"} aria-pressed={presenterView} onClick={onTogglePresenterView}>
            <MonitorPlay />{isVi ? "Diễn giả" : "Presenter"}
          </Tool>
          <Tool title={t.studioClose} onClick={() => screenRef.current?.close()}><X /></Tool>
        </div>
      </div>
    </dialog>
  );
}

export function SlideSorterGrid({
  slides,
  theme,
  safeIdx,
  onSelect,
  onOpenNormal,
  onMoveSlide,
  onDuplicate,
  onDelete,
}: {
  slides: SlideItemData[];
  theme: SlideDeckData["theme"];
  safeIdx: number;
  onSelect: (idx: number) => void;
  onOpenNormal: (idx: number) => void;
  onMoveSlide: (from: number, to: number) => void;
  onDuplicate: (idx: number) => void;
  onDelete: (idx: number) => void;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-auto bg-[var(--bg-secondary)] p-4">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {slides.map((s, i) => (
          <div
            key={i}
            draggable
            onDragStart={e => e.dataTransfer.setData("application/x-pagewise-slide", String(i))}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              const from = e.dataTransfer.getData("application/x-pagewise-slide");
              if (/^\d+$/.test(from)) onMoveSlide(Number(from), i);
            }}
            onClick={() => onSelect(i)}
            onDoubleClick={() => onOpenNormal(i)}
            className={`group relative cursor-pointer overflow-hidden rounded-lg border bg-[var(--bg-primary)] shadow-xs transition-all ${
              i === safeIdx ? "border-[#D24726] ring-2 ring-[#D24726]/40" : "border-[var(--border-subtle)] hover:border-[#D24726]/60"
            }`}
          >
            <SceneThumbnail scene={sceneForSlide(s, theme)} />
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-2 py-1 text-[11px]">
              <span className="truncate font-medium">{i + 1}. {s.title || "Untitled"}</span>
              <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                <button type="button" onClick={e => { e.stopPropagation(); onDuplicate(i); }} className="rounded p-0.5 hover:bg-[var(--bg-elevated)]"><Copy className="size-3" /></button>
                <button type="button" disabled={slides.length <= 1} onClick={e => { e.stopPropagation(); onDelete(i); }} className="rounded p-0.5 text-red-500 hover:bg-[var(--bg-elevated)] disabled:opacity-30"><Trash2 className="size-3" /></button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SlideNormalWorkspace({
  stripRef,
  slides,
  theme,
  slide,
  scene,
  safeIdx,
  budget,
  clipboard,
  locale,
  title,
  notes,
  isVi,
  t,
  onCopyLayers,
  onUpdateSlide,
  onMoveSlide,
  onSelectSlide,
}: {
  stripRef: React.RefObject<HTMLDivElement | null>;
  slides: SlideItemData[];
  theme: SlideDeckData["theme"];
  slide: SlideItemData;
  scene: Scene;
  safeIdx: number;
  budget: number;
  clipboard: Layer[];
  locale: "vi" | "en";
  title: string;
  notes: boolean;
  isVi: boolean;
  t: TranslationStrings;
  onCopyLayers: (layers: Layer[]) => void;
  onUpdateSlide: (patch: Partial<SlideItemData>) => void;
  onMoveSlide: (from: number, to: number) => void;
  onSelectSlide: (idx: number) => void;
}) {
  return (
    <>
      <div className="min-h-0 flex-1">
        <ArtifactSceneEditor
          key={safeIdx}
          variant="slides"
          scene={scene}
          budget={budget}
          clipboard={clipboard}
          copyLayers={onCopyLayers}
          locale={locale}
          title={title + "-" + (safeIdx + 1)}
          onChange={value => onUpdateSlide(slideFromScene(slide, value))}
        />
      </div>

      {notes && (
        <textarea
          aria-label={t.studioNotes}
          placeholder={isVi ? "Nhập ghi chú diễn giả cho slide này..." : "Add speaker notes for this slide..."}
          className={fieldStyle + " mx-2 mb-1 min-h-14 shrink-0 resize-y"}
          rows={2}
          value={slide.notes ?? ""}
          onChange={e => onUpdateSlide({ notes: e.target.value })}
        />
      )}

      <div ref={stripRef} className="flex shrink-0 gap-2.5 overflow-x-auto border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2">
        {slides.map((s, i) => (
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
              if (/^\d+$/.test(from)) onMoveSlide(Number(from), i);
            }}
            onClick={() => onSelectSlide(i)}
          >
            <SceneThumbnail scene={sceneForSlide(s, theme)} />
            {s.hidden && <span title={t.officeHideSlide} className="absolute inset-0 grid place-items-center bg-black/60 text-white"><EyeOff size={16} /></span>}
            <span className="absolute bottom-0 left-0 rounded-tr bg-black/70 px-1.5 text-[10px] text-white">{i + 1}</span>
          </button>
        ))}
      </div>
    </>
  );
}
