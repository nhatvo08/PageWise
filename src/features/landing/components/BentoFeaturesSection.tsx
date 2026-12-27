import {
  BookOpen,
  FileText,
  FolderKanban,
  Layers,
  Network,
  Play,
  Sparkles,
  Wand2,
} from "lucide-react";
import type { LandingCopy } from "../data/landing-content";

interface BentoFeaturesSectionProps {
  copy: LandingCopy["bento"];
}

type BentoCards = LandingCopy["bento"]["cards"];

function ReaderBentoCard({ card }: { card: BentoCards["reader"] }) {
  return (
    <article className="group relative lg:col-span-7 overflow-hidden rounded-3xl border border-border-subtle bg-bg-elevated p-6 sm:p-8 transition-all duration-200 hover:border-border-strong hover:shadow-lg">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[11.5px] font-medium text-accent">
          <BookOpen className="h-3.5 w-3.5" />
          {card.tag}
        </span>
        <div className="flex flex-wrap gap-1">
          {card.formats.map((fmt) => (
            <span
              key={fmt}
              className="rounded-md border border-border-subtle bg-bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-text-muted"
            >
              {fmt}
            </span>
          ))}
        </div>
      </div>

      <h3 className="mt-5 text-xl sm:text-2xl font-semibold tracking-tight text-text-primary">
        {card.title}
      </h3>
      <p className="mt-2.5 text-[14.5px] leading-relaxed text-text-secondary">
        {card.desc}
      </p>

      <div className="mt-6 rounded-2xl border border-border-subtle bg-bg-primary/80 p-4">
        <div className="flex items-center gap-2 text-[11px] font-mono text-text-muted mb-2.5">
          <span className="h-2 w-2 rounded-full bg-accent" />
          <span>Original PPTX · PDF OCR · EPUB Reflow</span>
        </div>
        <div className="space-y-2">
          <div className="h-2.5 w-11/12 rounded-full bg-border-subtle/80" />
          <div className="flex items-center gap-2">
            <div className="h-5 w-3/5 rounded-md bg-[var(--hl-yellow)] border border-amber-500/25 px-2 flex items-center text-[10.5px] font-medium text-text-primary truncate">
              [[unit:14]] Active recall &gt; passive rereading
            </div>
            <span className="inline-flex items-center gap-1 rounded-md bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-foreground">
              <Sparkles className="h-2.5 w-2.5" /> AI
            </span>
          </div>
          <div className="h-2.5 w-4/5 rounded-full bg-border-subtle/60" />
        </div>
      </div>
    </article>
  );
}

function CoursesBentoCard({ card }: { card: BentoCards["courses"] }) {
  return (
    <article className="group relative lg:col-span-5 overflow-hidden rounded-3xl border border-border-subtle bg-bg-elevated p-6 sm:p-8 transition-all duration-200 hover:border-border-strong hover:shadow-lg">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[11.5px] font-medium text-accent">
        <FolderKanban className="h-3.5 w-3.5" />
        {card.tag}
      </span>
      <h3 className="mt-5 text-xl sm:text-2xl font-semibold tracking-tight text-text-primary">
        {card.title}
      </h3>
      <p className="mt-2.5 text-[14.5px] leading-relaxed text-text-secondary">
        {card.desc}
      </p>

      <div className="mt-6 space-y-2 rounded-2xl border border-border-subtle bg-bg-primary/80 p-4">
        {card.sampleDocs.map((doc) => (
          <div
            key={doc}
            className="flex items-center justify-between rounded-lg border border-border-subtle bg-bg-elevated px-3 py-2 text-[12px]"
          >
            <span className="inline-flex items-center gap-2 font-mono text-text-primary truncate">
              <FileText className="h-3.5 w-3.5 text-accent shrink-0" />
              <span className="truncate">{doc}</span>
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-success shrink-0" />
          </div>
        ))}
        <div className="pt-1 text-right font-mono text-[10.5px] text-success">
          {card.sampleBadge}
        </div>
      </div>
    </article>
  );
}

function NotesBentoCard({ card }: { card: BentoCards["notes"] }) {
  return (
    <article className="group relative lg:col-span-5 overflow-hidden rounded-3xl border border-border-subtle bg-bg-elevated p-6 sm:p-8 transition-all duration-200 hover:border-border-strong hover:shadow-lg">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[11.5px] font-medium text-accent">
        <Network className="h-3.5 w-3.5" />
        {card.tag}
      </span>
      <h3 className="mt-5 text-xl font-semibold tracking-tight text-text-primary">
        {card.title}
      </h3>
      <p className="mt-2.5 text-[14px] leading-relaxed text-text-secondary">
        {card.desc}
      </p>

      <div className="mt-6 rounded-2xl border border-border-subtle bg-bg-primary/80 p-4 space-y-3">
        <div className="rounded-lg border border-border-strong bg-bg-elevated px-3 py-1.5 font-mono text-[11px] text-accent truncate">
          {card.sampleQuery}
        </div>
        <div className="pw-diagram-stage flex items-center justify-between rounded-xl border border-border-subtle p-3 font-mono text-[10.5px]">
          <span className="rounded-md border border-accent/40 bg-bg-elevated px-2.5 py-1 text-text-primary">
            [[Bayes]]
          </span>
          <span className="h-px flex-1 mx-2 border-t border-dashed border-accent/60" />
          <span className="rounded-md border border-border-strong bg-bg-elevated px-2.5 py-1 text-text-secondary">
            ^proof-1
          </span>
          <span className="h-px flex-1 mx-2 border-t border-accent/60" />
          <span className="rounded-md border border-success/40 bg-bg-elevated px-2.5 py-1 text-success">
            .drawio
          </span>
        </div>
      </div>
    </article>
  );
}

function FsrsBentoCard({ card }: { card: BentoCards["fsrs"] }) {
  return (
    <article className="group relative lg:col-span-7 overflow-hidden rounded-3xl border border-border-subtle bg-bg-elevated p-6 sm:p-8 transition-all duration-200 hover:border-border-strong hover:shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-[11.5px] font-medium text-success">
          <Layers className="h-3.5 w-3.5" />
          {card.tag}
        </span>
        <span className="font-mono text-[11px] text-text-muted">{card.dueLabel}</span>
      </div>

      <h3 className="mt-5 text-xl sm:text-2xl font-semibold tracking-tight text-text-primary">
        {card.title}
      </h3>
      <p className="mt-2.5 text-[14.5px] leading-relaxed text-text-secondary">
        {card.desc}
      </p>

      <div className="mt-6 rounded-2xl border border-border-subtle bg-bg-primary/80 p-4">
        <div className="mb-2 flex items-center justify-between text-[11px] font-mono">
          <span className="text-success font-medium">{card.retentionLabel}</span>
          <span className="text-text-muted">Q&amp;A · Cloze · Image Occlusion · .apkg</span>
        </div>
        <svg viewBox="0 0 420 82" aria-hidden="true" className="h-18 w-full overflow-visible">
          <defs>
            <linearGradient id="pw-fsrs-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--success)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--success)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <line
            x1="0"
            y1="30"
            x2="420"
            y2="30"
            stroke="var(--border-strong)"
            strokeDasharray="4 4"
            strokeWidth="1"
          />
          <path
            d="M0 12 Q45 24 85 38 L85 10 Q150 18 205 32 L205 9 Q295 14 345 26 L345 8 Q385 10 420 15"
            fill="none"
            stroke="var(--success)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M0 12 Q45 24 85 38 L85 10 Q150 18 205 32 L205 9 Q295 14 345 26 L345 8 Q385 10 420 15 L420 82 L0 82 Z"
            fill="url(#pw-fsrs-fill)"
          />
          {[85, 205, 345].map((cx) => (
            <circle
              key={cx}
              cx={cx}
              cy={10}
              r="4"
              fill="var(--bg-elevated)"
              stroke="var(--success)"
              strokeWidth="2.2"
            />
          ))}
        </svg>
      </div>
    </article>
  );
}

function ArtifactsBentoCard({ card }: { card: BentoCards["artifacts"] }) {
  return (
    <article className="group relative lg:col-span-7 overflow-hidden rounded-3xl border border-border-subtle bg-bg-elevated p-6 sm:p-8 transition-all duration-200 hover:border-border-strong hover:shadow-lg">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[11.5px] font-medium text-accent">
        <Wand2 className="h-3.5 w-3.5" />
        {card.tag}
      </span>
      <h3 className="mt-5 text-xl sm:text-2xl font-semibold tracking-tight text-text-primary">
        {card.title}
      </h3>
      <p className="mt-2.5 text-[14.5px] leading-relaxed text-text-secondary">
        {card.desc}
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        {card.types.map((type) => (
          <span
            key={type}
            className="inline-flex items-center rounded-xl border border-border-subtle bg-bg-primary/80 px-3.5 py-2 font-mono text-[12px] font-medium text-text-primary transition-colors group-hover:border-accent/35"
          >
            {type}
          </span>
        ))}
      </div>
    </article>
  );
}

function VideoBentoCard({ card }: { card: BentoCards["video"] }) {
  return (
    <article className="group relative lg:col-span-5 overflow-hidden rounded-3xl border border-border-subtle bg-bg-elevated p-6 sm:p-8 transition-all duration-200 hover:border-border-strong hover:shadow-lg">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[11.5px] font-medium text-accent">
        <Play className="h-3.5 w-3.5" />
        {card.tag}
      </span>
      <h3 className="mt-5 text-xl font-semibold tracking-tight text-text-primary">
        {card.title}
      </h3>
      <p className="mt-2.5 text-[14px] leading-relaxed text-text-secondary">
        {card.desc}
      </p>

      <div className="mt-6 rounded-2xl border border-border-subtle bg-bg-primary/80 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-accent">
            <Play className="h-3 w-3 fill-current" />
            {card.timestampLabel}
          </span>
          <span className="rounded bg-bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
            A–B Loop
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-bg-secondary overflow-hidden">
          <div className="h-full w-2/5 rounded-full bg-accent" />
        </div>
        <p className="text-[12px] italic text-text-secondary">
          &ldquo;{card.captionSample}&rdquo;
        </p>
      </div>
    </article>
  );
}

export function BentoFeaturesSection({ copy }: BentoFeaturesSectionProps) {
  const { cards } = copy;

  return (
    <section id="features" className="relative py-20 sm:py-28 scroll-mt-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="font-mono text-[11.5px] font-semibold uppercase tracking-[0.16em] text-accent">
            {copy.eyebrow}
          </span>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
            {copy.title}
          </h2>
          <p className="mt-4 text-[15.5px] leading-relaxed text-text-secondary">
            {copy.subtitle}
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <ReaderBentoCard card={cards.reader} />
          <CoursesBentoCard card={cards.courses} />
          <NotesBentoCard card={cards.notes} />
          <FsrsBentoCard card={cards.fsrs} />
          <ArtifactsBentoCard card={cards.artifacts} />
          <VideoBentoCard card={cards.video} />
        </div>
      </div>
    </section>
  );
}
