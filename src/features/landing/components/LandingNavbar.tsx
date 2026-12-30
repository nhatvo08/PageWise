"use client";

import { useEffect, useState } from "react";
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
  const [progress, setProgress] = useState(0);
  const [activeId, setActiveId] = useState(copy.chapters[0]?.id ?? "overview");

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const total = Math.max(1, doc.scrollHeight - window.innerHeight);
      setProgress(Math.min(100, Math.max(0, (window.scrollY / total) * 100)));

      const offset = 150;
      const atBottom =
        window.innerHeight + window.scrollY >= doc.scrollHeight - 24;
      let current = copy.chapters[0]?.id ?? "overview";
      if (atBottom && copy.chapters.length > 0) {
        current = copy.chapters[copy.chapters.length - 1].id;
      } else {
        for (const ch of copy.chapters) {
          const el = document.getElementById(ch.id);
          if (el && el.getBoundingClientRect().top <= offset) {
            current = ch.id;
          }
        }
      }
      setActiveId(current);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [copy.chapters]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    const mq = window.matchMedia("(min-width: 768px)");
    const onMediaChange = () => {
      if (mq.matches) setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    mq.addEventListener("change", onMediaChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      mq.removeEventListener("change", onMediaChange);
    };
  }, [mobileOpen]);

  return (
    <>
      {/* Reading Progress Bar */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 z-[70] h-[2.5px] bg-accent transition-[width] duration-75"
        style={{ width: `${progress}%` }}
      />

      <header className="sticky top-0 z-50 border-b border-border-subtle/85 bg-bg-primary/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            href="/landing"
            className="group flex shrink-0 items-center gap-2.5 rounded-lg py-1"
          >
            <PageWiseMark className="h-8 w-8 rounded-xl shadow-sm transition-transform duration-200 group-hover:scale-105" />
            <span className="font-sans text-[16px] font-semibold tracking-tight text-text-primary">
              PageWise
            </span>
          </Link>

          {/* Desktop Primary Chapter Nav (Scroll-Spy) */}
          <nav aria-label="Handbook sections" className="hidden xl:flex items-center gap-0.5">
            {copy.chapters.map((item) => {
              const isActive = activeId === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-all",
                    isActive
                      ? "bg-accent-soft text-accent font-semibold"
                      : "text-text-secondary hover:bg-bg-hover/70 hover:text-text-primary"
                  )}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Right Utility Controls + CTA */}
          <div className="hidden md:flex shrink-0 items-center gap-2">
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
                      "flex h-7 w-7 items-center justify-center rounded-full transition-all cursor-pointer focus-visible:outline-offset-0",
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

            <button
              type="button"
              onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
              aria-label={copy.langToggleAria}
              className="flex h-8 items-center gap-1.5 rounded-full border border-border-subtle bg-bg-secondary/90 px-3 text-[12px] font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary cursor-pointer"
            >
              <Languages className="h-3.5 w-3.5 text-text-muted" />
              <span className="font-mono uppercase">{locale}</span>
            </button>

            <Link
              href="/"
              className="group inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-foreground shadow-sm transition-all hover:bg-accent-hover hover:shadow-md"
            >
              <span>{copy.openWorkspace}</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
            </Link>
          </div>

          {/* Mobile Controls */}
          <div className="flex md:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
              aria-label={copy.langToggleAria}
              className="flex h-8 items-center gap-1 rounded-full border border-border-subtle bg-bg-secondary px-2.5 text-[11px] font-mono font-medium uppercase text-text-secondary cursor-pointer"
            >
              {locale}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle bg-bg-elevated text-text-primary cursor-pointer"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Tablet/Medium Scroll-Spy Handbook Ribbon */}
        <div className="hidden md:block xl:hidden border-t border-border-subtle/70 bg-bg-secondary/50">
          <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-6 py-2">
            {copy.chapters.map((item) => {
              const isActive = activeId === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className={cn(
                    "shrink-0 rounded-full px-3 py-1 text-[12px] font-medium transition-colors",
                    isActive
                      ? "bg-accent-soft text-accent font-semibold"
                      : "text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                  )}
                >
                  {item.label}
                </a>
              );
            })}
          </div>
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-border-subtle bg-bg-elevated px-4 py-4 shadow-lg">
            <nav aria-label="Mobile handbook sections" className="grid grid-cols-2 gap-1.5">
              {copy.chapters.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                    activeId === item.id
                      ? "bg-accent-soft text-accent font-semibold"
                      : "text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                  )}
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-4">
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
                      aria-label={label}
                      aria-pressed={active}
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-full cursor-pointer focus-visible:outline-offset-0",
                        active ? "bg-bg-elevated text-accent shadow-sm" : "text-text-muted"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>

              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-foreground"
              >
                <span>{copy.openWorkspace}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}
      </header>
    </>
  );
}
