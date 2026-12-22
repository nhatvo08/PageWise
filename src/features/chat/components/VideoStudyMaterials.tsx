"use client";

import { Layers, Network, Presentation, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

const formats = [
  [Layers, "videoCards", "videoCardsTask", "flashcards", '{"cards":[{"front":"Q","back":"A"}]}'],
  [Network, "videoDiagram", "videoDiagramTask", "mermaid", 'flowchart TD\n A["A"] --> B["B"]'],
  [Presentation, "videoSlides", "videoSlidesTask", "pptx", '{"slides":[{"title":"A","bullets":["B"],"notes":"C"}]}'],
] as const;

export function VideoStudyMaterials({ range, unit, enabled, busy, generate }: {
  range?: string;
  unit: number;
  enabled: boolean;
  busy: boolean;
  generate: (prompt: string) => void;
}) {
  const { t } = useApp();
  const label = range?.split(" · ")[0] || t("videoSection") + " " + unit;
  return (
    <section className="mb-6 space-y-3 border-b border-border-subtle pb-5">
      <div className="flex items-center gap-2">
        <Sparkles className="shrink-0 text-accent" size={18}/>
        <h2 className="text-sm font-semibold">{t("videoMaterials")}</h2>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
        <span className="rounded-md bg-accent-soft px-2 py-1 font-mono text-accent">{label}</span>
        {enabled ? t("videoMaterialsHint") : t("noProviderWarning")}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(120px,100%),1fr))] gap-2">
        {formats.map(([Icon, title, task, kind, example]) =>
          <button type="button" key={kind} disabled={!enabled || busy} onClick={() => generate([
            "[" + label + "] " + t(task),
            t("videoArtifactTask"),
            '```' + kind + ' title="' + t(title) + ' · ' + unit + '" id="lesson-' + unit + '-' + kind + '"',
            example, '```',
          ].join("\n"))}
            className="flex cursor-pointer flex-col items-start gap-3 rounded-xl border border-border-subtle bg-bg-primary p-3 text-left text-xs font-medium hover:border-accent disabled:cursor-default disabled:opacity-60">
            <Icon size={19} className="text-accent"/>{t(title)}
          </button>)}
      </div>
    </section>
  );
}
