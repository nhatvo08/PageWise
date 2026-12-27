"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ConfidenceLevel } from "@/lib/learning/calibration";
import {
  generateTransferProbeApi,
  type TransferProbePayload,
} from "@/features/concepts";
import type { StudySessionPlanItem, SubmitStudyStepInput } from "../schemas";
import {
  FlashcardStepBody,
  getStepKindBadge,
  RepairStepBody,
  TransferProbeStepBody,
} from "./SessionStepCardParts";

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

  const badge = getStepKindBadge(item.kind, locale);
  const BadgeIcon = badge.icon;

  return (
    <div
      data-testid="session-step-card"
      className="rounded-2xl border border-border-subtle bg-bg-elevated p-5 sm:p-6 space-y-5 shadow-xs"
    >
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

      {item.kind === "flashcard" && (
        <FlashcardStepBody
          item={item}
          locale={locale}
          flipped={flipped}
          confidence={confidence}
          submitting={submitting}
          onFlip={() => setFlipped(true)}
          onConfidenceChange={setConfidence}
          onComplete={onComplete}
          elapsedMs={elapsedMs}
          elapsedSec={elapsedSec}
        />
      )}

      {(item.kind === "misconception_repair" || item.kind === "leech_repair") && (
        <RepairStepBody
          item={item}
          locale={locale}
          answer={answer}
          flipped={flipped}
          confidence={confidence}
          submitting={submitting}
          onAnswerChange={setAnswer}
          onConfidenceChange={setConfidence}
          onFlip={() => setFlipped(true)}
          onComplete={onComplete}
          elapsedMs={elapsedMs}
          elapsedSec={elapsedSec}
        />
      )}

      {item.kind === "transfer_probe" && (
        <TransferProbeStepBody
          item={item}
          locale={locale}
          loadingProbe={loadingProbe}
          probe={probe}
          probeSource={probeSource}
          answer={answer}
          confidence={confidence}
          submitting={submitting}
          onAnswerChange={setAnswer}
          onConfidenceChange={setConfidence}
          onComplete={onComplete}
          elapsedMs={elapsedMs}
          elapsedSec={elapsedSec}
        />
      )}
    </div>
  );
}
