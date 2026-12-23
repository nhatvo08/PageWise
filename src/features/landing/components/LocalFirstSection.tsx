"use client";

import { useState } from "react";
import { Check, Copy, Cpu, Database, Lock, Terminal } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LandingCopy, QuickStartOsId } from "../data/landing-content";

interface LocalFirstSectionProps {
  copy: LandingCopy["architecture"];
}

const PILLAR_ICONS = [Database, Lock, Cpu] as const;

export function LocalFirstSection({ copy }: LocalFirstSectionProps) {
  const [osTab, setOsTab] = useState<QuickStartOsId>("windows");
  const [copied, setCopied] = useState(false);

  const activeTab =
    copy.quickstart.tabs.find((t) => t.id === osTab) ?? copy.quickstart.tabs[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeTab.command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  return (
    <section id="architecture" className="relative py-20 sm:py-28 scroll-mt-16">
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

        {/* 3 Architectural Pillars */}
        <div className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-3">
          {copy.pillars.map((pillar, idx) => {
            const Icon = PILLAR_ICONS[idx % PILLAR_ICONS.length];
            return (
              <div
                key={pillar.title}
                className="flex flex-col justify-between rounded-3xl border border-border-subtle bg-bg-elevated p-6 sm:p-7 transition-colors hover:border-border-strong"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full border border-border-subtle bg-bg-secondary px-2.5 py-1 font-mono text-[10.5px] text-text-secondary">
                      {pillar.metric}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold text-text-primary">
                    {pillar.title}
                  </h3>
                  <p className="mt-2.5 text-[14px] leading-relaxed text-text-secondary">
                    {pillar.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Split: Multi-Provider Matrix + Quickstart Terminal */}
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* AI Providers */}
          <div className="lg:col-span-6 rounded-3xl border border-border-subtle bg-bg-elevated p-6 sm:p-8">
            <h3 className="text-xl font-semibold text-text-primary">
              {copy.providersTitle}
            </h3>
            <p className="mt-1.5 text-[14px] text-text-secondary">
              {copy.providersSubtitle}
            </p>
            <div className="mt-5 divide-y divide-border-subtle rounded-2xl border border-border-subtle bg-bg-primary/70">
              {copy.providers.map((provider) => (
                <div
                  key={provider.name}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-text-primary">
                      {provider.name}
                    </div>
                    <div className="text-[12px] text-text-muted">{provider.role}</div>
                  </div>
                  <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 font-mono text-[10.5px] font-medium text-accent">
                    {provider.badge}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Quick-Start Terminal */}
          <div className="lg:col-span-6 flex flex-col justify-between rounded-3xl border border-border-strong/75 bg-bg-elevated p-6 sm:p-8">
            <div>
              <div className="inline-flex items-center gap-2 text-accent font-mono text-[12px] font-medium">
                <Terminal className="h-4 w-4" />
                <span>Zero-config local run</span>
              </div>
              <h3 className="mt-2 text-xl font-semibold text-text-primary">
                {copy.quickstart.title}
              </h3>
              <p className="mt-1.5 text-[14px] text-text-secondary">
                {copy.quickstart.subtitle}
              </p>

              {/* OS Tabs */}
              <div className="mt-5 inline-flex rounded-xl border border-border-subtle bg-bg-secondary p-1">
                {copy.quickstart.tabs.map((tab) => {
                  const active = tab.id === osTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setOsTab(tab.id);
                        setCopied(false);
                      }}
                      className={cn(
                        "rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-all cursor-pointer",
                        active
                          ? "bg-bg-elevated text-text-primary shadow-xs"
                          : "text-text-muted hover:text-text-primary"
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Command Box */}
              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-border-strong bg-bg-primary px-4 py-4 font-mono text-[14px]">
                <div className="flex items-center gap-2.5 overflow-x-auto">
                  <span className="select-none text-accent">$</span>
                  <code className="text-text-primary">{activeTab.command}</code>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-[11.5px] font-sans font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-success" />
                      <span className="text-success">{copy.quickstart.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{copy.quickstart.copy}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <p className="mt-4 text-[13px] leading-relaxed text-text-muted">
              {activeTab.note}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
