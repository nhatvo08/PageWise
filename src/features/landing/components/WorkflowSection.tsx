"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LandingCopy } from "../data/landing-content";

interface WorkflowSectionProps {
  copy: LandingCopy["workflow"];
}

export function WorkflowSection({ copy }: WorkflowSectionProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = copy.steps[activeIndex] ?? copy.steps[0];

  return (
    <section
      id="workflow"
      className="relative border-y border-border-subtle bg-bg-secondary/45 py-20 sm:py-28 scroll-mt-16"
    >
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

        <div className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Interactive Step Rail */}
          <div className="lg:col-span-5 space-y-2.5">
            {copy.steps.map((step, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={step.number}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-current={active ? "step" : undefined}
                  className={cn(
                    "group flex w-full items-start gap-4 rounded-2xl border p-4 sm:p-5 text-left transition-all cursor-pointer",
                    active
                      ? "border-accent/55 bg-bg-elevated shadow-md ring-1 ring-accent/20"
                      : "border-border-subtle bg-bg-elevated/55 hover:border-border-strong hover:bg-bg-elevated"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-[13px] font-semibold transition-colors",
                      active
                        ? "bg-accent text-accent-foreground"
                        : "bg-bg-secondary text-text-muted group-hover:text-text-primary"
                    )}
                  >
                    {step.number}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={cn(
                        "text-[15px] font-semibold transition-colors",
                        active ? "text-text-primary" : "text-text-secondary group-hover:text-text-primary"
                      )}
                    >
                      {step.shortTitle}
                    </div>
                    <div className="mt-1 line-clamp-2 text-[13px] leading-snug text-text-muted">
                      {step.title}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Step Detail Stage */}
          <div className="lg:col-span-7 rounded-3xl border border-border-strong/75 bg-bg-elevated p-6 sm:p-9 shadow-xl">
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 font-mono text-[11.5px] font-semibold text-accent">
                STEP {current.number} · {current.shortTitle}
              </span>
              <div className="flex items-center gap-1.5">
                {copy.steps.map((s, idx) => (
                  <button
                    key={s.number}
                    type="button"
                    aria-label={s.shortTitle}
                    onClick={() => setActiveIndex(idx)}
                    className={cn(
                      "h-1.5 rounded-full transition-all cursor-pointer",
                      idx === activeIndex ? "w-7 bg-accent" : "w-2 bg-border-strong hover:bg-text-muted"
                    )}
                  />
                ))}
              </div>
            </div>

            <h3
              className="mt-6 text-2xl sm:text-3xl font-semibold tracking-tight text-text-primary leading-snug"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {current.title}
            </h3>

            <p className="mt-4 text-[15px] leading-relaxed text-text-secondary">
              {current.desc}
            </p>

            <ul className="mt-6 space-y-3 border-t border-border-subtle pt-6">
              {current.highlights.map((item) => (
                <li key={item} className="flex items-start gap-3 text-[14px] text-text-primary">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                    <Check className="h-3 w-3" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex items-center justify-between border-t border-border-subtle pt-6">
              <span className="font-mono text-[11.5px] text-text-muted">
                {current.routeHref}
              </span>
              <Link
                href={current.routeHref}
                className="group inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-[13.5px] font-semibold text-accent-foreground shadow-sm transition-all hover:bg-accent-hover"
              >
                <span>{current.routeLabel}</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
