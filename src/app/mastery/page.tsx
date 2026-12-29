"use client";

import { useState } from "react";
import { Activity, BookMarked, Brain, FlaskConical, Scale } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ConceptMasteryView, LearnerDiagnosticsView } from "@/features/concepts";
import { EfficacyLabView } from "@/features/efficacy";
import { EpistemicPartnerView } from "@/features/epistemic";
import { MemoryWorkspaceView } from "@/features/memory";

type PageTab = "mastery" | "diagnostics" | "memory" | "epistemic" | "efficacy";

export default function MasteryPage() {
  const { t } = useApp();
  const [activeTab, setActiveTab] = useState<PageTab>("mastery");

  const tabs: Array<{ id: PageTab; label: string; icon: typeof Brain }> = [
    { id: "mastery", label: t("memTabMastery"), icon: Brain },
    { id: "diagnostics", label: t("diagTabLabel"), icon: Activity },
    { id: "memory", label: t("memTabPersonal"), icon: BookMarked },
    { id: "epistemic", label: t("epiTabLabel"), icon: Scale },
    { id: "efficacy", label: t("effTabLabel"), icon: FlaskConical },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <div className="border-b border-border bg-bg-primary/90">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-2 px-5 py-2.5 sm:px-8">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === id
                  ? "bg-accent text-accent-foreground font-semibold"
                  : "text-text-secondary hover:bg-bg-secondary"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {activeTab === "mastery" ? (
        <ConceptMasteryView />
      ) : activeTab === "diagnostics" ? (
        <LearnerDiagnosticsView />
      ) : activeTab === "memory" ? (
        <MemoryWorkspaceView />
      ) : activeTab === "epistemic" ? (
        <EpistemicPartnerView />
      ) : (
        <EfficacyLabView />
      )}
    </div>
  );
}
