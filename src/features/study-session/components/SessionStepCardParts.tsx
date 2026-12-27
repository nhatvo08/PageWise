"use client";

import {
  AlertTriangle,
  Layers,
  Loader2,
  Sparkles,
  Wrench,
} from "lucide-react";
import { ConfidenceTapBar } from "@/components/shared/ConfidenceTapBar";
import { Button } from "@/components/ui";
import type { ConfidenceLevel } from "@/lib/learning/calibration";
import type { TransferProbePayload } from "@/features/concepts";
import type { StudySessionPlanItem, SubmitStudyStepInput } from "../schemas";

const FLASHCARD_RATINGS = [
  { key: "again", vi: "Quên", en: "Again" },
  { key: "hard", vi: "Khó", en: "Hard" },
  { key: "good", vi: "Tốt", en: "Good" },
  { key: "easy", vi: "Dễ", en: "Easy" },
] as const;

export function getStepKindBadge(kind: StudySessionPlanItem["kind"], locale: "vi" | "en") {
  if (kind === "flashcard") {
    return {
      icon: Layers,
      label: locale === "vi" ? "Truy xuất thẻ" : "Retrieval",
      color: "var(--accent)",
      bg: "var(--accent-soft)",
    };
  }
  if (kind === "misconception_repair") {
    return {
      icon: AlertTriangle,
      label: locale === "vi" ? "Vá ngộ nhận" : "Misconception Repair",
      color: "var(--danger)",
      bg: "var(--danger-soft)",
    };
  }
  if (kind === "leech_repair") {
    return {
      icon: Wrench,
      label: locale === "vi" ? "Chẩn đoán thẻ Leech" : "Leech Diagnosis",
      color: "#d97706",
      bg: "rgba(217, 119, 6, 0.14)",
    };
  }
  return {
    icon: Sparkles,
    label: locale === "vi" ? "Chuyển giao mới" : "Transfer Probe",
    color: "var(--success)",
    bg: "var(--success-soft)",
  };
}

export function FlashcardStepBody({
  item,
  locale,
  flipped,
  confidence,
  submitting,
  onFlip,
  onConfidenceChange,
  onComplete,
  elapsedMs,
  elapsedSec,
}: {
  item: StudySessionPlanItem;
  locale: "vi" | "en";
  flipped: boolean;
  confidence: ConfidenceLevel | null;
  submitting: boolean;
  onFlip: () => void;
  onConfidenceChange: (value: ConfidenceLevel | null) => void;
  onComplete: (payload: SubmitStudyStepInput) => Promise<void>;
  elapsedMs: () => number;
  elapsedSec: () => number;
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border-subtle bg-bg-primary p-5 text-[15px] font-medium leading-relaxed text-text-primary whitespace-pre-wrap">
        {item.front}
      </div>

      {!flipped ? (
        <div className="space-y-3">
          {item.shouldPromptConfidence && (
            <ConfidenceTapBar value={confidence} onChange={onConfidenceChange} />
          )}
          <Button variant="primary" size="md" className="w-full" onClick={onFlip}>
            {locale === "vi" ? "Hiện đáp án" : "Show answer"}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-accent/30 bg-accent-soft/40 p-4 text-sm leading-relaxed text-text-primary whitespace-pre-wrap">
            {item.back}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {FLASHCARD_RATINGS.map((r) => (
              <Button
                key={r.key}
                variant={r.key === "good" ? "primary" : "secondary"}
                size="sm"
                disabled={submitting}
                onClick={() =>
                  void onComplete({
                    action: "complete_step",
                    stepId: item.id,
                    rating: r.key,
                    confidenceLevel: confidence,
                    responseMs: elapsedMs(),
                    activeDeltaSeconds: elapsedSec(),
                    locale,
                  })
                }
              >
                {locale === "vi" ? r.vi : r.en}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function RepairStepBody({
  item,
  locale,
  answer,
  flipped,
  confidence,
  submitting,
  onAnswerChange,
  onConfidenceChange,
  onFlip,
  onComplete,
  elapsedMs,
  elapsedSec,
}: {
  item: StudySessionPlanItem;
  locale: "vi" | "en";
  answer: string;
  flipped: boolean;
  confidence: ConfidenceLevel | null;
  submitting: boolean;
  onAnswerChange: (value: string) => void;
  onConfidenceChange: (value: ConfidenceLevel | null) => void;
  onFlip: () => void;
  onComplete: (payload: SubmitStudyStepInput) => Promise<void>;
  elapsedMs: () => number;
  elapsedSec: () => number;
}) {
  const submitRepair = (selfScore: number, resolved: boolean) =>
    void onComplete({
      action: "complete_step",
      stepId: item.id,
      learnerAnswer: answer,
      confidenceLevel: confidence,
      selfScore,
      resolved,
      responseMs: elapsedMs(),
      activeDeltaSeconds: elapsedSec(),
      locale,
    });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-border-subtle bg-bg-primary p-4 space-y-2">
        <div className="font-semibold text-sm text-text-primary">
          {item.conceptTitle}
        </div>
        <p className="text-text-secondary">
          {item.kind === "leech_repair"
            ? locale === "vi"
              ? `Thẻ này đã bị quên ${item.lapses ?? 0} lần. Đừng học vẹt — hãy tự diễn giải lại cơ chế cốt lõi bằng lời của bạn:`
              : `This card has lapsed ${item.lapses ?? 0} times. Stop rote repetition — explain the core mechanism in your own words:`
            : item.patternSummary}
        </p>
        {item.kind === "leech_repair" && item.front && (
          <p className="font-medium text-text-primary pt-1">{item.front}</p>
        )}
      </div>

      <textarea
        rows={3}
        value={answer}
        onChange={(e) => onAnswerChange(e.target.value)}
        placeholder={
          locale === "vi"
            ? "Viết lại cách hiểu đúng kèm 1 ví dụ phân biệt của riêng bạn..."
            : "Rewrite the correct mental model with 1 discriminating example..."
        }
        className="w-full rounded-xl border border-border-subtle bg-bg-primary p-3 text-xs outline-none focus:border-accent"
      />

      <ConfidenceTapBar value={confidence} onChange={onConfidenceChange} />

      {!flipped ? (
        <Button variant="secondary" size="sm" onClick={onFlip}>
          {locale === "vi"
            ? "Đối chiếu mô hình đúng"
            : "Compare with correct model"}
        </Button>
      ) : (
        <div className="space-y-3">
          {item.correctModel && (
            <div className="rounded-xl border border-success/40 bg-success-soft p-3.5 text-xs text-text-primary">
              <div className="font-semibold text-success mb-1">
                {locale === "vi" ? "Mô hình chuẩn:" : "Target model:"}
              </div>
              <p>{item.correctModel}</p>
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={() => submitRepair(0.4, false)}
            >
              {locale === "vi" ? "Vẫn còn vướng — hẹn gặp lại" : "Still shaky"}
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={submitting}
              onClick={() => submitRepair(0.92, true)}
            >
              {locale === "vi" ? "Đã sửa xong ngộ nhận" : "Resolved & understood"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function TransferProbeStepBody({
  item,
  locale,
  loadingProbe,
  probe,
  probeSource,
  answer,
  confidence,
  submitting,
  onAnswerChange,
  onConfidenceChange,
  onComplete,
  elapsedMs,
  elapsedSec,
}: {
  item: StudySessionPlanItem;
  locale: "vi" | "en";
  loadingProbe: boolean;
  probe: TransferProbePayload | null;
  probeSource: "ai" | "offline_template";
  answer: string;
  confidence: ConfidenceLevel | null;
  submitting: boolean;
  onAnswerChange: (value: string) => void;
  onConfidenceChange: (value: ConfidenceLevel | null) => void;
  onComplete: (payload: SubmitStudyStepInput) => Promise<void>;
  elapsedMs: () => number;
  elapsedSec: () => number;
}) {
  if (loadingProbe) {
    return (
      <div className="py-8 flex justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-accent" />
      </div>
    );
  }

  const submitTransfer = (selfScore?: number) =>
    void onComplete({
      action: "complete_step",
      stepId: item.id,
      scenario: probe?.scenario,
      taskPrompt: probe?.taskPrompt,
      rubric: probe?.rubric,
      learnerAnswer: answer,
      confidenceLevel: confidence,
      ...(selfScore !== undefined ? { selfScore } : {}),
      responseMs: elapsedMs(),
      activeDeltaSeconds: elapsedSec(),
      locale,
    });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-border-subtle bg-bg-primary p-4 space-y-2">
        <div className="font-semibold text-sm text-text-primary">
          {item.conceptTitle}
        </div>
        <p className="text-[13px] leading-relaxed text-text-primary">
          {probe?.scenario ??
            (locale === "vi"
              ? `Hãy áp dụng "${item.conceptTitle}" vào một tình huống thực tế mới và chỉ ra 1 điều kiện biên.`
              : `Apply "${item.conceptTitle}" to a novel scenario and name 1 boundary condition.`)}
        </p>
        {probe?.taskPrompt && (
          <p className="font-semibold text-accent">{probe.taskPrompt}</p>
        )}
      </div>

      <textarea
        rows={4}
        value={answer}
        onChange={(e) => onAnswerChange(e.target.value)}
        placeholder={
          locale === "vi"
            ? "Trả lời độc lập không nhìn tài liệu..."
            : "Write your unassisted transfer response..."
        }
        className="w-full rounded-xl border border-border-subtle bg-bg-primary p-3 text-xs outline-none focus:border-accent"
      />

      <ConfidenceTapBar value={confidence} onChange={onConfidenceChange} />

      {probeSource === "offline_template" ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={!answer.trim() || submitting}
            onClick={() => submitTransfer(0.35)}
          >
            {locale === "vi" ? "Chưa đạt" : "Needs work"}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!answer.trim() || submitting}
            loading={submitting}
            onClick={() => submitTransfer(0.95)}
          >
            {locale === "vi" ? "Đạt chuyển giao" : "Passed transfer"}
          </Button>
        </div>
      ) : (
        <div className="flex justify-end">
          <Button
            variant="primary"
            size="sm"
            disabled={!answer.trim() || submitting}
            loading={submitting}
            onClick={() => submitTransfer()}
          >
            {locale === "vi" ? "Chấm chuyển giao" : "Grade transfer"}
          </Button>
        </div>
      )}
    </div>
  );
}
