"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Layers,
  Loader2,
  Sparkles,
  Wrench,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ConfidenceTapBar } from "@/components/shared/ConfidenceTapBar";
import { Button } from "@/components/ui";
import type { ConfidenceLevel } from "@/lib/learning/calibration";
import {
  generateTransferProbeApi,
  type TransferProbePayload,
} from "@/features/concepts";
import type { StudySessionPlanItem, SubmitStudyStepInput } from "../schemas";

interface SessionStepCardProps {
  item: StudySessionPlanItem;
  submitting: boolean;
  onComplete: (payload: SubmitStudyStepInput) => Promise<void>;
}

export function SessionStepCard({
  item,
  submitting,
  onComplete,
}: SessionStepCardProps) {
  const { locale } = useApp();
  const [flipped, setFlipped] = useState(false);
  const [confidence, setConfidence] = useState<ConfidenceLevel | null>(null);
  const [answer, setAnswer] = useState("");
  const [probe, setProbe] = useState<TransferProbePayload | null>(null);
  const [probeSource, setProbeSource] = useState<"ai" | "offline_template">("offline_template");
  const [loadingProbe, setLoadingProbe] = useState(false);
  const [shownAt] = useState(() => Date.now());

  useEffect(() => {
    setFlipped(false);
    setConfidence(null);
    setAnswer("");
    setProbe(null);
    if (item.kind === "transfer_probe" && item.conceptId) {
      let cancelled = false;
      setLoadingProbe(true);
      generateTransferProbeApi(item.conceptId, locale)
        .then((res) => {
          if (!cancelled) {
            setProbe(res.probe);
            setProbeSource(res.source);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoadingProbe(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [item.conceptId, item.id, item.kind, locale]);

  const elapsedSec = () => Math.max(1, Math.round((Date.now() - shownAt) / 1000));
  const elapsedMs = () => Math.max(0, Date.now() - shownAt);

  const kindBadge = () => {
    if (item.kind === "flashcard") {
      return {
        icon: Layers,
        label: locale === "vi" ? "Truy xuất thẻ" : "Retrieval",
        color: "var(--accent)",
        bg: "var(--accent-soft)",
      };
    }
    if (item.kind === "misconception_repair") {
      return {
        icon: AlertTriangle,
        label: locale === "vi" ? "Vá ngộ nhận" : "Misconception Repair",
        color: "var(--danger)",
        bg: "var(--danger-soft)",
      };
    }
    if (item.kind === "leech_repair") {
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
  };

  const badge = kindBadge();
  const BadgeIcon = badge.icon;

  return (
    <div
      data-testid="session-step-card"
      className="rounded-2xl border border-border-subtle bg-bg-elevated p-5 sm:p-6 space-y-5 shadow-xs"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold"
          style={{ backgroundColor: badge.bg, color: badge.color }}
        >
          <BadgeIcon className="h-3.5 w-3.5" />
          <span>{badge.label}</span>
        </span>
        <Link
          href={`/reader/${item.documentId}?unit=${item.unitIndex}`}
          className="inline-flex items-center gap-1 text-text-muted hover:text-accent"
        >
          <span className="truncate max-w-[220px]">
            {item.documentTitle} · {item.unitLabel}
          </span>
          <ArrowUpRight className="h-3 w-3 shrink-0" />
        </Link>
      </div>

      {/* 1. Flashcard Retrieval Step */}
      {item.kind === "flashcard" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border-subtle bg-bg-primary p-5 text-[15px] font-medium leading-relaxed text-text-primary whitespace-pre-wrap">
            {item.front}
          </div>

          {!flipped ? (
            <div className="space-y-3">
              {item.shouldPromptConfidence && (
                <ConfidenceTapBar value={confidence} onChange={setConfidence} />
              )}
              <Button
                variant="primary"
                size="md"
                className="w-full"
                onClick={() => setFlipped(true)}
              >
                {locale === "vi" ? "Hiện đáp án" : "Show answer"}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-accent/30 bg-accent-soft/40 p-4 text-sm leading-relaxed text-text-primary whitespace-pre-wrap">
                {item.back}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { key: "again", vi: "Quên", en: "Again" },
                    { key: "hard", vi: "Khó", en: "Hard" },
                    { key: "good", vi: "Tốt", en: "Good" },
                    { key: "easy", vi: "Dễ", en: "Easy" },
                  ] as const
                ).map((r) => (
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
      )}

      {/* 2. Misconception / Leech Diagnostic Repair Step */}
      {(item.kind === "misconception_repair" || item.kind === "leech_repair") && (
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
            onChange={(e) => setAnswer(e.target.value)}
            placeholder={
              locale === "vi"
                ? "Viết lại cách hiểu đúng kèm 1 ví dụ phân biệt của riêng bạn..."
                : "Rewrite the correct mental model with 1 discriminating example..."
            }
            className="w-full rounded-xl border border-border-subtle bg-bg-primary p-3 text-xs outline-none focus:border-accent"
          />

          <ConfidenceTapBar value={confidence} onChange={setConfidence} />

          {!flipped ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setFlipped(true)}
            >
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
                  onClick={() =>
                    void onComplete({
                      action: "complete_step",
                      stepId: item.id,
                      learnerAnswer: answer,
                      confidenceLevel: confidence,
                      selfScore: 0.4,
                      resolved: false,
                      responseMs: elapsedMs(),
                      activeDeltaSeconds: elapsedSec(),
                      locale,
                    })
                  }
                >
                  {locale === "vi" ? "Vẫn còn vướng — hẹn gặp lại" : "Still shaky"}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  loading={submitting}
                  onClick={() =>
                    void onComplete({
                      action: "complete_step",
                      stepId: item.id,
                      learnerAnswer: answer,
                      confidenceLevel: confidence,
                      selfScore: 0.92,
                      resolved: true,
                      responseMs: elapsedMs(),
                      activeDeltaSeconds: elapsedSec(),
                      locale,
                    })
                  }
                >
                  {locale === "vi" ? "Đã sửa xong ngộ nhận" : "Resolved & understood"}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Novel Transfer Probe Step */}
      {item.kind === "transfer_probe" && (
        <div className="space-y-4 text-xs">
          {loadingProbe ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : (
            <>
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
                onChange={(e) => setAnswer(e.target.value)}
                placeholder={
                  locale === "vi"
                    ? "Trả lời độc lập không nhìn tài liệu..."
                    : "Write your unassisted transfer response..."
                }
                className="w-full rounded-xl border border-border-subtle bg-bg-primary p-3 text-xs outline-none focus:border-accent"
              />

              <ConfidenceTapBar value={confidence} onChange={setConfidence} />

              {probeSource === "offline_template" ? (
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!answer.trim() || submitting}
                    onClick={() =>
                      void onComplete({
                        action: "complete_step",
                        stepId: item.id,
                        scenario: probe?.scenario,
                        taskPrompt: probe?.taskPrompt,
                        rubric: probe?.rubric,
                        learnerAnswer: answer,
                        confidenceLevel: confidence,
                        selfScore: 0.35,
                        responseMs: elapsedMs(),
                        activeDeltaSeconds: elapsedSec(),
                        locale,
                      })
                    }
                  >
                    {locale === "vi" ? "Chưa đạt" : "Needs work"}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!answer.trim() || submitting}
                    loading={submitting}
                    onClick={() =>
                      void onComplete({
                        action: "complete_step",
                        stepId: item.id,
                        scenario: probe?.scenario,
                        taskPrompt: probe?.taskPrompt,
                        rubric: probe?.rubric,
                        learnerAnswer: answer,
                        confidenceLevel: confidence,
                        selfScore: 0.95,
                        responseMs: elapsedMs(),
                        activeDeltaSeconds: elapsedSec(),
                        locale,
                      })
                    }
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
                    onClick={() =>
                      void onComplete({
                        action: "complete_step",
                        stepId: item.id,
                        scenario: probe?.scenario,
                        taskPrompt: probe?.taskPrompt,
                        rubric: probe?.rubric,
                        learnerAnswer: answer,
                        confidenceLevel: confidence,
                        responseMs: elapsedMs(),
                        activeDeltaSeconds: elapsedSec(),
                        locale,
                      })
                    }
                  >
                    {locale === "vi" ? "Chấm chuyển giao" : "Grade transfer"}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
