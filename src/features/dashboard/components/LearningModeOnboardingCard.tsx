"use client";

import { Brain, Check, Zap } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { LearningMode } from "@/contracts";

export function LearningModeOnboardingCard() {
  const {
    t,
    defaultLearningMode,
    setDefaultLearningMode,
    learningModeChosen,
  } = useApp();

  if (learningModeChosen) return null;

  const modes: Array<{
    id: LearningMode;
    icon: typeof Brain;
    title: string;
    desc: string;
    accentColor: string;
    softBg: string;
  }> = [
    {
      id: "deep_mastery",
      icon: Brain,
      title: t("learnModeDeep"),
      desc: t("learnModeDeepDesc"),
      accentColor: "var(--accent)",
      softBg: "var(--accent-soft)",
    },
    {
      id: "exam_cram",
      icon: Zap,
      title: t("learnModeCram"),
      desc: t("learnModeCramDesc"),
      accentColor: "#d97706",
      softBg: "rgba(217, 119, 6, 0.12)",
    },
  ];

  return (
    <section
      data-testid="learning-mode-onboarding"
      className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4"
    >
      <div className="space-y-1">
        <h2 className="text-[16px] font-semibold tracking-tight text-text-primary">
          {t("learnModeOnboardingTitle")}
        </h2>
        <p className="text-[12.5px] text-text-secondary">
          {t("learnModeOnboardingSubtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {modes.map((m) => {
          const Icon = m.icon;
          const active = defaultLearningMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              data-select-learning-mode={m.id}
              onClick={() => setDefaultLearningMode(m.id)}
              className="group flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all cursor-pointer hover:border-border-strong"
              style={{
                backgroundColor: active ? m.softBg : "var(--bg-primary)",
                borderColor: active ? m.accentColor : "var(--border-subtle)",
              }}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-lg"
                    style={{ backgroundColor: m.softBg, color: m.accentColor }}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-[13.5px] font-semibold text-text-primary">
                    {m.title}
                  </span>
                </div>
                {active && (
                  <span
                    className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{ backgroundColor: m.softBg, color: m.accentColor }}
                  >
                    <Check className="h-3 w-3" />
                    {t("learnModeSelected")}
                  </span>
                )}
              </div>
              <p className="text-[12px] leading-relaxed text-text-secondary">
                {m.desc}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
