"use client";

import {
  ArrowRight,
  BookOpen,
  Brain,
  ClipboardCheck,
  Clock,
  Layers,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { StudyPlanStep } from "@/lib/learning/mastery";

interface StudyPlanCardProps {
  steps: StudyPlanStep[];
  dailyGoalMinutes: number;
  offline?: boolean;
  optional?: boolean;
  onStartFlashcardReview: () => void;
  onLaunchRemedialQuiz: (unitIndex?: number, remedial?: boolean) => void;
  onAskTutor: (prompt: string, unitIndex: number) => void;
  onNavigate: (unitIndex: number) => void;
  onOpenNotesForUnit?: (unitIndex: number) => void;
}

export function StudyPlanCard({
  steps,
  dailyGoalMinutes,
  offline,
  optional,
  onStartFlashcardReview,
  onLaunchRemedialQuiz,
  onAskTutor,
  onNavigate,
  onOpenNotesForUnit,
}: StudyPlanCardProps) {
  const { t, locale } = useApp();
  if (steps.length === 0) return null;

  const totalEst = steps.reduce((sum, s) => sum + s.estimatedMinutes, 0);

  const getStepMeta = (step: StudyPlanStep) => {
    if (step.kind === "revisit" || (offline && step.kind === "remedial_quiz")) {
      return { icon: BookOpen, title: t("coachReviewUnit") + " · " + step.unitLabel,
        onRun: () => onNavigate(step.unitIndex || 1) };
    }
    if (offline && ["socratic_drill", "build_quiz", "feynman_check"].includes(step.kind)) {
      return { icon: Brain, title: t("coachSelfCheck") + " · " + step.unitLabel,
        onRun: () => (onOpenNotesForUnit ?? onNavigate)(step.unitIndex || 1) };
    }
    switch (step.kind) {
      case "review_flashcards":
        return {
          icon: Layers,
          title: `${t("coachPlanReviewCards")} (${step.count ?? 0})`,
          onRun: () => onStartFlashcardReview(),
        };
      case "remedial_quiz":
        return {
          icon: ClipboardCheck,
          title: `${t("coachPlanRemedialQuiz")} · ${step.unitLabel || `#${step.unitIndex}`}`,
          onRun: () => onLaunchRemedialQuiz(step.unitIndex, true),
        };
      case "socratic_drill":
        return {
          icon: MessageSquare,
          title: `${t("coachPlanSocraticDrill")} · ${step.unitLabel || `#${step.unitIndex}`}`,
          onRun: () => {
            const u = step.unitIndex || 1;
            const prompt =
              locale === "vi"
                ? `Hãy đóng vai gia sư Socratic giúp mình vá lỗ hổng tại ${step.unitLabel || `Mục ${u}`}${step.topicPreview ? ` (liên quan đến: "${step.topicPreview}")` : ""}. Đừng đưa đáp án ngay — hãy hỏi 1 câu chẩn đoán ngắn để kiểm tra cách mình đang hiểu.`
                : `Act as a Socratic tutor to help me close my knowledge gap in ${step.unitLabel || `Unit ${u}`}${step.topicPreview ? ` (around: "${step.topicPreview}")` : ""}. Do not give the answer upfront — start with one concise diagnostic question.`;
            onAskTutor(prompt, u);
          },
        };
      case "feynman_check":
        return {
          icon: Brain,
          title: `${t("coachPlanFeynmanCheck")} · ${step.unitLabel || `#${step.unitIndex}`}`,
          onRun: () => {
            const u = step.unitIndex || 1;
            if (onOpenNotesForUnit) onOpenNotesForUnit(u);
            else onNavigate(u);
          },
        };
      case "build_quiz":
        return {
          icon: ClipboardCheck,
          title: `${t("coachPlanBuildQuiz")} · ${step.unitLabel || `#${step.unitIndex}`}`,
          onRun: () => onLaunchRemedialQuiz(step.unitIndex),
        };
      case "continue_reading":
      default:
        return {
          icon: BookOpen,
          title: `${t("coachPlanContinueReading")} · ${step.unitLabel || `#${step.unitIndex}`}`,
          onRun: () => onNavigate(step.unitIndex || 1),
        };
    }
  };

  return (
    <div
      className="rounded-xl border p-3.5 space-y-2.5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4" style={{ color: "var(--accent)" }} />
          <h4 className="text-xs font-bold">{t(optional ? "coachExtra" : "coachPlanTitle")}</h4>
        </div>
        <span
          className="inline-flex items-center gap-1 text-[10px] font-medium"
          style={{ color: "var(--text-muted)" }}
        >
          <Clock className="h-3 w-3" />
          <span>
            ~{totalEst}{optional ? "" : " / " + dailyGoalMinutes} {t("coachPlanMin")}
          </span>
        </span>
      </div>

      <div className="space-y-1.5">
        {steps.map((step, idx) => {
          const meta = getStepMeta(step);
          const Icon = meta.icon;
          return (
            <div
              key={step.id}
              className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-start gap-2 min-w-0">
                <span
                  className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-medium">
                    <Icon
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <span className="truncate">{meta.title}</span>
                  </div>
                  {step.topicPreview && (
                    <p
                      className="text-[10px] truncate mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {step.topicPreview}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className="text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {step.estimatedMinutes}m
                </span>
                <button
                  type="button"
                  onClick={meta.onRun}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-90"
                  style={{
                    backgroundColor:
                      idx === 0 ? "var(--accent)" : "var(--accent-soft)",
                    color:
                      idx === 0 ? "var(--accent-foreground)" : "var(--accent)",
                  }}
                >
                  <span>{t("coachPlanActionStart")}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
