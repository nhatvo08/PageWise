"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookMarked, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LandingCopy } from "../data/landing-content";

interface HandbookSectionProps {
  copy: LandingCopy["handbook"];
}

export function HandbookSection({ copy }: HandbookSectionProps) {
  const [activeId, setActiveId] = useState(copy.chapters[0]?.id ?? "ingest");
  const active =
    copy.chapters.find((c) => c.id === activeId) ?? copy.chapters[0];

  return (
    <section id="handbook" className="scroll-mt-20 md:scroll-mt-28 xl:scroll-mt-20 border-t border-border-subtle/80 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold uppercase tracking-widest text-accent">
            <BookMarked className="h-3.5 w-3.5" />
            <span>{copy.eyebrow}</span>
          </div>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
            {copy.title}
          </h2>
          <p className="mt-3.5 text-[15.5px] leading-relaxed text-text-secondary">
            {copy.subtitle}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Chapter Rail (balanced grid on mobile/tablet, vertical rail on desktop) */}
          <div
            role="tablist"
            aria-label={copy.title}
            className="lg:col-span-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:flex lg:flex-col"
          >
            {copy.chapters.map((chapter) => {
              const isSelected = chapter.id === active.id;
              return (
                <button
                  key={chapter.id}
                  id={`handbook-tab-${chapter.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`handbook-panel-${chapter.id}`}
                  onClick={() => setActiveId(chapter.id)}
                  className={cn(
                    "min-w-0 rounded-xl border p-3.5 sm:p-4 text-left transition-all cursor-pointer focus-visible:outline-offset-0",
                    isSelected
                      ? "border-accent bg-accent-soft/65 shadow-xs"
                      : "border-border-subtle bg-bg-elevated hover:border-border-strong hover:bg-bg-hover/50"
                  )}
                >
                  <div className="font-mono text-[10.5px] font-bold tracking-wider text-accent">
                    {chapter.number}
                  </div>
                  <div className="mt-1 text-[13px] sm:text-[14px] font-semibold leading-snug text-text-primary">
                    {chapter.shortTitle}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Detailed Chapter Reader */}
          <div
            id={`handbook-panel-${active.id}`}
            role="tabpanel"
            aria-labelledby={`handbook-tab-${active.id}`}
            className="lg:col-span-8 rounded-2xl border border-border-strong/75 bg-bg-elevated p-6 sm:p-8 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
              <span className="rounded-full bg-accent-soft px-3 py-1 font-mono text-[11px] font-semibold text-accent">
                {active.number} · {active.shortTitle}
              </span>
              <Link
                href={active.routeHref}
                className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-bg-secondary px-3.5 py-1.5 text-[12px] font-semibold text-text-primary transition-colors hover:border-accent hover:text-accent"
              >
                <span>{active.routeLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <h3 className="mt-5 text-2xl font-semibold tracking-tight text-text-primary">
              {active.title}
            </h3>
            <p className="mt-2.5 text-[14.5px] leading-relaxed text-text-secondary">
              {active.subtitle}
            </p>

            {/* Quick Spec Callouts */}
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {active.callouts.map((c) => (
                <div
                  key={c.label}
                  className="rounded-xl border border-border-subtle bg-bg-secondary/70 p-3.5"
                >
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                    {c.label}
                  </div>
                  <div className="mt-1.5 text-[12.5px] font-medium leading-snug text-text-primary">
                    {c.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Step-by-Step Practical Guide */}
            <div className="mt-6 space-y-3.5">
              {active.steps.map((st) => (
                <div
                  key={st.title}
                  className="rounded-xl border border-border-subtle bg-bg-primary/50 p-4"
                >
                  <h4 className="text-[14.5px] font-semibold text-text-primary">
                    {st.title}
                  </h4>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-text-secondary">
                    {st.detail}
                  </p>
                </div>
              ))}
            </div>

            {/* Pro Tip Box */}
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-accent/35 bg-accent-soft/40 p-4">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <div className="text-[13px] leading-relaxed text-text-secondary">
                <strong className="mr-1.5 text-text-primary">{copy.tipLabel}:</strong>
                {active.proTip}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
