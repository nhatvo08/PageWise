"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Button } from "@/components/ui";
import { generateHigherOrderTaskApi, submitHigherOrderWorkApi } from "../api";
import type {
  EfficacyLabOverview,
  GeneratedHigherOrderTask,
  HigherOrderStage,
  HigherOrderSubmissionItem,
} from "../schemas";

interface Props {
  concepts: EfficacyLabOverview["selectableConcepts"];
  onSubmitted: () => Promise<void>;
}

export function HigherOrderBloomPanel({ concepts, onSubmitted }: Props) {
  const { t, locale } = useApp();
  const [stage, setStage] = useState<HigherOrderStage>("analyze");
  const [selectedIds, setSelectedIds] = useState<string[]>(
    concepts[0] ? [concepts[0].id] : []
  );
  const [task, setTask] = useState<GeneratedHigherOrderTask | null>(null);
  const [response, setResponse] = useState("");
  const [scores, setScores] = useState<number[]>([1, 1, 1, 1]);
  const [confidence, setConfidence] = useState<1 | 2 | 3>(2);
  const [promoteToClaim, setPromoteToClaim] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<HigherOrderSubmissionItem | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  function toggleConcept(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length < 3
          ? [...prev, id]
          : prev
    );
  }

  async function handleGenerate() {
    if (selectedIds.length === 0 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const next = await generateHigherOrderTaskApi({
        stage,
        conceptIds: selectedIds,
        locale,
      });
      setTask(next);
      setScores(next.rubric.map(() => 1));
      setLastResult(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Task generation failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!task || response.trim().length < 20 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await submitHigherOrderWorkApi({
        stage: task.stage,
        conceptIds: task.conceptIds,
        documentId: task.documentId,
        courseId: task.courseId,
        promptText: task.promptText,
        rubric: task.rubric,
        learnerResponse: response.trim(),
        selfRubricScores: scores,
        selfConfidence: confidence,
        promoteToClaim,
        locale,
      });
      setLastResult(res);
      setResponse("");
      setTask(null);
      await onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-border bg-bg-secondary/50 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-sm">{t("effHigherOrderTitle")}</h3>
        <div className="flex gap-1.5">
          {(
            [
              ["analyze", t("effStage5")],
              ["evaluate", t("effStage6")],
              ["create", t("effStage7")],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStage(id)}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                stage === id
                  ? "bg-accent text-accent-foreground font-semibold"
                  : "border border-border bg-bg-primary text-text-secondary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {concepts.length === 0 ? (
        <p className="text-text-muted">{t("effNoConceptsHint")}</p>
      ) : (
        <>
          <div className="space-y-1.5">
            <div className="font-medium text-text-secondary">
              {t("effSelectConceptLabel")}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {concepts.slice(0, 12).map((c) => {
                const active = selectedIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleConcept(c.id)}
                    className={`rounded-full border px-2.5 py-1 transition ${
                      active
                        ? "border-accent bg-accent text-accent-foreground font-semibold"
                        : "border-border bg-bg-primary text-text-secondary hover:border-accent"
                    }`}
                  >
                    {c.title}
                  </button>
                );
              })}
            </div>
          </div>

          <Button
            size="sm"
            variant="primary"
            loading={busy}
            disabled={selectedIds.length === 0}
            onClick={() => void handleGenerate()}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t("effGenerateTaskBtn")}</span>
          </Button>
        </>
      )}

      {task && (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 border-t border-border pt-3">
          <p className="rounded-lg bg-bg-primary p-3 text-sm font-medium text-text-primary">
            {task.promptText}
          </p>

          <label className="block space-y-1">
            <span className="font-medium text-text-secondary">
              {t("effResponseLabel")}
            </span>
            <textarea
              rows={4}
              required
              value={response}
              onChange={(e) => setResponse(e.target.value)}
              placeholder={t("effResponsePlaceholder")}
              className="w-full rounded-lg border border-border bg-bg-primary p-2.5 text-sm text-text-primary"
            />
          </label>

          <div className="space-y-2 rounded-lg border border-border bg-bg-primary p-3">
            <div className="font-semibold text-text-secondary">
              {t("effSelfRubricTitle")}
            </div>
            {task.rubric.map((criterion, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <span className="flex-1 text-text-secondary">{criterion}</span>
                <div className="inline-flex gap-1">
                  {[0, 1, 2].map((pts) => (
                    <button
                      key={pts}
                      type="button"
                      onClick={() =>
                        setScores((prev) => prev.map((v, i) => (i === idx ? pts : v)))
                      }
                      className={`h-6 w-6 rounded text-xs font-semibold ${
                        scores[idx] === pts
                          ? "bg-accent text-accent-foreground"
                          : "border border-border text-text-secondary"
                      }`}
                    >
                      {pts}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-text-secondary">
              <input
                type="checkbox"
                checked={promoteToClaim}
                onChange={(e) => setPromoteToClaim(e.target.checked)}
              />
              <span>{t("effPromoteClaimLabel")}</span>
            </label>
            <div className="flex items-center gap-2">
              <select
                aria-label="Confidence"
                value={confidence}
                onChange={(e) => setConfidence(Number(e.target.value) as 1 | 2 | 3)}
                className="rounded-lg border border-border bg-bg-primary px-2 py-1 text-xs"
              >
                <option value={1}>JOL: 1 (25%)</option>
                <option value={2}>JOL: 2 (60%)</option>
                <option value={3}>JOL: 3 (92%)</option>
              </select>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                loading={busy}
                disabled={response.trim().length < 20}
              >
                {t("effSubmitWorkBtn")}
              </Button>
            </div>
          </div>
        </form>
      )}

      {lastResult && (
        <div
          role="status"
          className="rounded-lg bg-emerald-500/10 p-3 text-emerald-700 dark:text-emerald-300"
        >
          {lastResult.feedbackMarkdown}
        </div>
      )}
      {error && <p className="text-danger">{error}</p>}
    </section>
  );
}
