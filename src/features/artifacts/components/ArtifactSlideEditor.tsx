"use client";

import React, { useRef, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ArrowLeft, ArrowRight, Copy, Presentation, X,
  NotebookPen, FilePlus2,
  Plus,
  Trash2,
} from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";
import { ArtifactSceneEditor } from "./ArtifactSceneEditor";
import { SceneThumbnail } from "./ArtifactSceneStage";
import { applySlideTheme, relayoutSlide, sceneForSlide, slideFromScene } from "../slide-scene";
import { exportArtifactBinaryApi } from "../api";
import {
  parseSlideDeckFromCode,
  type SlideDeckData,
  type SlideItemData,
  type SlideThemeId,
} from "../structured-types";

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
  const deck = useMemo(() => parseSlideDeckFromCode(code), [code]);
  const [idx, setIdx] = useState(0);
  const [notes, setNotes] = useState(false);
  const [exporting, setExporting] = useState(false);

  const safeIdx = Math.min(idx, Math.max(0, deck.slides.length - 1));
  const slide = deck.slides[safeIdx] ?? { title: "Slide 1", bullets: [] };
  const scene = sceneForSlide(slide, deck.theme);
  const strip = useRef<HTMLDivElement>(null);
  const full = deck.slides.length >= 60;
  React.useEffect(() => {
    strip.current?.children[safeIdx]?.scrollIntoView?.({block:"nearest",inline:"nearest"});
  },[safeIdx]);

  const t = translations[locale];
  const screen = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);

  const rearrange = (delta: number) => {
    const slides = deck.slides.slice();
    if (delta !== 0) slides.splice(safeIdx, 1);
    const at = safeIdx + (delta || 1);
    slides.splice(at, 0, slide);
    commitDeck({ ...deck, slides });
    setIdx(at);
  };

  const commitDeck = (next: SlideDeckData) => {
    onChangeCode(JSON.stringify(next, null, 2));
  };

  const updateSlide = (patch: Partial<SlideItemData>) => {
    const nextSlides = deck.slides.map((s, i) =>
      i === safeIdx ? { ...s, ...patch } : s
    );
    commitDeck({ ...deck, slides: nextSlides });
  };

  const addSlide = (blank = false) => {
    const nextSlides = [
      ...deck.slides,
      {
        title: blank ? "" : `Slide ${deck.slides.length + 1}`,
        ...(blank && {scene:{...scene,layers:[]}}),
        bullets: blank ? [] : [isVi ? "Ý chính 1" : "Key point 1"],
        layout: "content" as const,
      },
    ];
    commitDeck({ ...deck, slides: nextSlides });
    setIdx(nextSlides.length - 1);
  };

  const deleteSlide = () => {
    if (deck.slides.length <= 1) return;
    const nextSlides = deck.slides.filter((_, i) => i !== safeIdx);
    commitDeck({ ...deck, slides: nextSlides });
    setIdx(Math.max(0, safeIdx - 1));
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

  const navigation = <>
    <Tool title={t.studioPrevious} disabled={!safeIdx} onClick={() => setIdx(safeIdx-1)}><ChevronLeft/></Tool>
    <span className="font-mono">{safeIdx+1} / {deck.slides.length}</span>
    <Tool title={t.studioNextItem} disabled={safeIdx === deck.slides.length-1} onClick={() => setIdx(safeIdx+1)}><ChevronRight/></Tool>
  </>;

  function moveSlide(from:number,to:number) {
    if (from===to || from<0 || from>=deck.slides.length) return;
    const slides = deck.slides.slice();
    slides.splice(to,0,...slides.splice(from,1));
    commitDeck({...deck,slides});
    setIdx(to);
  }
  return (
    <div tabIndex={0} className="flex h-full flex-col overflow-hidden" onKeyDown={e => {
      if ((e.target as HTMLElement).matches("input,textarea,select")) return;
      if (e.key === "Escape" && screen.current?.open) {
        e.preventDefault(); e.stopPropagation(); screen.current.close();
      }
      if (e.key === "ArrowRight" || e.key === "PageDown") setIdx(Math.min(deck.slides.length-1,safeIdx+1));
      if (e.key === "ArrowLeft" || e.key === "PageUp") setIdx(Math.max(0,safeIdx-1));
      if (e.key === "Home") setIdx(0);
      if (e.key === "End") setIdx(deck.slides.length-1);
    }}>
      <ToolRow>
        {navigation}
        <Tool title={t.studioAddSlide} disabled={full} onClick={()=>addSlide()}><Plus/>{t.studioAddSlide}</Tool>
        <Tool title={t.officeBlank} disabled={full} onClick={()=>addSlide(true)}><FilePlus2/></Tool>
        <select aria-label={t.officeTheme} className={fieldStyle} value={deck.theme}
          onChange={e => {
            const theme = e.target.value as SlideThemeId;
            commitDeck({ theme,slides:deck.slides.map(s=>applySlideTheme(s,theme)) });
          }}>
          <option value="corporate">Corporate</option><option value="academic">Academic</option>
          <option value="light">Light</option><option value="dark">Dark</option>
        </select>
        <select aria-label={t.officeLayout} className={fieldStyle} value={slide.layout ?? "content"}
          onChange={e => updateSlide(relayoutSlide(slide,e.target.value as NonNullable<SlideItemData["layout"]>,deck.theme))}>
          <option value="title">{t.studioHeading}</option><option value="content">{t.studioBody}</option>
          <option value="two_column">{t.studioColumns}</option>
        </select>
        <Tool title={t.studioPresent} onClick={() => screen.current?.showModal()}><Presentation/>{t.studioPresent}</Tool>
        <Tool title=".pptx" disabled={exporting} onClick={handleExportPptx}><Download/>.pptx</Tool>
      </ToolRow>
      {failed && <p role="alert">{t.studioDownloadError}</p>}
      <dialog ref={screen} className="m-auto h-dvh max-h-none w-screen max-w-none bg-black backdrop:bg-black">
        <div className="flex h-full flex-col items-center justify-center">
          <div className="w-[min(100vw,calc(177.78dvh-96px))]" onClick={()=>setIdx(Math.min(safeIdx+1,deck.slides.length-1))}>
            <SceneThumbnail scene={scene}/>
          </div>
          <ToolRow>{navigation}<Tool title={t.studioClose} onClick={() => screen.current?.close()}><X/></Tool></ToolRow>
        </div>
      </dialog>
      <div className="min-h-0 flex-1">
        <ArtifactSceneEditor key={safeIdx} variant="slides" scene={scene} locale={locale}
          title={title+"-"+(safeIdx+1)} onChange={value=>updateSlide(slideFromScene(slide,value))}/>
      </div>
      <ToolRow>
        <Tool title={t.studioMoveLeft} disabled={!safeIdx} onClick={()=>rearrange(-1)}><ArrowLeft/></Tool>
        <Tool title={t.studioMoveRight} disabled={safeIdx===deck.slides.length-1} onClick={()=>rearrange(1)}><ArrowRight/></Tool>
        <Tool title={t.studioDuplicate} disabled={full} onClick={()=>rearrange(0)}><Copy/></Tool>
        <Tool title={t.studioRemoveSlide} disabled={deck.slides.length<=1} onClick={deleteSlide}><Trash2/></Tool>
        <Tool title={t.studioNotes} aria-pressed={notes} onClick={()=>setNotes(!notes)}><NotebookPen/>{t.studioNotes}{slide.notes && " •"}</Tool>
      </ToolRow>
      {notes && <textarea aria-label={t.studioNotes} placeholder={t.studioNotes} className={fieldStyle+" m-2 min-h-14 resize-y"}
        rows={2} value={slide.notes ?? ""} onChange={e=>updateSlide({notes:e.target.value})}/>}
      <div ref={strip} className="flex shrink-0 gap-3 overflow-x-auto bg-[var(--bg-secondary)] px-3 py-2">
        {deck.slides.map((s,i)=><button key={i} type="button" draggable aria-label={(i+1)+" "+s.title} aria-current={i===safeIdx}
          className="relative w-24 shrink-0 cursor-pointer overflow-hidden rounded border border-[var(--border-subtle)] aria-current:ring-2 aria-current:ring-[var(--accent)]"
          onDragStart={e=>e.dataTransfer.setData("application/x-pagewise-slide",String(i))}
          onDragOver={e=>e.preventDefault()} onDrop={e=>{
            e.preventDefault();
            const from=e.dataTransfer.getData("application/x-pagewise-slide");
            if (/^\d+$/.test(from)) moveSlide(Number(from),i);
          }} onClick={()=>setIdx(i)}>
          <SceneThumbnail scene={sceneForSlide(s,deck.theme)}/>
          <span className="absolute bottom-0 left-0 rounded-tr bg-black/65 px-1.5 text-[10px] text-white">{i+1}</span>
        </button>)}
      </div>
    </div>
  );
});
