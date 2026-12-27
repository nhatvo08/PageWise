"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Sparkles, X, XCircle } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ConfidenceTapBar } from "@/components/shared/ConfidenceTapBar";
import { Button } from "@/components/ui";
import type { ConfidenceLevel } from "@/lib/learning/calibration";
import {
  generateTransferProbeApi,
  gradeTransferProbeApi,
  type TransferProbePayload,
} from "../api";
import type { ConceptItem } from "../schemas";

interface TransferProbeModalProps {
  concept: ConceptItem;
  onClose: () => void;
  onCompleted: () => Promise<void>;
}

export function TransferProbeModal({
  concept,
  onClose,
  onCompleted,
}: TransferProbeModalProps) {
  const { locale } = useApp();
  const [probe, setProbe] = useState<TransferProbePayload | null>(null);
  const [source, setSource] = useState<"ai" | "offline_template">("ai");
  const [loading, setLoading] = useState(true);
  const [answer, setAnswer] = useState("");
  const [confidence, setConfidence] = useState<ConfidenceLevel | null>(2);
  const [grading, setGrading] = useState(false);
  const [result, setResult] = useState<{
    score: number;
    passed: boolean;
    feedback: string;
    tier?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    generateTransferProbeApi(concept.id, locale)
      .then((res) => {
        if (!cancelled) {
          setProbe(res.probe);
          setSource(res.source);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load probe");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [concept.id, locale]);

  const handleSubmit = async (selfScore?: number) => {
    if (!probe || !answer.trim() || grading) return;
    setGrading(true);
    setError(null);
    try {
      const graded = await gradeTransferProbeApi(concept.id, {
        scenario: probe.scenario,
        taskPrompt: probe.taskPrompt,
        rubric: probe.rubric,
        learnerAnswer: answer.trim(),
        confidenceLevel: confidence,
        selfScore: selfScore ?? null,
        locale,
      });
      setResult({
        score: graded.score,
        passed: graded.passed,
        feedback: graded.feedback,
        tier: graded.concept?.masteryTier,
      });
      await onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Grading failed");
    } finally {
      setGrading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={concept.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-xl rounded-2xl border border-border-subtle bg-bg-elevated p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {locale === "vi"
                  ? "Kiểm tra Chuyển giao (Transfer Probe)"
                  : "Novel Transfer Probe"}
              </span>
            </div>
            <h3 className="text-base font-bold text-text-primary truncate">
              {concept.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-text-muted hover:bg-bg-hover cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-accent" />
          </div>
        ) : error ? (
          <div className="rounded-xl bg-danger-soft p-3 text-xs text-danger">
            {error}
          </div>
        ) : probe ? (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-border-subtle bg-bg-primary p-3.5 space-y-2">
              <p className="text-[13px] leading-relaxed text-text-primary">
                {probe.scenario}
              </p>
              <p className="font-semibold text-accent">{probe.taskPrompt}</p>
            </div>

            {!result ? (
              <>
                <textarea
                  rows={4}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder={
                    locale === "vi"
                      ? "Tự trả lời không nhìn tài liệu..."
                      : "Write your unassisted answer..."
                  }
                  className="w-full rounded-xl border border-border-subtle bg-bg-primary p-3 text-xs outline-none focus:border-accent"
                />

                <ConfidenceTapBar value={confidence} onChange={setConfidence} />

                {source === "offline_template" ? (
                  <div className="space-y-2 rounded-xl border border-border-subtle bg-bg-secondary/50 p-3">
                    <div className="font-semibold text-text-primary">
                      {locale === "vi"
                        ? "Tiêu chí tự đối chiếu (Offline):"
                        : "Self-assessment rubric (Offline):"}
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-text-secondary">
                      {probe.rubric.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap justify-end gap-2 pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!answer.trim() || grading}
                        onClick={() => void handleSubmit(0.35)}
                      >
                        {locale === "vi" ? "Chưa đạt" : "Needs work"}
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={!answer.trim() || grading}
                        loading={grading}
                        onClick={() => void handleSubmit(0.95)}
                      >
                        {locale === "vi" ? "Đạt chuyển giao" : "Passed transfer"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" size="sm" onClick={onClose}>
                      {locale === "vi" ? "Đóng" : "Cancel"}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!answer.trim() || grading}
                      loading={grading}
                      onClick={() => void handleSubmit()}
                    >
                      {locale === "vi" ? "Chấm chuyển giao" : "Grade transfer"}
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <div
                className="rounded-xl border p-4 space-y-2"
                style={{
                  backgroundColor: result.passed
                    ? "var(--success-soft)"
                    : "var(--danger-soft)",
                  borderColor: result.passed ? "var(--success)" : "var(--danger)",
                }}
              >
                <div className="flex items-center gap-2 font-semibold text-sm">
                  {result.passed ? (
                    <CheckCircle2 className="h-4 w-4 text-success" />
                  ) : (
                    <XCircle className="h-4 w-4 text-danger" />
                  )}
                  <span>
                    {Math.round(result.score * 100)}% ·{" "}
                    {result.passed
                      ? locale === "vi"
                        ? "Vượt qua chuyển giao"
                        : "Transfer passed"
                      : locale === "vi"
                        ? "Cần củng cố thêm"
                        : "Transfer gap detected"}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-text-primary">
                  {result.feedback}
                </p>
                <div className="flex justify-end pt-1">
                  <Button variant="primary" size="sm" onClick={onClose}>
                    {locale === "vi" ? "Xong" : "Done"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
