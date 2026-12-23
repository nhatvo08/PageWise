"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpenText, Languages, Menu, Moon, Sun, X } from "lucide-react";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";
import { cn } from "@/lib/utils";
import type { LandingCopy } from "../data/landing-content";
import { PageWiseMark } from "./PageWiseMark";

interface LandingNavbarProps {
  copy: LandingCopy["nav"];
}

const THEME_OPTIONS: { id: ThemeMode; icon: typeof Moon; labelVi: string; labelEn: string }[] = [
  { id: "dark", icon: Moon, labelVi: "Tối", labelEn: "Dark" },
  { id: "light", icon: Sun, labelVi: "Sáng", labelEn: "Light" },
  { id: "sepia", icon: BookOpenText, labelVi: "Sepia", labelEn: "Sepia" },
];

export function LandingNavbar({ copy }: LandingNavbarProps) {
  const { theme, setTheme, locale, setLocale } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const links = [
    { href: "#features", label: copy.features },
    { href: "#workflow", label: copy.workflow },
    { href: "#architecture", label: copy.architecture },
    { href: "#use-cases", label: copy.useCases },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-border-subtle/80 bg-bg-primary/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link
          href="/landing"
          className="group flex items-center gap-2.5 focus-visible:outline-none"
        >
          <PageWiseMark className="h-8 w-8 rounded-xl shadow-sm transition-transform duration-200 group-hover:scale-105" />
          <div className="flex flex-col leading-none">
            <span className="font-sans text-[16px] font-semibold tracking-tight text-text-primary">
              PageWise
            </span>
            <span className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-text-muted">
              Local-First AI Study
            </span>
          </div>
        </Link>

        {/* Desktop Anchor Links */}
        <nav aria-label="Landing sections" className="hidden md:flex items-center gap-1">
          {links.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-lg px-3.5 py-2 text-[13.5px] font-medium text-text-secondary transition-colors hover:bg-bg-hover/70 hover:text-text-primary"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right Utility Controls + CTA */}
        <div className="hidden md:flex items-center gap-2">
          {/* Segmented Theme Switcher */}
          <div
            role="group"
            aria-label={copy.themeLabel}
            className="flex items-center rounded-full border border-border-subtle bg-bg-secondary/90 p-0.5"
          >
            {THEME_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.id;
              const label = locale === "vi" ? opt.labelVi : opt.labelEn;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  title={label}
                  aria-label={label}
                  aria-pressed={active}
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full transition-all cursor-pointer",
                    active
                      ? "bg-bg-elevated text-accent shadow-sm ring-1 ring-border-strong/60"
                      : "text-text-muted hover:text-text-primary"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>

          {/* Language Toggle */}
          <button
            type="button"
            onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
            aria-label={copy.langToggleAria}
            className="flex h-8 items-center gap-1.5 rounded-full border border-border-subtle bg-bg-secondary/90 px-3 text-[12px] font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary cursor-pointer"
          >
            <Languages className="h-3.5 w-3.5 text-text-muted" />
            <span className="font-mono uppercase">{locale}</span>
          </button>

          {/* Primary CTA */}
          <Link
            href="/"
            className="group inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-foreground shadow-sm transition-all hover:bg-accent-hover hover:shadow-md"
          >
            <span>{copy.openWorkspace}</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
          </Link>
        </div>

        {/* Mobile Menu Trigger */}
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
            aria-label={copy.langToggleAria}
            className="flex h-8 items-center gap-1 rounded-full border border-border-subtle bg-bg-secondary px-2.5 font-mono text-[11px] font-medium uppercase text-text-secondary"
          >
            {locale}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle bg-bg-elevated text-text-primary"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-border-subtle bg-bg-elevated/95 backdrop-blur-xl px-4 py-4 space-y-3">
          <div className="flex flex-col space-y-1">
            {links.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-text-secondary hover:bg-bg-hover hover:text-text-primary"
              >
                {item.label}
              </a>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-border-subtle pt-3">
            <span className="text-xs font-medium text-text-muted">{copy.themeLabel}</span>
            <div className="flex items-center gap-1 rounded-full border border-border-subtle bg-bg-secondary p-0.5">
              {THEME_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                const label = locale === "vi" ? opt.labelVi : opt.labelEn;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    className={cn(
                      "flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                      active
                        ? "bg-bg-elevated text-accent shadow-xs"
                        : "text-text-muted hover:text-text-primary"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground"
          >
            <span>{copy.openWorkspace}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </header>
  );
}
