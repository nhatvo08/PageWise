"use client";

import { useApp } from "@/components/providers/AppProvider";
import { LANDING_COPY } from "../data/landing-content";
import { LandingNavbar } from "./LandingNavbar";
import { HeroSection } from "./HeroSection";
import { BentoFeaturesSection } from "./BentoFeaturesSection";
import { WorkflowSection } from "./WorkflowSection";
import { LocalFirstSection } from "./LocalFirstSection";
import { UseCasesAndFaqSection } from "./UseCasesAndFaqSection";
import { LandingCtaFooter } from "./LandingCtaFooter";

export function LandingPage() {
  const { locale } = useApp();
  const copy = LANDING_COPY[locale] ?? LANDING_COPY.vi;

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary selection:bg-accent-soft selection:text-text-primary scroll-smooth">
      <LandingNavbar copy={copy.nav} />
      <main>
        <HeroSection locale={locale} copy={copy.hero} />
        <BentoFeaturesSection copy={copy.bento} />
        <WorkflowSection copy={copy.workflow} />
        <LocalFirstSection copy={copy.architecture} />
        <UseCasesAndFaqSection copy={copy.useCases} />
      </main>
      <LandingCtaFooter copy={copy.ctaFooter} />
    </div>
  );
}
