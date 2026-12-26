"use client";

import { useRef, useState, type ComponentType } from "react";
import dynamic from "next/dynamic";
import { AudioLines, Loader2 } from "lucide-react";
import { documentViewerRegistry, type DocumentViewerPlugin } from "@/core";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { translations } from "@/lib/i18n/translations";
import { ArtifactFlashcards } from "./ArtifactFlashcards";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";
import { ArtifactChart } from "./ArtifactChart";
import type { ViewerProps } from "./ArtifactViewerCommon";

const ViewerLoading = () => (
  <div className="flex h-full items-center justify-center">
    <Loader2 className="h-5 w-5 animate-spin" style={{ color: "var(--accent)" }} />
  </div>
);

const ArtifactWhiteboard = dynamic(
  () => import("./ArtifactWhiteboard").then((m) => m.ArtifactWhiteboard),
  { ssr: false, loading: ViewerLoading }
);

function ArtifactMath({ code, title }: ViewerProps) {
  const body = /\\begin\{document\}([\s\S]*?)\\end\{document\}/.exec(code)?.[1];
  const content = (body ?? code)
    .replace(/\\maketitle/g, "")
    .replace(/\\(sub)?section\*?\{([^{}]+)\}/g, (_, sub, name) => (sub ? "### " : "## ") + name + "\n")
    .replace(/\\\((.+?)\\\)/g, (_, math) => "$" + math + "$")
    .replace(/\\\[([\s\S]*?)\\\]|\\begin\{equation\*?\}([\s\S]*?)\\end\{equation\*?\}/g,
      (_, display, equation) => "\n$$\n" + (display ?? equation) + "\n$$\n");
  return (
    <div className="flex h-full flex-col overflow-auto p-6">
      <div className="my-auto">
        <h3 className="mb-6 text-center text-sm font-medium text-[var(--text-secondary)]">{title}</h3>
        <div className="overflow-auto text-lg">
          <RichMarkdown className="reader-prose" content={body !== undefined || content.includes("$") ? content : "$$\n" + content + "\n$$"}/>
        </div>
      </div>
    </div>
  );
}

function ArtifactAudio({ title, fileUrl, locale }: ViewerProps) {
  const player = useRef<HTMLAudioElement>(null);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState<number | null>(null);
  const t = translations[locale];
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 overflow-auto p-6">
      <AudioLines className="size-12 text-[var(--accent)]" />
      <h3 className="max-w-full truncate font-semibold">{title}</h3>
      {fileUrl && !failed ? (
        <><audio ref={player} controls preload="metadata" aria-label={title} className="w-full max-w-sm"
          src={fileUrl} onError={() => setFailed(true)}
          onTimeUpdate={e => {
            if (end !== null && e.currentTarget.currentTime >= end) e.currentTarget.currentTime = start;
          }}/>
        <ToolRow>
          <Tool title="−10 s" onClick={() => { if (player.current) player.current.currentTime = Math.max(0, player.current.currentTime - 10); }}>−10 s</Tool>
          <select className={fieldStyle} defaultValue="1" aria-label={t.studioSpeed}
            onChange={e => { if (player.current) player.current.playbackRate = Number(e.target.value); }}>
            {[0.5,0.75,1,1.25,1.5,1.75,2].map(v => <option key={v} value={v}>{v}×</option>)}
          </select>
          <Tool title="+10 s" onClick={() => { if (player.current) player.current.currentTime += 10; }}>+10 s</Tool>
        </ToolRow>
        <ToolRow>
          <Tool title={t.studioLoopStart} onClick={() => { setStart(player.current?.currentTime ?? 0); setEnd(null); }}>A · {start.toFixed(1)}s</Tool>
          <Tool title={t.studioLoopEnd} aria-pressed={end !== null} onClick={() => {
            const stop = player.current?.currentTime ?? 0;
            if (stop > start + 0.25) setEnd(stop);
          }}>B · {end?.toFixed(1) ?? "—"}s</Tool>
          <Tool title={t.studioReset} onClick={() => { setEnd(null); setStart(0); }}>{t.studioReset}</Tool>
        </ToolRow></>
      ) : (
        <span role="alert" className="text-sm">{translations[locale].studioAudioError}</span>
      )}
    </div>
  );
}

type ArtifactViewer = ComponentType<ViewerProps>;
const viewers: DocumentViewerPlugin<ArtifactViewer>[] = [
  { id: "artifact.audio", label: "Audio", supportedTypes: ["audio"], component: ArtifactAudio },
  { id: "artifact.chart", label: "Chart", supportedTypes: ["chart"], component: ArtifactChart },
  { id: "artifact.whiteboard", label: "Whiteboard", supportedTypes: ["whiteboard"], component: ArtifactWhiteboard },
  { id: "artifact.flashcards", label: "Flashcards", supportedTypes: ["flashcards"], component: ArtifactFlashcards },
  { id: "artifact.latex", label: "LaTeX", supportedTypes: ["latex"], component: ArtifactMath },
];
for (const viewer of viewers) {
  if (!documentViewerRegistry.has(viewer.id)) documentViewerRegistry.register(viewer);
}

export function getArtifactViewer(kind: string) {
  return documentViewerRegistry.get("artifact." + kind)?.component as ArtifactViewer | undefined;
}
