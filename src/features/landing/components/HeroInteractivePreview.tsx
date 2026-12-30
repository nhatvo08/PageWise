"use client";

import { useState } from "react";
import {
  BookOpen,
  Brain,
  FileSpreadsheet,
  GraduationCap,
  Network,
  TerminalSquare,
} from "lucide-react";
import type { Locale } from "@/lib/i18n/translations";
import { cn } from "@/lib/utils";
import type { LandingCopy, PreviewTabId } from "../data/landing-content";
import { ReaderStudioPanel, StudyFsrsPanel } from "./HeroReaderStudyPanels";
import { MasteryPillarsPanel, SandboxIdePanel } from "./HeroMasterySandboxPanels";
import { ArtifactStudioPanel, NotesCanvasPanel } from "./HeroArtifactsNotesPanels";

interface HeroInteractivePreviewProps {
  locale: Locale;
  tabs: LandingCopy["hero"]["previewTabs"];
}

const TAB_ICONS: Record<PreviewTabId, typeof BookOpen> = {
  studio: BookOpen,
  study: GraduationCap,
  mastery: Brain,
  artifacts: FileSpreadsheet,
  sandbox: TerminalSquare,
  notes: Network,
};

export function HeroInteractivePreview({ locale, tabs }: HeroInteractivePreviewProps) {
  const [activeTab, setActiveTab] = useState<PreviewTabId>("studio");

  return (
    <div className="relative mx-auto mt-12 w-full max-w-6xl text-left">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-6 -top-6 h-40 rounded-full opacity-45 blur-3xl"
        style={{
          background:
            "radial-gradient(60% 80% at 50% 25%, color-mix(in srgb, var(--accent) 34%, transparent), transparent 72%)",
        }}
      />

      <div className="relative overflow-hidden rounded-2xl border border-border-strong/80 bg-bg-elevated shadow-[0_24px_70px_-24px_rgba(0,0,0,0.45)]">
        {/* Window Titlebar */}
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-bg-secondary/95 px-4 py-2.5">
          <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-danger/75" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-success/75" />
          </div>

          <span className="min-w-0 truncate font-mono text-[11px] font-medium text-text-muted">
            {locale === "vi"
              ? "PageWise Studio · Mô phỏng tương tác 6 phân hệ"
              : "PageWise Studio · Interactive 6-Module Preview"}
          </span>

          <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-text-muted">
            <span className="h-2 w-2 rounded-full bg-success" />
            <span className="hidden sm:inline">data/pagewise.db</span>
          </div>
        </div>

        {/* Clean Responsive 6-Tab Dock (zero horizontal clipping on tablet/mobile) */}
        <div className="border-b border-border-subtle bg-bg-secondary/50 px-3 py-2">
          <div
            role="tablist"
            aria-label={locale === "vi" ? "Mô phỏng phân hệ PageWise" : "PageWise module previews"}
            className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:flex xl:items-center xl:justify-center xl:gap-1"
          >
            {tabs.map((tab) => {
              const Icon = TAB_ICONS[tab.id];
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`landing-preview-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`landing-preview-panel-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "inline-flex min-w-0 items-center justify-center xl:justify-start gap-1 sm:gap-1.5 rounded-lg px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-[12px] font-medium transition-all cursor-pointer focus-visible:outline-offset-0",
                    active
                      ? "bg-bg-elevated text-text-primary shadow-xs ring-1 ring-accent/45"
                      : "text-text-muted hover:bg-bg-hover/60 hover:text-text-primary"
                  )}
                >
                  <Icon className={cn("h-3.5 w-3.5 shrink-0", active ? "text-accent" : "text-text-muted")} />
                  <span className="truncate">{tab.label}</span>
                  <span
                    className={cn(
                      "hidden shrink-0 rounded px-1.5 py-0.5 font-mono text-[9.5px]",
                      active && "xl:inline bg-accent-soft text-accent"
                    )}
                  >
                    {tab.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Interactive Panel */}
        <div
          id={`landing-preview-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`landing-preview-tab-${activeTab}`}
          className="min-h-[370px] bg-bg-primary/45 p-4 sm:p-6"
        >
          {activeTab === "studio" && <ReaderStudioPanel locale={locale} />}
          {activeTab === "study" && <StudyFsrsPanel locale={locale} />}
          {activeTab === "mastery" && <MasteryPillarsPanel locale={locale} />}
          {activeTab === "artifacts" && <ArtifactStudioPanel locale={locale} />}
          {activeTab === "sandbox" && <SandboxIdePanel locale={locale} />}
          {activeTab === "notes" && <NotesCanvasPanel locale={locale} />}
        </div>
      </div>
    </div>
  );
}
