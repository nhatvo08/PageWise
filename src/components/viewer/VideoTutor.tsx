"use client";

import { useState } from "react";
import { BookA, Brain, Languages, ListTree, MessagesSquare, Send, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { MarkdownViewerProps } from "./MarkdownViewer";

const lessons = [
  [Sparkles, "videoExplain", "videoExplainPrompt"],
  [Brain, "videoRecall", "videoRecallPrompt"],
  [ListTree, "videoAiMap", "videoAiMapPrompt"],
  [BookA, "videoAiTerms", "videoAiTermsPrompt"],
  [Languages, "videoAiTranslate", "videoAiTranslatePrompt"],
  [MessagesSquare, "videoAiChallenge", "videoAiChallengePrompt"],
] as const;

export function VideoTutor({ unit, range, ask }: {
  unit: number;
  range: string;
  ask: NonNullable<MarkdownViewerProps["onAskTutor"]>;
}) {
  const { t } = useApp();
  const [scope, setScope] = useState<"unit" | "book">("unit");
  const [question, setQuestion] = useState("");
  const send = (prompt: string) => {
    const context = scope === "unit" ? range : t("videoAiAll");
    ask("[" + context + "] " + prompt + "\n" + t("videoAiGround"), unit, scope);
  };
  return (
    <div className="h-full overflow-auto overscroll-contain p-3 @[32rem]/study:p-4">
      <div className="mx-auto max-w-3xl space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select aria-label={t("videoAiTitle")} value={scope}
            onChange={e => setScope(e.target.value === "book" ? "book" : "unit")}
            className="cursor-pointer rounded-lg border border-border-subtle bg-bg-elevated p-2 font-medium">
            <option value="unit">{t("videoAiUnit")}</option>
            <option value="book">{t("videoAiAll")}</option>
          </select>
          {scope === "unit" && <span className="font-mono text-text-secondary">{range}</span>}
        </div>
        <form className="flex gap-2" onSubmit={e => {
          e.preventDefault();
          if (question.trim()) send(question.trim());
        }}>
          <input className="min-w-0 flex-1 rounded-lg border border-border-subtle bg-bg-elevated px-3 py-2 text-sm"
            aria-label={t("videoAiQuestion")} placeholder={t("videoAiQuestion")} maxLength={1600}
            value={question} onChange={e => setQuestion(e.target.value)} />
          <button type="submit" aria-label={t("videoAiAsk")} disabled={!question.trim()}
            className="cursor-pointer rounded-lg bg-accent px-3 text-accent-foreground disabled:opacity-40"><Send size={16}/></button>
        </form>
        <div className="grid grid-cols-2 gap-2 @[36rem]/study:grid-cols-3">
          {lessons.map(([Icon, label, prompt]) => (
            <button className="flex cursor-pointer items-center gap-2 rounded-xl border border-border-subtle bg-bg-elevated p-3 text-left text-xs font-medium hover:border-accent hover:text-accent"
              key={label} type="button" onClick={() => send(t(prompt))}>
              <Icon size={16} className="shrink-0 text-accent" />{t(label)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
