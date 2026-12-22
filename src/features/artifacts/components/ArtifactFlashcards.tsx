"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, RotateCcw, Shuffle, Trash2 } from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { flashcardsSchema, parseArtifactData } from "../formats";
import { InvalidArtifact, type ViewerProps } from "./ArtifactViewerCommon";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";

export function ArtifactFlashcards({ code, title, locale, onChangeCode }: ViewerProps) {
  const t = translations[locale];
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const [back, setBack] = useState(false);
  const [order, setOrder] = useState<number[] | null>(null);
  const [scores, setScores] = useState<Record<number, boolean>>({});
  const deck = parseArtifactData(code, flashcardsSchema);
  if (!deck) return <InvalidArtifact kind="flashcards" locale={locale}/>;
  const { cards } = deck;
  const all = cards.map((_,i) => i);
  const queue = order && order.every(i => i < cards.length) ? order : all;
  const position = Math.min(index, queue.length-1);
  const id = queue[position];
  const card = cards[id];
  const missed = queue.filter(i => scores[i] === false);
  const done = queue.filter(i => scores[i] !== undefined).length;

  function go(i: number) {
    setIndex((i + queue.length) % queue.length);
    setBack(false);
  }
  function reset(next: number[] | null = null) {
    setOrder(next); setScores({}); go(0);
  }
  function write(next: typeof cards, at: number) {
    reset();
    setIndex(at);
    onChangeCode(JSON.stringify({ cards: next }, null, 2));
  }
  function grade(known: boolean) {
    const next = [...queue.slice(position+1), ...queue.slice(0,position)].find(i => scores[i] === undefined);
    setScores({ ...scores, [id]: known });
    if (next !== undefined) go(queue.indexOf(next));
    else setBack(false);
  }
  return <section tabIndex={0} className="flex h-full flex-col overflow-auto bg-[var(--bg-secondary)]" onKeyDown={e => {
    if (editing || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === "ArrowRight") go(position+1);
    if (e.key === "ArrowLeft") go(position-1);
    if (e.key === " " && e.target === e.currentTarget) { e.preventDefault(); setBack(!back); }
    if (back && (e.key === "1" || e.key === "2")) grade(e.key === "2");
  }}>
    <ToolRow>
      <Tool title={t.studioEdit} aria-pressed={editing} onClick={() => setEditing(!editing)}><Pencil/>{t.studioEdit}</Tool>
      <Tool title={t.studioAdd} disabled={cards.length >= 500} onClick={() => {
        write([...cards, { front: "", back: "" }], cards.length); setEditing(true);
      }}><Plus/>{t.studioAdd}</Tool>
      <Tool title={t.studioRemove} disabled={cards.length < 2} onClick={() => write(cards.filter((_,i) => i !== id), Math.max(0,id-1))}><Trash2/></Tool>
      <Tool title={t.studioShuffle} onClick={() => {
        const next = [...queue];
        for (let i = next.length-1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i+1));
          [next[i],next[j]] = [next[j],next[i]];
        }
        reset(next);
      }}><Shuffle/></Tool>
      <Tool title={t.studioReset} onClick={() => reset()}><RotateCcw/></Tool>
    </ToolRow>
    <div className="m-auto w-full max-w-xl p-5 text-center">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <div className="flex justify-between text-xs text-[var(--text-secondary)]">
        <span>{t.studioKnown} · {done-missed.length}</span>
        <span>{t.studioAgain} · {missed.length}</span>
      </div>
      <progress className="mb-4 h-1 w-full accent-[var(--accent)]" value={done} max={queue.length}/>
      <div className="flex min-h-56 flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 shadow-sm">
        {editing ? (["front","back"] as const).map(side => <label key={side} className="mb-2 text-left text-xs">
          {side === "front" ? t.studioFront : t.studioBackSide}
          <textarea rows={4} className={fieldStyle + " mt-1 w-full"} value={card[side]}
            onChange={e => write(cards.map((c,i) => i === id ? { ...c, [side]: e.target.value } : c),id)}/>
        </label>) : <>
          <span className="text-xs font-medium text-[var(--accent)]">{back ? t.studioBackSide : t.studioFront}</span>
          <div className="my-auto overflow-auto py-4 text-lg" aria-live="polite">
            <RichMarkdown content={back ? card.back : card.front}/>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {back && <Tool title={t.studioAgain} onClick={() => grade(false)}>1 · {t.studioAgain}</Tool>}
            <Tool title={t.studioFlip} aria-pressed={back} onClick={() => setBack(!back)}>{t.studioFlip}</Tool>
            {back && <Tool title={t.studioKnown} onClick={() => grade(true)}>2 · {t.studioKnown}</Tool>}
          </div>
        </>}
      </div>
      <div className="my-3 flex items-center justify-center gap-3 text-sm">
        <Tool title={t.studioPrev} onClick={() => go(position-1)}><ChevronLeft/></Tool>
        {position+1} / {queue.length}
        <Tool title={t.studioNext} onClick={() => go(position+1)}><ChevronRight/></Tool>
      </div>
      {done === queue.length && <button type="button" className="cursor-pointer rounded-full bg-[var(--accent)] px-4 py-2 text-sm text-[var(--accent-foreground)]"
        onClick={() => reset(missed.length ? missed : null)}>{missed.length ? t.studioRetry : t.studioRestart}</button>}
    </div>
  </section>;
}
