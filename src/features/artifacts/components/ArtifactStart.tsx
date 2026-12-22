"use client";

import { useState } from "react";
import {
  ArrowLeft, Atom, Blocks, CalendarDays, ChartColumn, Code2, FileJson, FileText,
  Globe, Layers, Loader2, Network, Palette, Presentation, Sigma, StickyNote,
  Table2, TableProperties, X, type LucideIcon,
} from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { buildArtifactSeed, templateTitle, type ArtifactSeed, type TemplateKind } from "../templates";

export const choices: [TemplateKind, LucideIcon, string, string][] = [
  ["docx", FileText, "#4091eb", "DOCX"],
  ["xlsx", Table2, "#24aa66", "XLSX"],
  ["pptx", Presentation, "#ed843d", "PPTX"],
  ["whiteboard", Blocks, "#e75c93", "studioBoardHint"],
  ["svg", Palette, "#9670ed", "SVG"],
  ["mermaid", Network, "#1ca8a2", "Mermaid"],
  ["chart", ChartColumn, "#4e89eb", "studioChartHint"],
  ["html", Globe, "#e08a32", "HTML"],
  ["latex", Sigma, "#a274eb", "LaTeX"],
  ["flashcards", Layers, "#23a785", "studioCardsHint"],
  ["markdown", StickyNote, "#e08a32", "Markdown"],
  ["react", Atom, "#369ddd", "TSX"],
  ["json", FileJson, "#24aa66", "JSON"],
  ["ics", CalendarDays, "#e75c93", "ICS"],
  ["csv", TableProperties, "#1ca8a2", "CSV"],
  ["code", Code2, "#9670ed", "JS"],
];

interface StartProps {
  startContent?: React.ReactNode;
  locale: Locale;
  onCreate: (seed: ArtifactSeed) => Promise<void>;
  onClose: () => void;
  onBack?: () => void;
}

export function ArtifactStart({ locale, onCreate, onClose, onBack, startContent }: StartProps) {
  const t = translations[locale];
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<TemplateKind>();
  const [error, setError] = useState(false);
  async function create(kind: TemplateKind) {
    setBusy(kind);
    setError(false);
    try {
      await onCreate(buildArtifactSeed(kind, locale, name));
    } catch {
      setError(true);
    } finally {
      setBusy(undefined);
    }
  }

  const gridClass = "grid grid-cols-[repeat(auto-fit,minmax(min(144px,100%),1fr))] gap-1";
  function tile([kind, Icon, color, format]: typeof choices[number]) {
    const hint = format === "studioBoardHint" || format === "studioChartHint" || format === "studioCardsHint"
      ? t[format] : format;
    return (
      <button type="button" key={kind} disabled={!!busy} onClick={() => void create(kind)}
        className="group flex min-w-0 cursor-pointer items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-[var(--bg-secondary)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:opacity-60">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl transition-transform group-hover:scale-105"
          style={{ color, background: "color-mix(in srgb, currentColor 13%, transparent)" }}>
          {busy === kind ? <Loader2 className="size-5 animate-spin"/> : <Icon className="size-5" strokeWidth={1.9}/>}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-medium">{templateTitle(kind, locale)}</span>
          <span className="block text-[11px] text-[var(--text-muted)]">{hint}</span>
        </span>
      </button>
    );
  }

  return (
    <div className="flex h-full w-full flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-[var(--border-subtle)] px-3">
        {onBack && <button type="button" title={t.studioBack} onClick={onBack} className="cursor-pointer rounded-lg p-2 hover:bg-[var(--bg-secondary)]"><ArrowLeft className="size-4"/></button>}
        <span className="flex-1 text-sm font-semibold">Artifact Studio</span>
        <button type="button" title={t.studioClose} onClick={onClose} className="cursor-pointer rounded-lg p-2 hover:bg-[var(--bg-secondary)]"><X className="size-4"/></button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className={startContent ? "mx-auto w-full max-w-2xl px-4 py-5" : "mx-auto my-auto w-full max-w-[470px] px-5 py-7"}>
          {startContent}
          <h2 className="text-lg font-semibold tracking-tight">{t.studioCreate}</h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{t.studioHint}</p>
          <input value={name} onChange={e => setName(e.target.value)} maxLength={120} aria-label={t.studioTitle} placeholder={t.studioTitle}
            className="mb-3 mt-4 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-sm outline-[var(--accent)]"/>
          <div className={gridClass}>{choices.slice(0,10).map(tile)}</div>
          <details className="mt-3 border-t border-[var(--border-subtle)]">
            <summary className="cursor-pointer py-3 text-xs font-medium text-[var(--text-secondary)]">{t.studioMore}</summary>
            <div className={gridClass}>{choices.slice(10).map(tile)}</div>
          </details>
          <p className="text-xs text-[var(--text-muted)]">{t.studioSaved}</p>
          {error && <p role="alert" className="mt-3 text-xs text-[var(--danger)]">{t.studioSaveError}</p>}
        </div>
      </div>
    </div>
  );
}
