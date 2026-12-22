"use client";

import { useState } from "react";
import { Layers, RotateCcw, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { RenderedSection } from "@/lib/adapters/types";

interface Props {
  section: RenderedSection;
  title?: string;
  replay: () => void;
  close: () => void;
  feedback?: (response: string) => void;
  create?: (front: string, back: string, unitIndex: number) => void;
}

export function VideoPractice({ section, title, replay, close, feedback, create }: Props) {
  const { t } = useApp();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [revealed, setRevealed] = useState(false);
  const reference = section.content.replace(/^\[[\d:.]+\]\s*/gm, "").replace(/\n+/g, " ");
  const field = "w-full rounded-lg border border-border-subtle bg-bg-elevated p-3 text-sm focus:border-accent";
  const button = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border-subtle px-3 py-2 text-xs font-medium hover:border-accent cursor-pointer";
  return (
    <div className="h-full overflow-auto overscroll-contain p-4 @[30rem]/panel:p-6">
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
          <span className="font-mono text-accent">{section.unitLabel}</span>
          <button type="button" className={button} onClick={close}><X size={14} />{t("videoPracticeClose")}</button>
        </div>
        <p className="text-sm font-medium leading-relaxed">{t("videoPracticeHint")}</p>
        <input className={field} aria-label={t("videoPracticeQuestion")} placeholder={t("videoPracticeQuestion")}
          maxLength={500} value={question} onChange={e => setQuestion(e.target.value)} />
        <textarea rows={3} className={field} aria-label={t("videoPracticeAnswer")} placeholder={t("videoPracticeAnswer")}
          maxLength={1800} value={answer} onChange={e => setAnswer(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          {!revealed && <button type="button" className={button + " bg-accent text-accent-foreground"}
            onClick={() => setRevealed(true)}>{t("videoReveal")}</button>}
          <button type="button" className={button} onClick={replay}><RotateCcw size={14} />{t("videoReplay")}</button>
          {feedback && answer.trim() && <button type="button" className={button}
            onClick={() => feedback([question.trim(), answer.trim()].filter(Boolean).join("\n"))}>
            {t("videoAiFeedback")}
          </button>}
          {revealed && create && <button type="button" className={button + " bg-accent text-accent-foreground"}
            onClick={() => create(question.trim() || [title, section.unitLabel, t("videoPracticeHint")].filter(Boolean).join(" · "),
              answer.trim() || reference.slice(0, 1800), section.unitIndex)}>
            <Layers size={14} />{t("videoCard")}
          </button>}
        </div>
        {revealed && <blockquote className="space-y-3 rounded-xl bg-accent-soft p-4 text-sm leading-relaxed break-words">
          {section.content.split("\n\n").map((line, index) => {
            const match = /^\[([\d:.]+)\] (.*)$/.exec(line);
            return <p key={index}>
              {match && <span className="mr-2 font-mono text-xs text-accent">{match[1]}</span>}
              {match?.[2] ?? line}
            </p>;
          })}
        </blockquote>}
      </div>
    </div>
  );
}
