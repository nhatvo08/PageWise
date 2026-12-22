"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { BookMarked, Languages } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

export function AuthShell({ children }: { children: ReactNode }) {
  const { t, locale, setLocale } = useApp();
  return (
    <main className="flex min-h-dvh flex-col bg-bg-primary text-text-primary">
      <header className="flex items-center justify-between px-6 py-5 md:px-10">
        <Link href="/login" className="flex items-center gap-2.5 text-[17px] font-semibold tracking-tight">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <BookMarked className="h-4 w-4" />
          </div>
          PageWise
        </Link>
        <button
          type="button"
          onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
          aria-label={t("navSwitchLanguage")}
          className="flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
        >
          <Languages size={14} />
          {locale.toUpperCase()}
        </button>
      </header>
      <section className="mx-auto my-auto grid w-full max-w-[460px] items-center gap-14 px-5 pt-2 pb-12 lg:max-w-[980px] lg:grid-cols-2">
        <aside className="hidden lg:block">
          <svg aria-hidden="true" viewBox="0 0 420 248" className="w-full text-accent">
            <defs>
              <linearGradient id="sky" x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".28"/>
                <stop offset="1" stopColor="currentColor" stopOpacity="0"/>
              </linearGradient>
            </defs>
            <circle cx="210" cy="134" r="116" fill="url(#sky)"/>
            <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M44 194h332M75 207h270" opacity=".24"/>
              <path d="M83 124l127 35 127-35v66l-127 35-127-35Z" fill="var(--bg-elevated)"/>
              <path d="M97 112q68-8 113 47 45-55 113-47v67q-54-3-113 35-59-38-113-35Z" fill="var(--bg-secondary)"/>
              <path d="M210 158v56m0-55q-22-49-89-66v66q60 10 89 55 29-45 89-55V93q-67 17-89 66" fill="var(--accent-soft)"/>
              <path d="M137 116q30 10 51 32m-51-16q30 9 51 31m95-47q-30 10-51 32m51-16q-30 9-51 31" opacity=".55"/>
              <path d="M257 174v43l9-10 9 3v-44Z" fill="currentColor"/>
              <path d="M210 43q2 30 28 33-26 3-28 33-2-30-28-33 26-3 28-33Z" fill="currentColor"/>
              <path d="M140 56h16m-8-8v16m149-4h16m-8-8v16M59 99h12m-6-6v12m275-8h10m-5-5v10"/>
            </g>
          </svg>
          <p className="mt-8 text-center font-serif text-[34px] leading-tight tracking-tight text-balance">{t("authReadingTitle")}</p>
          <p className="mt-4 text-center text-sm leading-relaxed text-text-secondary text-balance">{t("authReadingBody")}</p>
        </aside>
        <div className="rounded-2xl border border-border-subtle bg-bg-elevated p-6 sm:p-8 shadow-xl shadow-black/5">
          {children}
        </div>
      </section>
    </main>
  );
}
