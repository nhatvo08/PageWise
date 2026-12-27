"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, File, Plus, X } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import type { ArtifactKind, VersionedStudioArtifact } from "../schemas";
import { templateTitle } from "../templates";
import { choices } from "./ArtifactStart";

export function useArtifactTabState() {
  const [closed, setClosed] = useState<ArtifactKind[]>([]);
  const recent = useRef(new Map<ArtifactKind, string>());
  return { closed, setClosed, recent };
}

interface Props {
  tabState: ReturnType<typeof useArtifactTabState>;
  artifacts: VersionedStudioArtifact[];
  active: VersionedStudioArtifact | null;
  start: boolean;
  dirtyIds: Set<string>;
  locale: Locale;
  onSelect: (id: string) => void;
  onNew?: () => void;
}

export function ArtifactTabs({ tabState, artifacts, active, start, dirtyIds, locale, onSelect, onNew }: Props) {
  const t = translations[locale];
  const current = start ? undefined : active?.kind;
  const { closed, setClosed, recent } = tabState;
  const bar = useRef<HTMLDivElement>(null);
  const groups = new Map<ArtifactKind, VersionedStudioArtifact[]>();
  for (const item of artifacts) {
    const list = groups.get(item.kind) ?? [];
    list.push(item);
    groups.set(item.kind, list);
  }
  const visible = [...groups.keys()].filter(k => k === current || !closed.includes(k));
  const id = active?.id;
  useEffect(() => {
    if (current && id) {
      recent.current.set(current,id);
      setClosed(prev => prev.includes(current) ? prev.filter(k => k !== current) : prev);
      bar.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
  }, [current, id, recent, setClosed]);

  function select(kind: ArtifactKind) {
    const files = groups.get(kind)!;
    onSelect(files.find(a => a.id === recent.current.get(kind))?.id ?? files[files.length-1].id);
  }
  function hide(kind: ArtifactKind, index: number) {
    if (current === kind) {
      const neighbor = visible[index+1] ?? visible[index-1];
      if (neighbor) select(neighbor);
      else onNew?.();
    }
    setClosed(prev => [...prev,kind]);
  }

  return <div className="flex shrink-0 items-center gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 pt-1 text-xs text-[var(--text-secondary)]">
    <div ref={bar} role="tablist" aria-label="Artifact Studio" className="pw-artifact-tabs flex min-w-0 gap-0.5 overflow-x-auto overscroll-x-contain"
      onKeyDown={e => {
        const tabs = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
        const index = tabs.indexOf(e.target as HTMLButtonElement);
        if (index < 0) return;
        const target = {ArrowRight:(index+1)%tabs.length, ArrowLeft:(index+tabs.length-1)%tabs.length,
          Home:0, End:tabs.length-1}[e.key];
        if (target === undefined) return;
        e.preventDefault();
        tabs[target].focus();
        tabs[target].click();
      }}>
      {visible.map((kind,index) => {
        const files = groups.get(kind)!;
        const count = new Set(files.map(a => a.artifactKey)).size;
        const choice = choices.find(([key]) => key === kind);
        const label = choice ? templateTitle(choice[0],locale) : kind.toUpperCase();
        const Icon = choice?.[1] ?? File;
        const selected = kind === current;
        return <div key={kind} className={"group flex shrink-0 items-center rounded-t-lg border-b-2 "+
          (selected ? "border-[var(--accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)]" : "border-transparent hover:bg-[var(--bg-elevated)]")}>
          <button type="button" role="tab" aria-selected={selected} tabIndex={selected || (!current && !index) ? 0 : -1}
            aria-label={label} onClick={()=>select(kind)} className="flex h-9 cursor-pointer items-center gap-1.5 pl-3 pr-1 font-medium">
            <Icon className="size-4" color={choice?.[2]}/>{label}
            {count>1 && <span className="rounded bg-[var(--bg-secondary)] px-1 text-[10px]">{count}</span>}
            {files.some(a => dirtyIds.has(a.id)) && <span className="size-1.5 rounded-full bg-[var(--accent)]"/>}
          </button>
          {(onNew || visible.length > 1) && <button type="button" title={t.studioHideTab+" · "+label}
            className="mr-1 cursor-pointer rounded p-1 opacity-50 hover:bg-[var(--bg-secondary)] group-hover:opacity-100"
            onClick={()=>hide(kind,index)}><X className="size-3"/></button>}
        </div>;
      })}
    </div>
    {onNew && <button type="button" title={t.studioCreate} aria-label={t.studioCreate} aria-pressed={start} onClick={onNew}
      className="mb-1 shrink-0 cursor-pointer rounded-md p-1.5 hover:bg-[var(--bg-elevated)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-[var(--accent)]"><Plus className="size-4"/></button>}
    <div className="relative mb-1 ml-auto shrink-0 rounded-md p-1.5 hover:bg-[var(--bg-elevated)] focus-within:ring">
      <ChevronDown className="size-4"/>
      <select aria-label={t.studioAllFiles} title={t.studioAllFiles} value="" onChange={e=>onSelect(e.target.value)}
        className="absolute inset-0 w-full cursor-pointer opacity-0">
        <option disabled value="">{t.studioAllFiles}</option>
        {[...groups].map(([kind,files]) => <optgroup key={kind} label={kind.toUpperCase()}>
          {files.map((a,i)=><option key={a.id} value={a.id}>
            {dirtyIds.has(a.id) ? "● " : ""}#{i+1} · {a.title} {a.totalVersions>1 ? "v"+a.version : ""}
          </option>)}
        </optgroup>)}
      </select>
    </div>
  </div>;
}
