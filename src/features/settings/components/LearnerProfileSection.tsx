"use client";

import { CheckCircle2, GraduationCap } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface LearnerProfileSectionProps {
  learnerLevel: "beginner" | "intermediate" | "advanced";
  explanationStyle: "concise" | "balanced" | "academic";
  preserveEnglishTerms: boolean;
  customStudyInstructions: string;
  profileSaved: boolean;
  onLevelChange: (v: "beginner" | "intermediate" | "advanced") => void;
  onStyleChange: (v: "concise" | "balanced" | "academic") => void;
  onPreserveTermsChange: (v: boolean) => void;
  onInstructionsChange: (v: string) => void;
  onSave: () => void;
}

export function LearnerProfileSection({
  learnerLevel,
  explanationStyle,
  preserveEnglishTerms,
  customStudyInstructions,
  profileSaved,
  onLevelChange,
  onStyleChange,
  onPreserveTermsChange,
  onInstructionsChange,
  onSave,
}: LearnerProfileSectionProps) {
  const { t } = useApp();

  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2.5">
            <GraduationCap
              className="h-5 w-5"
              style={{ color: "var(--accent)" }}
            />
            <h2 className="text-base font-semibold">
              {t("learnerProfileTitle")}
            </h2>
          </div>
          <p className="mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>
            {t("learnerProfileSubtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={onSave}
          className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {profileSaved && <CheckCircle2 className="h-3.5 w-3.5" />}
          <span>{profileSaved ? t("saved") : t("save")}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div>
          <label className="block text-xs font-medium mb-2">
            {t("learnerLevelLabel")}
          </label>
          <div className="flex gap-2">
            {(
              [
                { key: "beginner", label: t("levelBeginner") },
                { key: "intermediate", label: t("levelIntermediate") },
                { key: "advanced", label: t("levelAdvanced") },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onLevelChange(item.key)}
                className="flex-1 rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    learnerLevel === item.key
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                  borderColor:
                    learnerLevel === item.key
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  color:
                    learnerLevel === item.key
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-2">
            {t("explanationStyleLabel")}
          </label>
          <div className="flex gap-2">
            {(
              [
                { key: "concise", label: t("styleConcise") },
                { key: "balanced", label: t("styleBalanced") },
                { key: "academic", label: t("styleAcademic") },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onStyleChange(item.key)}
                className="flex-1 rounded-lg border px-2 py-2 text-xs font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    explanationStyle === item.key
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                  borderColor:
                    explanationStyle === item.key
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  color:
                    explanationStyle === item.key
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <label className="flex items-center gap-2.5 text-xs cursor-pointer">
        <input
          type="checkbox"
          checked={preserveEnglishTerms}
          onChange={(e) => onPreserveTermsChange(e.target.checked)}
          className="accent-[var(--accent)]"
        />
        <span style={{ color: "var(--text-primary)" }}>
          {t("preserveEnglishTermsLabel")}
        </span>
      </label>

      <div>
        <label className="block text-xs font-medium mb-1.5">
          {t("customInstructionsLabel")}
        </label>
        <textarea
          rows={2}
          value={customStudyInstructions}
          onChange={(e) => onInstructionsChange(e.target.value)}
          placeholder={t("customInstructionsPlaceholder")}
          className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>
    </section>
  );
}
