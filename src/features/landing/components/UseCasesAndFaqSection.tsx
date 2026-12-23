"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookMarked, Check, ChevronDown, Code2, GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LandingCopy } from "../data/landing-content";

interface UseCasesAndFaqSectionProps {
  copy: LandingCopy["useCases"];
}

const PERSONA_ICONS = [GraduationCap, Code2, BookMarked] as const;

export function UseCasesAndFaqSection({ copy }: UseCasesAndFaqSectionProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <section
      id="use-cases"
      className="relative border-t border-border-subtle bg-bg-secondary/40 py-20 sm:py-28 scroll-mt-16"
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

        {/* Persona Cards */}
        <div className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {copy.personas.map((persona, idx) => {
            const Icon = PERSONA_ICONS[idx % PERSONA_ICONS.length];
            return (
              <article
                key={persona.role}
                className="flex flex-col justify-between rounded-3xl border border-border-subtle bg-bg-elevated p-6 sm:p-7 transition-all duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-lg"
              >
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-[12px] font-medium text-accent">
                    <Icon className="h-3.5 w-3.5" />
                    <span>{persona.role}</span>
                  </div>
                  <h3 className="mt-4 text-xl font-semibold tracking-tight text-text-primary">
                    {persona.headline}
                  </h3>
                  <p className="mt-2.5 text-[14px] leading-relaxed text-text-secondary">
                    {persona.desc}
                  </p>
                  <ul className="mt-5 space-y-2.5 border-t border-border-subtle pt-5">
                    {persona.bullets.map((bullet) => (
                      <li
                        key={bullet}
                        className="flex items-start gap-2.5 text-[13.5px] text-text-primary"
                      >
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={persona.ctaHref}
                  className="mt-6 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-accent transition-colors hover:text-accent-hover"
                >
                  <span>{persona.ctaLabel}</span>
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </article>
            );
          })}
        </div>

        {/* FAQ Accordion */}
        <div className="mx-auto mt-20 max-w-3xl">
          <h3 className="text-center text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">
            {copy.faqTitle}
          </h3>
          <div className="mt-8 space-y-3">
            {copy.faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border border-border-subtle bg-bg-elevated transition-colors hover:border-border-strong"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer"
                  >
                    <span className="text-[15px] font-semibold text-text-primary">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-text-muted transition-transform duration-200",
                        isOpen && "rotate-180 text-accent"
                      )}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-border-subtle px-5 py-4 text-[14px] leading-relaxed text-text-secondary">
                      {item.a}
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
