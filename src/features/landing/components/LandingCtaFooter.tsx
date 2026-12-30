"use client";

import Link from "next/link";
import { ArrowRight, Settings2, Sparkles } from "lucide-react";
import type { LandingCopy } from "../data/landing-content";
import { PageWiseMark } from "./PageWiseMark";

interface LandingCtaFooterProps {
  copy: LandingCopy["ctaFooter"];
}

export function LandingCtaFooter({ copy }: LandingCtaFooterProps) {
  return (
    <>
      {/* Final Editorial CTA Banner */}
      <section className="py-16 sm:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-border-strong bg-bg-elevated px-6 py-12 text-center shadow-lg sm:px-12 sm:py-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-0 opacity-60"
              style={{
                background:
                  "radial-gradient(65% 75% at 50% 0%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 72%)",
              }}
            />

            <div className="relative z-10">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-accent/35 bg-accent-soft px-3.5 py-1 text-[12px] font-medium text-accent">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{copy.badge}</span>
              </div>

              <h2 className="mx-auto mt-5 max-w-2xl text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
                {copy.title}
              </h2>

              <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-text-secondary">
                {copy.subtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
                <Link
                  href="/"
                  className="group inline-flex h-12 items-center gap-2 rounded-full bg-accent px-6 text-[14.5px] font-semibold text-accent-foreground shadow-md transition-all hover:bg-accent-hover hover:-translate-y-0.5"
                >
                  <span>{copy.primaryCta}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>

                <Link
                  href="/settings"
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-border-strong bg-bg-secondary px-6 text-[14.5px] font-medium text-text-primary transition-all hover:bg-bg-hover hover:-translate-y-0.5"
                >
                  <Settings2 className="h-4 w-4 text-accent" />
                  <span>{copy.secondaryCta}</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Synchronized Footer */}
      <footer className="border-t border-border-subtle bg-bg-secondary/50 py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12 md:items-start">
            <div className="md:col-span-5">
              <Link href="/landing" className="inline-flex items-center gap-2.5">
                <PageWiseMark className="h-8 w-8 rounded-xl shadow-sm" />
                <span className="text-[16px] font-semibold tracking-tight text-text-primary">
                  PageWise
                </span>
              </Link>
              <p className="mt-3 max-w-md text-[13.5px] leading-relaxed text-text-secondary">
                {copy.tagline}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-[11px] text-text-muted">
                {copy.stackNote.split(" · ").map((token, idx) => (
                  <span key={token} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <span>{token}</span>
                  </span>
                ))}
              </div>
            </div>

            <div className="md:col-span-7">
              <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                {copy.quickLinksTitle}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {copy.quickLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="rounded-lg border border-border-subtle bg-bg-elevated px-3 py-1.5 text-[12.5px] font-medium text-text-secondary transition-colors hover:border-accent/50 hover:text-text-primary"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
