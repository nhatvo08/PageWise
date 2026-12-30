"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronDown, HelpCircle, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LandingCopy } from "../data/landing-content";

interface UseCasesAndFaqSectionProps {
  copy: LandingCopy["useCases"];
}

export function UseCasesAndFaqSection({ copy }: UseCasesAndFaqSectionProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="scroll-mt-20 md:scroll-mt-28 xl:scroll-mt-20 border-t border-border-subtle/80 bg-bg-secondary/35 py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Personas Header */}
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold uppercase tracking-widest text-accent">
            <Users className="h-3.5 w-3.5" />
            <span>{copy.eyebrow}</span>
          </div>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
            {copy.title}
          </h2>
          <p className="mt-3.5 text-[15.5px] leading-relaxed text-text-secondary">
            {copy.subtitle}
          </p>
        </div>

        {/* 4 Personas Grid */}
        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
          {copy.personas.map((p) => (
            <article
              key={p.role}
              className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-bg-elevated p-6 transition-all hover:border-border-strong hover:shadow-md"
            >
              <div>
                <span className="inline-block rounded-full bg-accent-soft px-3 py-1 font-mono text-[11px] font-semibold text-accent">
                  {p.role}
                </span>
                <h3 className="mt-3.5 text-[18px] font-semibold tracking-tight text-text-primary">
                  {p.headline}
                </h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-text-secondary">
                  {p.desc}
                </p>

                <ul className="mt-4 space-y-2">
                  {p.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-[12.5px] text-text-secondary">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={p.ctaHref}
                className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent hover:text-accent-hover"
              >
                <span>{p.ctaLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </article>
          ))}
        </div>

        {/* FAQ & Troubleshooting Accordion */}
        <div className="mt-16 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold uppercase tracking-widest text-accent">
              <HelpCircle className="h-3.5 w-3.5" />
              <span>FAQ</span>
            </div>
            <h3 className="mt-3 text-2xl font-semibold tracking-tight text-text-primary">
              {copy.faqTitle}
            </h3>
            <p className="mt-2.5 text-[14px] leading-relaxed text-text-secondary">
              {copy.faqSubtitle}
            </p>
          </div>

          <div className="lg:col-span-8 space-y-3">
            {copy.faqs.map((faq, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div
                  key={faq.q}
                  className={cn(
                    "rounded-2xl border bg-bg-elevated transition-colors",
                    isOpen ? "border-accent/55" : "border-border-subtle"
                  )}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer"
                  >
                    <span className="text-[14.5px] font-semibold text-text-primary">
                      {faq.q}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-text-muted transition-transform duration-200",
                        isOpen && "rotate-180 text-accent"
                      )}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-border-subtle/75 px-5 py-4 text-[13.5px] leading-relaxed text-text-secondary">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
