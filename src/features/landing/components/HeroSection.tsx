"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, Sparkles } from "lucide-react";
import type { Locale } from "@/lib/i18n/translations";
import type { LandingCopy } from "../data/landing-content";
import { HeroInteractivePreview } from "./HeroInteractivePreview";

interface HeroSectionProps {
  locale: Locale;
  copy: LandingCopy["hero"];
}

const SUPPORTED_FORMATS = [
  "PDF + OCR",
  "EPUB",
  "PPTX Original",
  "DOCX",
  "Markdown",
  "Web / JS",
  "YouTube",
  ".drawio",
  ".apkg",
  "pwkb-v1",
];

export function HeroSection({ locale, copy }: HeroSectionProps) {
  return (
    <section id="overview" className="relative scroll-mt-20 md:scroll-mt-28 xl:scroll-mt-20 overflow-hidden pt-12 pb-20 sm:pt-18 sm:pb-24">
      {/* Subtle Editorial Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage:
            "radial-gradient(70% 45% at 50% 0%, color-mix(in srgb, var(--accent) 18%, transparent), transparent 72%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.26]"
        style={{
          backgroundImage:
            "linear-gradient(to right, color-mix(in srgb, var(--border-strong) 45%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--border-strong) 45%, transparent) 1px, transparent 1px)",
          backgroundSize: "52px 52px",
          maskImage: "radial-gradient(ellipse 80% 55% at 50% 10%, black 15%, transparent 78%)",
          WebkitMaskImage: "radial-gradient(ellipse 80% 55% at 50% 10%, black 15%, transparent 78%)",
        }}
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
        {/* Eyebrow Pill */}
        <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent-soft/80 px-3.5 py-1.5 text-[12px] font-medium text-accent shadow-xs">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>{copy.badge}</span>
        </div>

        {/* Display Headline */}
        <h1 className="mx-auto mt-6 max-w-4xl text-balance text-4xl font-semibold tracking-tight text-text-primary sm:text-5xl lg:text-[58px] lg:leading-[1.09]">
          {copy.titleStart}
          <span
            className="italic font-medium text-accent"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {copy.titleEmphasis}
          </span>
          {copy.titleEnd}
        </h1>

        {/* Subheadline */}
        <p className="mx-auto mt-5 max-w-3xl text-[15.5px] leading-relaxed text-text-secondary sm:text-[17.5px]">
          {copy.subtitle}
        </p>

        {/* Primary & Secondary CTAs */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
          <Link
            href="/"
            className="group inline-flex h-12 items-center gap-2 rounded-full bg-accent px-6 text-[14.5px] font-semibold text-accent-foreground shadow-lg transition-all hover:bg-accent-hover hover:-translate-y-0.5 hover:shadow-xl"
          >
            <span>{copy.primaryCta}</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
          </Link>

          <a
            href="#handbook"
            className="inline-flex h-12 items-center gap-2 rounded-full border border-border-strong bg-bg-elevated px-6 text-[14.5px] font-medium text-text-primary transition-all hover:bg-bg-hover hover:-translate-y-0.5"
          >
            <BookOpen className="h-4 w-4 text-accent" />
            <span>{copy.secondaryCta}</span>
          </a>
        </div>

        {/* Trust Highlights */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[12.5px] text-text-muted">
          {copy.trustPoints.map((point) => (
            <span key={point} className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-success shrink-0" />
              <span>{point}</span>
            </span>
          ))}
        </div>

        {/* 6-Tab Interactive Workspace Studio */}
        <HeroInteractivePreview locale={locale} tabs={copy.previewTabs} />

        {/* Supported Formats & Open Standards Ribbon */}
        <div className="mt-9 flex flex-wrap items-center justify-center gap-2 text-[12px]">
          <span className="mr-1 font-medium text-text-muted">{copy.formatsLabel}</span>
          {SUPPORTED_FORMATS.map((fmt) => (
            <span
              key={fmt}
              className="rounded-lg border border-border-subtle bg-bg-elevated/85 px-2.5 py-1 font-mono text-[11px] font-medium text-text-secondary"
            >
              {fmt}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
