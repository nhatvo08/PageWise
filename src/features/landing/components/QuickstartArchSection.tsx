"use client";

import { useState } from "react";
import { AlertTriangle, BookOpenText, Check, Copy, Cpu, Terminal } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LandingCopy, QuickStartOsId } from "../data/landing-content";

interface QuickstartArchSectionProps {
  copy: LandingCopy["quickstart"];
}

export function QuickstartArchSection({ copy }: QuickstartArchSectionProps) {
  const [osTab, setOsTab] = useState<QuickStartOsId>("windows");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const activeOs = copy.tabs.find((t) => t.id === osTab) ?? copy.tabs[0];

  const handleCopy = (key: string, text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <section id="quickstart" className="scroll-mt-20 md:scroll-mt-28 xl:scroll-mt-20 border-t border-border-subtle/80 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold uppercase tracking-widest text-accent">
            <Cpu className="h-3.5 w-3.5" />
            <span>{copy.eyebrow}</span>
          </div>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
            {copy.title}
          </h2>
          <p className="mt-3.5 text-[15.5px] leading-relaxed text-text-secondary">
            {copy.subtitle}
          </p>
        </div>

        {/* Live Project Scale Strip */}
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {copy.stats.map((st) => (
            <div
              key={st.label}
              className="rounded-xl border border-border-subtle bg-bg-elevated p-4 text-center"
            >
              <div className="font-mono text-2xl font-bold text-accent">{st.value}</div>
              <div className="mt-1 text-[12px] text-text-secondary">{st.label}</div>
            </div>
          ))}
        </div>

        {/* Multi-AI Providers Strip */}
        <div className="mt-8 rounded-2xl border border-border-subtle bg-bg-elevated p-6">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h3 className="text-[17px] font-semibold text-text-primary">
                {copy.providersTitle}
              </h3>
              <p className="mt-1 text-[13.5px] text-text-secondary">
                {copy.providersSubtitle}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {copy.providers.map((p) => (
              <div
                key={p.name}
                className="rounded-xl border border-border-subtle bg-bg-secondary/60 p-3.5"
              >
                <span className="inline-block rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-accent">
                  {p.badge}
                </span>
                <div className="mt-2 text-[14px] font-semibold text-text-primary">{p.name}</div>
                <div className="mt-1 text-[12px] text-text-muted">{p.role}</div>
              </div>
            ))}
          </div>
        </div>

        {/* 1-Click Quickstart + Safe Update + Extra Tools */}
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-2xl border border-border-strong/75 bg-bg-elevated p-6">
            <div className="flex items-center gap-2 text-[17px] font-semibold text-text-primary">
              <Terminal className="h-4 w-4 text-accent" />
              <h3>{copy.installTitle}</h3>
            </div>
            <p className="mt-1.5 text-[13.5px] text-text-secondary">{copy.installSubtitle}</p>

            {/* OS Tabs */}
            <div role="tablist" aria-label={copy.installTitle} className="mt-4 flex flex-wrap gap-1.5">
              {copy.tabs.map((tab) => (
                <button
                  key={tab.id}
                  id={`quickstart-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={osTab === tab.id}
                  aria-controls={`quickstart-panel-${tab.id}`}
                  onClick={() => setOsTab(tab.id)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer focus-visible:outline-offset-0",
                    osTab === tab.id
                      ? "border-accent bg-accent text-accent-foreground"
                      : "border-border-subtle bg-bg-secondary text-text-secondary hover:text-text-primary"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div
              id={`quickstart-panel-${activeOs.id}`}
              role="tabpanel"
              aria-labelledby={`quickstart-tab-${activeOs.id}`}
              className="mt-3.5 overflow-hidden rounded-xl border border-border-subtle bg-bg-primary"
            >
              <div className="flex items-center justify-between gap-2 border-b border-border-subtle/80 bg-bg-secondary/60 px-3.5 py-2">
                <span className="font-mono text-[11px] font-medium text-text-muted">
                  {activeOs.label}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy("install", activeOs.command)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border-strong bg-bg-elevated px-2.5 py-1 text-[11.5px] font-medium text-text-primary transition-colors hover:border-accent cursor-pointer"
                >
                  {copiedKey === "install" ? (
                    <Check className="h-3.5 w-3.5 text-success" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-text-muted" />
                  )}
                  <span>{copiedKey === "install" ? copy.copied : copy.copy}</span>
                </button>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed text-text-primary">
                {activeOs.command}
              </pre>
            </div>
            <p className="mt-2.5 text-[12.5px] text-text-secondary">{activeOs.note}</p>

            {/* Safe Update Block */}
            <div className="mt-6 border-t border-border-subtle pt-5">
              <div className="text-[13.5px] font-semibold text-text-primary">
                {copy.updateLabel}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-bg-primary px-3.5 py-2.5">
                <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-[12.5px] text-accent">
                  {copy.updateCommand}
                </pre>
                <button
                  type="button"
                  onClick={() => handleCopy("update", copy.updateCommand)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border-strong bg-bg-elevated px-2.5 py-1 text-[11.5px] font-medium text-text-primary transition-colors hover:border-accent cursor-pointer"
                >
                  {copiedKey === "update" ? (
                    <Check className="h-3.5 w-3.5 text-success" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-text-muted" />
                  )}
                  <span>{copiedKey === "update" ? copy.copied : copy.copy}</span>
                </button>
              </div>
              <p className="mt-2.5 flex items-start gap-2 text-[12px] leading-relaxed text-danger">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{copy.updateWarning}</span>
              </p>
            </div>
          </div>

          {/* Right Column: Extra Power Commands + PAGEWISE.md Callout */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="rounded-2xl border border-border-subtle bg-bg-elevated p-6">
              <h3 className="text-[16px] font-semibold text-text-primary">
                {copy.extraToolsLabel}
              </h3>
              <div className="mt-4 space-y-3">
                {copy.extraTools.map((tool, idx) => (
                  <div
                    key={tool.cmd}
                    className="rounded-xl border border-border-subtle bg-bg-secondary/60 p-3.5"
                  >
                    <div className="text-[12.5px] font-semibold text-text-primary">
                      {tool.label}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-3 rounded-lg bg-bg-primary px-3 py-2">
                      <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap py-0.5 font-mono text-[11.5px] text-accent">
                        {tool.cmd}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(`extra-${idx}`, tool.cmd)}
                        aria-label={`${copy.copy} ${tool.cmd}`}
                        className="shrink-0 rounded p-1 text-text-muted transition-colors hover:bg-bg-elevated hover:text-text-primary cursor-pointer"
                      >
                        {copiedKey === `extra-${idx}` ? (
                          <Check className="h-3.5 w-3.5 text-success" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    <p className="mt-1.5 text-[11.5px] text-text-muted">{tool.note}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-accent/35 bg-accent-soft/35 p-5">
              <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                <BookOpenText className="h-4 w-4" />
                <span>docs/PAGEWISE.md</span>
              </div>
              <h4 className="mt-2 text-[15px] font-semibold text-text-primary">
                {copy.handbookCalloutTitle}
              </h4>
              <p className="mt-1.5 text-[13px] leading-relaxed text-text-secondary">
                {copy.handbookCalloutDesc}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
