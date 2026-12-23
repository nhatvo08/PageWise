import Link from "next/link";
import { ArrowRight, Settings, Sparkles } from "lucide-react";
import type { LandingCopy } from "../data/landing-content";
import { PageWiseMark } from "./PageWiseMark";

interface LandingCtaFooterProps {
  copy: LandingCopy["ctaFooter"];
}

export function LandingCtaFooter({ copy }: LandingCtaFooterProps) {
  return (
    <footer className="relative pt-20 pb-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Closing Spotlight CTA Banner */}
        <div className="relative overflow-hidden rounded-[32px] border border-border-strong/80 bg-bg-elevated px-6 py-14 sm:px-12 sm:py-20 text-center shadow-2xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(60% 80% at 50% 0%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 72%), radial-gradient(45% 60% at 85% 100%, rgba(52, 211, 153, 0.14), transparent 70%)",
            }}
          />

          <div className="relative z-10 mx-auto max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/35 bg-accent-soft px-3.5 py-1 text-[12px] font-medium text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              {copy.badge}
            </span>

            <h2
              className="mt-5 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl lg:text-[44px] lg:leading-[1.12]"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {copy.title}
            </h2>

            <p className="mt-4 text-[15.5px] leading-relaxed text-text-secondary">
              {copy.subtitle}
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                href="/"
                className="group inline-flex h-12 items-center gap-2 rounded-full bg-accent px-6 text-[14.5px] font-semibold text-accent-foreground shadow-lg transition-all hover:bg-accent-hover hover:-translate-y-0.5"
              >
                <span>{copy.primaryCta}</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </Link>

              <Link
                href="/settings"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-border-strong bg-bg-primary/80 px-6 text-[14.5px] font-medium text-text-primary transition-all hover:bg-bg-hover hover:-translate-y-0.5"
              >
                <Settings className="h-4 w-4 text-text-muted" />
                <span>{copy.secondaryCta}</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Footer Meta & Quick Links */}
        <div className="mt-14 border-t border-border-subtle pt-10 flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Link href="/landing" className="inline-flex items-center gap-2.5">
              <PageWiseMark className="h-8 w-8 rounded-xl" />
              <span className="text-[16px] font-semibold tracking-tight text-text-primary">
                PageWise
              </span>
            </Link>
            <p className="mt-3 text-[13.5px] leading-relaxed text-text-secondary">
              {copy.tagline}
            </p>
            <p className="mt-3 font-mono text-[11px] text-text-muted">
              {copy.stackNote}
            </p>
          </div>

          <div>
            <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              {copy.quickLinksTitle}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[13.5px]">
              {copy.quickLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-text-secondary transition-colors hover:text-accent"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
