"use client";

import React, { useMemo, useState } from "react";
import { Palette, Scaling } from "lucide-react";
import dynamic from "next/dynamic";
import { translations } from "@/lib/i18n/translations";
import { designTemplate, parseDesign, paletteFor, replacePaint, resizeDesign } from "../design";
import { toSvg } from "../scene";
import { fieldStyle, Tool } from "./ArtifactControls";
import { ArtifactSceneEditor } from "./ArtifactSceneEditor";

const subscribe = () => () => {};
const MermaidBlock = dynamic(
  () => import("@/components/viewer/MermaidBlock").then((m) => m.MermaidBlock),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-64 w-full animate-pulse rounded-xl"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      />
    ),
  }
);

interface ArtifactVisualCanvasProps {
  kind: "svg" | "mermaid";
  title: string;
  code: string;
  locale: "vi" | "en";
  isDark?: boolean;
  onChangeCode?: (nextCode: string) => void;
}

export const ArtifactVisualCanvas = React.memo(function ArtifactVisualCanvas({
  kind,title,code,locale,isDark=false,onChangeCode,
}: ArtifactVisualCanvasProps) {
  const t = translations[locale];
  const ready = React.useSyncExternalStore(subscribe,()=>true,()=>false);
  const design = useMemo(() => ready && kind==="svg" ? parseDesign(code) : null,[code,kind,ready]);
  const [panel,setPanel] = useState<"size"|"paint">();
  const [generation,setGeneration] = useState(0);
  if (kind === "mermaid") return <div className="h-full w-full overflow-hidden">
    <MermaidBlock code={code} themeOverride={isDark ? "dark" : "light"} localeOverride={locale}
      noteTitle={title} fillContainer compactMargin onChangeCode={onChangeCode}/>
  </div>;
  if (!design) return <div role="status" aria-live="polite" className="grid h-full place-items-center p-4 text-sm text-[var(--text-muted)]">
    {!ready ? t.studioUpdating : t.officeInvalidSvg}
  </div>;
  const {scene,original} = design;
  const colors=paletteFor(scene,original);
  const change = (next: typeof scene) => onChangeCode?.(toSvg(next,original));
  return <ArtifactSceneEditor key={generation} variant="design" scene={scene} locale={locale} title={title}
    original={original} base={original ? "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(original):undefined}
    onChange={change}>
    <select aria-label={t.officeTemplates} value="" className={fieldStyle+" max-w-28"} onChange={e=>{
      if (!window.confirm(t.officeSwitch)) return;
      onChangeCode?.(toSvg(designTemplate(e.target.value as Parameters<typeof designTemplate>[0],title)));
      setGeneration(generation+1);
    }}>
      <option value="" disabled>{t.officeTemplates}</option>
      <option value="poster">{t.officePoster}</option><option value="banner">Banner</option>
      <option value="square">{t.officeSquare}</option><option value="blank">{t.officeBlank}</option>
    </select>
    <select aria-label={t.officeCanvasSize} className={fieldStyle+" max-w-32"} value="" onChange={e=>{
      const [width,height] = e.target.value.split("×").map(Number);
      change(resizeDesign(scene,width,height));
    }}>
      <option value="" disabled>{scene.width}×{scene.height}</option>
      {["1920×1080","1080×1080","1080×1350","1080×1920","1200×480","800×600"].map(s=><option key={s}>{s}</option>)}
    </select>
    <Tool title={t.officeTransparent} aria-pressed={scene.background==="none"}
      onClick={()=>change({...scene,background:scene.background==="none"?"#ffffff":"none"})}>◩</Tool>
    <Tool title={t.officeCustom} aria-pressed={panel==="size"} onClick={()=>setPanel(panel==="size"?undefined:"size")}><Scaling/></Tool>
    <Tool title={t.officePalette} aria-pressed={panel==="paint"} disabled={!colors.length}
      onClick={()=>setPanel(panel==="paint"?undefined:"paint")}><Palette/></Tool>
    {panel==="size" && <form key={scene.width+"x"+scene.height} className="order-last flex w-full items-center gap-1" onSubmit={e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      change(resizeDesign(scene,Number(data.get("width")),Number(data.get("height"))));
      setPanel(undefined);
    }}>
      {(["width","height"] as const).map((axis,i)=><label className="flex items-center gap-1" key={axis}>
        {i?"H":"W"}<input required className={fieldStyle+" w-20"} name={axis} type="number" min={100} max={4096} defaultValue={Math.round(scene[axis])}/>
      </label>)}
      <button type="submit" className="rounded bg-[var(--accent)] px-3 py-1 text-[var(--accent-foreground)]">{t.officeApply}</button>
    </form>}
    {panel==="paint" && <div className="order-last flex w-full items-center gap-2 overflow-auto">
      <span className="shrink-0">{t.officePalette}</span>
      {colors.slice(0,64).map((color,i)=><input key={i} type="color" className="size-6 shrink-0 cursor-pointer" value={color}
        aria-label={color} title={color} onChange={e=>{
          const next=replacePaint(scene,original,color,e.target.value);
          onChangeCode?.(toSvg(next.scene,next.original));
        }}/>)}
    </div>}
  </ArtifactSceneEditor>;
});
