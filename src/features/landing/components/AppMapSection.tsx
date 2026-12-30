"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Compass, Layers, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LandingCopy, RouteCategoryId } from "../data/landing-content";

interface AppMapSectionProps {
  copy: LandingCopy["appMap"];
}

const CATEGORIES: RouteCategoryId[] = ["all", "study", "create", "system"];

export function AppMapSection({ copy }: AppMapSectionProps) {
  const [category, setCategory] = useState<RouteCategoryId>("all");

  const filtered =
    category === "all"
      ? copy.routes
      : copy.routes.filter((item) => item.category === category);

  return (
    <section id="map" className="scroll-mt-20 md:scroll-mt-28 xl:scroll-mt-20 border-t border-border-subtle/80 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold uppercase tracking-widest text-accent">
            <Compass className="h-3.5 w-3.5" />
            <span>{copy.eyebrow}</span>
          </div>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
            {copy.title}
          </h2>
          <p className="mt-3.5 text-[15.5px] leading-relaxed text-text-secondary">
            {copy.subtitle}
          </p>
        </div>

        {/* 2 Workspace Modes Banner */}
        <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-accent/35 bg-accent-soft/30 p-5 sm:p-6">
            <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{copy.studyModeTitle}</span>
            </div>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-text-secondary">
              {copy.studyModeDesc}
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {copy.studyModeRoutes.map((r) => (
                <Link
                  key={r}
                  href={r}
                  className="rounded-lg border border-accent/35 bg-bg-elevated px-2.5 py-1 font-mono text-[11.5px] font-medium text-text-primary transition-colors hover:border-accent hover:text-accent"
                >
                  {r}
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-border-subtle bg-bg-elevated p-5 sm:p-6">
            <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
              <Layers className="h-3.5 w-3.5 text-accent" />
              <span>{copy.workspaceModeTitle}</span>
            </div>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-text-secondary">
              {copy.workspaceModeDesc}
            </p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {copy.workspaceModeRoutes.map((r) => {
                const href = r === "/reader/[id]" ? "/library" : r;
                return (
                  <Link
                    key={r}
                    href={href}
                    className="rounded-lg border border-border-subtle bg-bg-secondary px-2.5 py-1 font-mono text-[11.5px] font-medium text-text-secondary transition-colors hover:border-accent/50 hover:text-text-primary"
                  >
                    {r}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-10 flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-all cursor-pointer",
                category === cat
                  ? "border-accent bg-accent text-accent-foreground shadow-xs"
                  : "border-border-subtle bg-bg-elevated text-text-secondary hover:border-border-strong hover:text-text-primary"
              )}
            >
              {copy.filterLabels[cat]}
            </button>
          ))}
        </div>

        {/* Filterable Route Atlas Grid */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item, idx) => {
            const href = item.route === "/reader/[id]" ? "/library" : item.route;
            const spanFullLg =
              filtered.length % 3 === 1 && idx === filtered.length - 1;
            const spanFullMd =
              filtered.length % 2 === 1 && idx === filtered.length - 1;
            return (
              <article
                key={item.route}
                className={cn(
                  "group flex flex-col justify-between rounded-2xl border border-border-subtle bg-bg-elevated p-5 transition-all hover:-translate-y-0.5 hover:border-border-strong hover:shadow-md",
                  spanFullMd && "md:col-span-2 lg:col-span-1",
                  spanFullLg && "lg:col-span-3"
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-accent-soft px-2.5 py-1 font-mono text-[11.5px] font-semibold text-accent">
                      {item.route}
                    </span>
                    <span className="rounded-full border border-border-subtle bg-bg-secondary px-2 py-0.5 font-mono text-[10px] text-text-muted">
                      {item.modeBadge}
                    </span>
                  </div>

                  <h3 className="mt-3.5 text-[16px] font-semibold text-text-primary">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-text-secondary">
                    {item.summary}
                  </p>

                  <div className="mt-3.5 flex flex-wrap gap-1.5">
                    {item.highlights.map((h) => (
                      <span
                        key={h}
                        className="rounded-md border border-border-subtle bg-bg-secondary/75 px-2 py-0.5 text-[11px] text-text-muted"
                      >
                        {h}
                      </span>
                    ))}
                  </div>
                </div>

                <Link
                  href={href}
                  className="mt-5 inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent transition-colors hover:text-accent-hover"
                >
                  <span>{item.ctaLabel}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </article>
            );
          })}
        </div>

        {/* 5-Minute First-Run Checklist */}
        <div className="mt-14 rounded-2xl border border-border-strong/75 bg-bg-secondary/55 p-6 sm:p-8">
          <div className="max-w-2xl">
            <h3 className="text-xl font-semibold tracking-tight text-text-primary sm:text-2xl">
              {copy.firstRunTitle}
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-text-secondary">
              {copy.firstRunSubtitle}
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {copy.firstRunSteps.map((s, idx) => (
              <div
                key={s.step}
                className={cn(
                  "rounded-xl border border-border-subtle bg-bg-elevated p-4",
                  idx === copy.firstRunSteps.length - 1 &&
                    "sm:col-span-2 lg:col-span-1"
                )}
              >
                <div className="font-mono text-[11.5px] font-bold text-accent">
                  STEP {s.step}
                </div>
                <h4 className="mt-2 text-[13.5px] font-semibold text-text-primary">
                  {s.title}
                </h4>
                <p className="mt-1.5 text-[12px] leading-relaxed text-text-secondary">
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
