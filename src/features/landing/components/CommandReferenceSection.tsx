"use client";

import { useMemo, useState } from "react";
import { Command, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CommandCategoryId, LandingCopy } from "../data/landing-content";

interface CommandReferenceSectionProps {
  copy: LandingCopy["commands"];
}

const CATEGORIES: CommandCategoryId[] = [
  "all",
  "chat",
  "courses",
  "epistemic",
  "fts",
  "shortcuts",
];

export function CommandReferenceSection({ copy }: CommandReferenceSectionProps) {
  const [category, setCategory] = useState<CommandCategoryId>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return copy.items.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.syntax.toLowerCase().includes(q) ||
        item.scope.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q)
      );
    });
  }, [category, copy.items, query]);

  return (
    <section
      id="commands"
      className="scroll-mt-20 md:scroll-mt-28 xl:scroll-mt-20 border-t border-border-subtle/80 bg-bg-secondary/35 py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold uppercase tracking-widest text-accent">
              <Command className="h-3.5 w-3.5" />
              <span>{copy.eyebrow}</span>
            </div>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
              {copy.title}
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-text-secondary">
              {copy.subtitle}
            </p>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={copy.searchPlaceholder}
              aria-label={copy.searchPlaceholder}
              className="h-10 w-full rounded-full border border-border-strong bg-bg-elevated pr-4 pl-10 text-[13px] text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="mt-7 flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer",
                category === cat
                  ? "border-accent bg-accent text-accent-foreground"
                  : "border-border-subtle bg-bg-elevated text-text-secondary hover:border-border-strong hover:text-text-primary"
              )}
            >
              {copy.filterLabels[cat]}
            </button>
          ))}
        </div>

        {/* Command Cards Grid */}
        {filtered.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-border-subtle bg-bg-elevated p-8 text-center text-[13.5px] text-text-muted">
            {copy.emptyText}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item, idx) => {
              const spanFullLg =
                filtered.length % 3 === 1 && idx === filtered.length - 1;
              const spanFullMd =
                filtered.length % 2 === 1 && idx === filtered.length - 1;
              return (
                <div
                  key={`${item.category}-${item.syntax}`}
                  className={cn(
                    "flex flex-col justify-between rounded-xl border border-border-subtle bg-bg-elevated p-4 transition-colors hover:border-accent/45",
                    spanFullMd && "md:col-span-2 lg:col-span-1",
                    spanFullLg && "lg:col-span-3"
                  )}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <code className="rounded-lg bg-accent-soft px-2.5 py-1 font-mono text-[12px] font-semibold text-accent break-all sm:break-normal">
                        {item.syntax}
                      </code>
                      <span className="shrink-0 font-mono text-[10.5px] text-text-muted">
                        {item.scope}
                      </span>
                    </div>
                    <p className="mt-3 text-[13px] leading-relaxed text-text-secondary">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
