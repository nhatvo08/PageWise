"use client";

import { useEffect, useState } from "react";
import { Columns2, RefreshCw } from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import { LazyArtifactCodeEditor } from "./LazyArtifactCodeEditor";
import { ArtifactPreviewBody, type ArtifactPreviewBodyProps } from "./ArtifactPreviewBody";
import { Tool, ToolRow } from "./ArtifactControls";

export function ArtifactLivePreview(props: ArtifactPreviewBodyProps) {
  const { artifact, locale, code, onChangeCode } = props;
  const t = translations[locale];
  const [split, setSplit] = useState(false);
  const [run, setRun] = useState(0);
  const [preview, setPreview] = useState(code);
  useEffect(() => {
    if (!split) return;
    const timer = setTimeout(() => setPreview(code), 400);
    return () => clearTimeout(timer);
  }, [code, split]);
  if (artifact.isStreaming || !["react","html","svg","chart","mermaid","latex","json","xml","yaml"].includes(artifact.kind)) {
    return <ArtifactPreviewBody {...props}/>;
  }
  return <div className="@container flex h-full flex-col">
    <ToolRow>
      <Tool title={t.studioSplit} aria-pressed={split} onClick={() => { setPreview(code); setSplit(!split); }}>
        <Columns2/>{t.studioSplit}
      </Tool>
      <Tool title={t.studioRefresh} onClick={() => { setPreview(code); setRun(run+1); }}>
        <RefreshCw/>{t.studioRefresh}
      </Tool>
      {split && preview !== code && <span className="ml-auto text-[var(--text-muted)]">{t.studioUpdating}</span>}
    </ToolRow>
    <div className={split ? "grid min-h-0 flex-1 grid-cols-1 grid-rows-2 @min-[700px]:grid-cols-2 @min-[700px]:grid-rows-1" : "min-h-0 flex-1"}>
      {split && <LazyArtifactCodeEditor value={code} kind={artifact.kind} language={artifact.codeLang} locale={locale}
        onChange={onChangeCode ?? (() => {})} onSaveShortcut={props.onSaveShortcut}/>}
      <div className="h-full min-h-0 min-w-0 overflow-hidden" inert={split && preview !== code}>
        <ArtifactPreviewBody key={run} {...props} code={split ? preview : code} onChangeCode={next=>{
          if (split) setPreview(next);
          onChangeCode?.(next);
        }}/>
      </div>
    </div>
  </div>;
}
