"use client";

import { useState } from "react";
import type { Locale } from "@/lib/i18n/translations";
import { cn } from "@/lib/utils";
import type { PreviewTabId } from "../data/landing-content";
import {
  ArtifactsPreviewPanel,
  StudioPreviewPanel,
} from "./HeroStudioArtifactsPanels";
import {
  FsrsPreviewPanel,
  NotesPreviewPanel,
} from "./HeroNotesFsrsPanels";

interface HeroInteractivePreviewProps {
  locale: Locale;
  tabs: { id: PreviewTabId; label: string; badge: string }[];
}

const PREVIEW_ROUTES: Record<PreviewTabId, string> = {
  studio: "reader/probability-ch4",
  artifacts: "chat?studio=open",
  notes: "notes?view=canvas",
  fsrs: "flashcards",
};

export function HeroInteractivePreview({ locale, tabs }: HeroInteractivePreviewProps) {
  const [activeTab, setActiveTab] = useState<PreviewTabId>("studio");
  const isVi = locale === "vi";

  return (
    <div className="relative mx-auto mt-12 max-w-5xl">
      {/* Ambient halo behind app window */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-6 -top-6 -bottom-8 rounded-[32px] opacity-65 blur-3xl"
        style={{
          background:
            "radial-gradient(60% 55% at 30% 15%, color-mix(in srgb, var(--accent) 26%, transparent), transparent 70%), radial-gradient(50% 45% at 78% 82%, rgba(52, 211, 153, 0.16), transparent 72%)",
        }}
      />

      {/* Tab Switcher Pill Bar */}
      <div className="relative z-10 mb-4 flex flex-wrap items-center justify-center gap-1.5">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-all cursor-pointer",
                active
                  ? "border-accent/50 bg-bg-elevated text-text-primary shadow-sm ring-1 ring-accent/25"
                  : "border-border-subtle bg-bg-secondary/75 text-text-secondary hover:border-border-strong hover:text-text-primary"
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                  active ? "bg-accent-soft text-accent" : "bg-bg-primary/70 text-text-muted"
                )}
              >
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Window Shell */}
      <div className="relative z-10 overflow-hidden rounded-2xl border border-border-strong/80 bg-bg-elevated shadow-2xl">
        {/* Window Top Chrome */}
        <div className="flex items-center justify-between border-b border-border-subtle bg-sidebar-bg/95 px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-danger/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/75" />
            <span className="h-2.5 w-2.5 rounded-full bg-success/75" />
          </div>
          <div className="flex items-center gap-2 rounded-md border border-border-subtle bg-bg-primary/75 px-3 py-1 font-mono text-[11px] text-text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            <span>localhost:3000/{PREVIEW_ROUTES[activeTab]}</span>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-medium text-accent">
            SQLite · Local
          </span>
        </div>

        {/* Active Interactive Panel */}
        <div className="min-h-[390px] bg-bg-primary/60">
          {activeTab === "studio" && <StudioPreviewPanel isVi={isVi} />}
          {activeTab === "artifacts" && <ArtifactsPreviewPanel isVi={isVi} />}
          {activeTab === "notes" && <NotesPreviewPanel isVi={isVi} />}
          {activeTab === "fsrs" && <FsrsPreviewPanel isVi={isVi} />}
        </div>
      </div>
    </div>
  );
}
