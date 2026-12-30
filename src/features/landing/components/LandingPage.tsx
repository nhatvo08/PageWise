"use client";

import { useEffect } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { LANDING_COPY } from "../data/landing-content";
import { LandingNavbar } from "./LandingNavbar";
import { HeroSection } from "./HeroSection";
import { AppMapSection } from "./AppMapSection";
import { FivePillarsSection } from "./FivePillarsSection";
import { HandbookSection } from "./HandbookSection";
import { CommandReferenceSection } from "./CommandReferenceSection";
import { QuickstartArchSection } from "./QuickstartArchSection";
import { UseCasesAndFaqSection } from "./UseCasesAndFaqSection";
import { LandingCtaFooter } from "./LandingCtaFooter";

const LANDING_TITLES = {
  vi: "PageWise — Hướng dẫn chi tiết & Không gian học tập chủ động 5 Trụ cột",
  en: "PageWise — 20-Year Local-First AI Learning Workspace & Interactive Handbook",
} as const;

export function LandingPage() {
  const { locale } = useApp();
  const copy = LANDING_COPY[locale] ?? LANDING_COPY.vi;

  useEffect(() => {
    document.title = LANDING_TITLES[locale] ?? LANDING_TITLES.vi;
  }, [locale]);

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary selection:bg-accent-soft selection:text-text-primary">
      <LandingNavbar copy={copy.nav} />
      <main>
        <HeroSection locale={locale} copy={copy.hero} />
        <AppMapSection copy={copy.appMap} />
        <FivePillarsSection copy={copy.pillars} />
        <HandbookSection copy={copy.handbook} />
        <CommandReferenceSection copy={copy.commands} />
        <QuickstartArchSection copy={copy.quickstart} />
        <UseCasesAndFaqSection copy={copy.useCases} />
      </main>
      <LandingCtaFooter copy={copy.ctaFooter} />
    </div>
  );
}
