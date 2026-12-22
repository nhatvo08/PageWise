"use client";

import React, { useRef, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  EyeOff, ArrowLeft, ArrowRight, Copy, Presentation, X,
  NotebookPen, FilePlus2,
  Plus,
  Trash2,
} from "lucide-react";
import type { Layer } from "../scene";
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
  const [clipboard,setClipboard]=useState<Layer[]>([]);
  const [presenting,setPresenting]=useState(false);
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
  React.useEffect(()=>{
    if (presenting) screen.current?.focus();
  },[presenting,safeIdx]);
  const frame=useRef<HTMLDivElement>(null);
  React.useEffect(()=>{
    if (!presenting || !slide.transition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const effects={
      fade:[{opacity:0},{opacity:1}],
      push:[{transform:"translateX(100%)"},{transform:"translateX(0)"}],
      wipe:[{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0)"}],
    };
    const animation=frame.current?.animate(effects[slide.transition],{duration:450,easing:"ease-out"});
    return ()=>animation?.cancel();
  },[safeIdx,presenting,slide.transition]);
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

  const shown=deck.slides.flatMap((s,i)=>s.hidden ? [] : [i]);
  const order=presenting ? shown : deck.slides.map((_,i)=>i);
  const at=order.indexOf(safeIdx);
  function present(start:boolean) {
    const target=start ? shown[0] : shown.find(i=>i>=safeIdx) ?? shown[0];
    if (target===undefined) return;
    setIdx(target);
    setPresenting(true);
    screen.current?.showModal();
  }
  const navigation = <>
    <Tool title={t.studioPrevious} disabled={at<=0} onClick={() => setIdx(order[at-1])}><ChevronLeft/></Tool>
    <span className="font-mono">{safeIdx+1} / {deck.slides.length}</span>
    <Tool title={t.studioNextItem} disabled={at>=order.length-1} onClick={() => setIdx(order[at+1])}><ChevronRight/></Tool>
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
      if (e.key==="ArrowRight" || e.key==="PageDown" || (presenting && e.key===" ")) {
        e.preventDefault(); setIdx(order[at+1] ?? safeIdx);
      }
      if (e.key==="ArrowLeft" || e.key==="PageUp") { e.preventDefault(); setIdx(order[at-1] ?? safeIdx); }
      if (e.key==="Home") setIdx(order[0] ?? safeIdx);
      if (e.key==="End") setIdx(order.at(-1) ?? safeIdx);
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
        <Tool title={t.studioPresent} disabled={!shown.length} onClick={() => present(false)}><Presentation/>{t.studioPresent}</Tool>
        <Tool title={t.officeFromStart} disabled={!shown.length} onClick={()=>present(true)}><Presentation/>1</Tool>
        <Tool title=".pptx" disabled={exporting} onClick={handleExportPptx}><Download/>.pptx</Tool>
      </ToolRow>
      {failed && <p role="alert">{t.studioDownloadError}</p>}
      <dialog tabIndex={-1} ref={screen} onClose={()=>setPresenting(false)} className="m-auto h-dvh max-h-none w-screen max-w-none bg-black backdrop:bg-black">
        <div className="flex h-full flex-col items-center justify-center">
          <div ref={frame} className="w-[min(100vw,calc(177.78dvh-96px))]"
            onClick={()=>setIdx(order[at+1] ?? safeIdx)}>
            <SceneThumbnail scene={scene}/>
          </div>
          <ToolRow>{navigation}<Tool title={t.studioClose} onClick={() => screen.current?.close()}><X/></Tool></ToolRow>
        </div>
      </dialog>
      <div className="min-h-0 flex-1">
        <ArtifactSceneEditor key={safeIdx} variant="slides" scene={scene} budget={6000000-code.length} clipboard={clipboard} copyLayers={setClipboard} locale={locale}
          title={title+"-"+(safeIdx+1)} onChange={value=>updateSlide(slideFromScene(slide,value))}/>
      </div>
      <ToolRow>
        <Tool title={t.studioMoveLeft} disabled={!safeIdx} onClick={()=>rearrange(-1)}><ArrowLeft/></Tool>
        <Tool title={t.studioMoveRight} disabled={safeIdx===deck.slides.length-1} onClick={()=>rearrange(1)}><ArrowRight/></Tool>
        <Tool title={t.studioDuplicate} disabled={full} onClick={()=>rearrange(0)}><Copy/></Tool>
        <Tool title={t.studioRemoveSlide} disabled={deck.slides.length<=1} onClick={deleteSlide}><Trash2/></Tool>
        <Tool title={t.officeHideSlide} aria-pressed={!!slide.hidden} disabled={!slide.hidden && shown.length<=1}
          onClick={()=>updateSlide({hidden:!slide.hidden})}><EyeOff/></Tool>
        <select className={fieldStyle} aria-label={t.officeTransition} value={slide.transition ?? ""}
          onChange={e=>updateSlide({transition:(e.target.value || undefined) as SlideItemData["transition"]})}>
          <option value="">{t.officeTransition} · {t.officeNone}</option>
          <option value="fade">{t.officeFade}</option><option value="push">{t.officePush}</option>
          <option value="wipe">{t.officeWipe}</option>
        </select>
        <Tool title={t.officeAllSlides} onClick={()=>commitDeck({...deck,slides:deck.slides.map(s=>({...s,transition:slide.transition}))})}>{t.officeAllSlides}</Tool>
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
          {s.hidden && <span title={t.officeHideSlide} className="absolute inset-0 grid place-items-center bg-black/60 text-white"><EyeOff size={16}/></span>}
          <span className="absolute bottom-0 left-0 rounded-tr bg-black/65 px-1.5 text-[10px] text-white">{i+1}</span>
        </button>)}
      </div>
    </div>
  );
});
