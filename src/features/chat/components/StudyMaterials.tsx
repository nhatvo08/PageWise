"use client";

import { Layers, Network, Presentation, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

const formats = [
  [Layers, "videoCards", "videoCardsTask", "readerCardsTask", "flashcards", '{"cards":[{"front":"Q","back":"A"}]}'],
  [Network, "videoDiagram", "videoDiagramTask", "videoDiagramTask", "mermaid", 'flowchart TD\n A["A"] --> B["B"]'],
  [Presentation, "videoSlides", "videoSlidesTask", "readerSlidesTask", "pptx", '{"slides":[{"title":"A","bullets":["B"],"notes":"C"}]}'],
] as const;

export function StudyMaterials({ video, range, unit, enabled, busy, generate }: {
  video: boolean;
  range?: string;
  unit: number;
  enabled: boolean;
  busy: boolean;
  generate: (prompt: string) => void;
}) {
  const { t } = useApp();
  const label = range?.split(" · ")[0] || t(video ? "videoSection" : "readerSectionLabel") + " " + unit;
  return (
    <section className="mb-6 space-y-3 border-b border-border-subtle pb-5">
      <div className="flex items-center gap-2">
        <Sparkles className="shrink-0 text-accent" size={18}/>
        <h2 className="text-sm font-semibold">{t(video ? "videoMaterials" : "readerMaterials")}</h2>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
        <span className="max-w-full break-words rounded-md bg-accent-soft px-2 py-1 font-mono text-accent">{label}</span>
        {enabled ? t("videoMaterialsHint") : t("noProviderWarning")}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(120px,100%),1fr))] gap-2">
        {formats.map(([Icon, title, videoTask, readerTask, kind, example]) =>
          <button type="button" key={kind} disabled={!enabled || busy} onClick={() => generate([
            "[" + label + "] " + t(video ? videoTask : readerTask),
            t(video ? "videoArtifactTask" : "readerArtifactTask"),
            '```' + kind + ' title="' + t(title) + ' · ' + unit + '" id="' + (video ? "lesson-" : "reader-") + unit + '-' + kind + '"',
            example, '```',
          ].join("\n"))}
            className="flex cursor-pointer flex-col items-start gap-3 rounded-xl border border-border-subtle bg-bg-primary p-3 text-left text-xs font-medium hover:border-accent disabled:cursor-default disabled:opacity-60">
            <Icon size={19} className="text-accent"/>{t(title)}
          </button>)}
      </div>
    </section>
  );
}
