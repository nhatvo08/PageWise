"use client";

import { GraduationCap, Plus } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { LEARNER_INSTRUCTION_CHIPS } from "../catalog";
import type { SaveIndicatorState } from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";

interface LearnerProfileSectionProps {
  learnerLevel: "beginner" | "intermediate" | "advanced";
  explanationStyle: "concise" | "balanced" | "academic";
  preserveEnglishTerms: boolean;
  customStudyInstructions: string;
  saveStatus: SaveIndicatorState;
  onLevelChange: (v: "beginner" | "intermediate" | "advanced") => void;
  onStyleChange: (v: "concise" | "balanced" | "academic") => void;
  onPreserveTermsChange: (v: boolean) => void;
  onInstructionsChange: (v: string) => void;
}

export function LearnerProfileSection({
  learnerLevel,
  explanationStyle,
  preserveEnglishTerms,
  customStudyInstructions,
  saveStatus,
  onLevelChange,
  onStyleChange,
  onPreserveTermsChange,
  onInstructionsChange,
}: LearnerProfileSectionProps) {
  const { t, locale } = useApp();

  const levels = [
    {
      key: "beginner" as const,
      label: t("levelBeginner"),
      desc: t("levelBeginnerDesc"),
    },
    {
      key: "intermediate" as const,
      label: t("levelIntermediate"),
      desc: t("levelIntermediateDesc"),
    },
    {
      key: "advanced" as const,
      label: t("levelAdvanced"),
      desc: t("levelAdvancedDesc"),
    },
  ];

  const styles = [
    {
      key: "concise" as const,
      label: t("styleConcise"),
      desc: t("styleConciseDesc"),
    },
    {
      key: "balanced" as const,
      label: t("styleBalanced"),
      desc: t("styleBalancedDesc"),
    },
    {
      key: "academic" as const,
      label: t("styleAcademic"),
      desc: t("styleAcademicDesc"),
    },
  ];

  const appendChip = (snippet: string) => {
    const trimmed = customStudyInstructions.trim();
    if (trimmed.includes(snippet)) return;
    const next = trimmed ? `${trimmed}\n- ${snippet}` : `- ${snippet}`;
    onInstructionsChange(next.slice(0, 1200));
  };

  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-6"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <GraduationCap
            className="h-5 w-5 mt-0.5 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <div>
            <h2 className="text-base font-semibold">
              {t("learnerProfileTitle")}
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
              {t("learnerProfileSubtitle")}
            </p>
          </div>
        </div>
        <SaveStatusBadge status={saveStatus} />
      </div>

      {/* Knowledge Level */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold">
          {t("learnerLevelLabel")}
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {levels.map((item) => {
            const active = learnerLevel === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onLevelChange(item.key)}
                className="text-left rounded-xl border p-3.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-primary)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <div
                  className="text-xs font-semibold"
                  style={{
                    color: active ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  {item.label}
                </div>
                <p
                  className="mt-1 text-[11px] leading-snug"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {item.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Explanation Style */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold">
          {t("explanationStyleLabel")}
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {styles.map((item) => {
            const active = explanationStyle === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onStyleChange(item.key)}
                className="text-left rounded-xl border p-3.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-primary)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <div
                  className="text-xs font-semibold"
                  style={{
                    color: active ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  {item.label}
                </div>
                <p
                  className="mt-1 text-[11px] leading-snug"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {item.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Preserve English Terms */}
      <label
        className="flex items-start gap-3 rounded-xl border p-3.5 text-xs cursor-pointer"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <input
          type="checkbox"
          checked={preserveEnglishTerms}
          onChange={(e) => onPreserveTermsChange(e.target.checked)}
          className="mt-0.5 accent-[var(--accent)]"
        />
        <span className="font-medium" style={{ color: "var(--text-primary)" }}>
          {t("preserveEnglishTermsLabel")}
        </span>
      </label>

      {/* Custom Study Instructions */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-xs font-semibold">
            {t("customInstructionsLabel")}
          </label>
          <span className="text-[11px] font-mono" style={{ color: "var(--text-muted)" }}>
            {customStudyInstructions.length}/1200
          </span>
        </div>

        <textarea
          rows={4}
          maxLength={1200}
          value={customStudyInstructions}
          onChange={(e) => onInstructionsChange(e.target.value)}
          placeholder={t("customInstructionsPlaceholder")}
          className="w-full rounded-xl border px-3.5 py-2.5 text-xs outline-none leading-relaxed"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />

        <div className="space-y-1.5">
          <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
            {t("quickInstructionChipsLabel")}:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {LEARNER_INSTRUCTION_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() =>
                  appendChip(locale === "vi" ? chip.textVi : chip.textEn)
                }
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:opacity-80 transition-opacity"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <Plus className="h-3 w-3" />
                <span>{locale === "vi" ? chip.labelVi : chip.labelEn}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
