"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LandingCopy } from "../data/landing-content";

interface FivePillarsSectionProps {
  copy: LandingCopy["pillars"];
}

export function FivePillarsSection({ copy }: FivePillarsSectionProps) {
  return (
    <section
      id="pillars"
      className="scroll-mt-20 md:scroll-mt-28 xl:scroll-mt-20 border-t border-border-subtle/80 bg-bg-secondary/35 py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold uppercase tracking-widest text-accent">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{copy.eyebrow}</span>
            </div>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
              {copy.title}
            </h2>
            <p className="mt-3.5 text-[15.5px] leading-relaxed text-text-secondary">
              {copy.subtitle}
            </p>
          </div>

          <blockquote
            className="lg:col-span-5 rounded-2xl border border-accent/30 bg-bg-elevated p-5 text-[14.5px] italic leading-relaxed text-text-primary shadow-xs"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {copy.quote}
          </blockquote>
        </div>

        {/* 5 Pillars Bento Editorial Layout */}
        <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-6">
          {copy.items.map((pillar, idx) => {
            const wide = idx >= 3;
            return (
              <article
                key={pillar.code}
                className={cn(
                  "flex flex-col justify-between rounded-2xl border border-border-subtle bg-bg-elevated p-6 transition-all hover:border-accent/50 hover:shadow-md",
                  wide ? "lg:col-span-3" : "lg:col-span-2"
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold text-accent">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-accent-soft">
                        {pillar.number}
                      </span>
                      <span>{pillar.code}</span>
                    </span>
                    <span className="rounded-full border border-border-subtle bg-bg-secondary px-2.5 py-0.5 font-mono text-[10px] text-text-muted">
                      {pillar.highlightMetric}
                    </span>
                  </div>

                  <h3 className="mt-4 text-[19px] font-semibold tracking-tight text-text-primary">
                    {pillar.title}
                  </h3>
                  <p
                    className="mt-1.5 text-[13.5px] italic text-accent"
                    style={{ fontFamily: "var(--font-serif)" }}
                  >
                    {pillar.tagline}
                  </p>
                  <p className="mt-3 text-[13.5px] leading-relaxed text-text-secondary">
                    {pillar.desc}
                  </p>

                  <ul className="mt-4 space-y-2 border-t border-border-subtle/80 pt-4">
                    {pillar.capabilities.map((cap) => (
                      <li
                        key={cap}
                        className="flex items-start gap-2 text-[12.5px] leading-snug text-text-secondary"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={pillar.routeHref}
                  className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent hover:text-accent-hover"
                >
                  <span>{pillar.routeLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
