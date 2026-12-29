"use client";

import { useCallback, useEffect, useState } from "react";
import { FlaskConical, Loader2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Button, PageHeader } from "@/components/ui";
import {
  createExperimentApi,
  fetchEfficacyLabOverviewApi,
  updateExperimentStatusApi,
} from "../api";
import {
  LEARNING_METHOD_TAGS,
  type EfficacyLabOverview,
  type LearningMethodTag,
} from "../schemas";
import { HigherOrderBloomPanel } from "./HigherOrderBloomPanel";

export function EfficacyLabView() {
  const { t } = useApp();
  const [data, setData] = useState<EfficacyLabOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [expTitle, setExpTitle] = useState("");
  const [expHypothesis, setExpHypothesis] = useState("");
  const [methodA, setMethodA] = useState<LearningMethodTag>("feynman");
  const [methodB, setMethodB] = useState<LearningMethodTag>("fsrs_qa");
  const [creatingExp, setCreatingExp] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchEfficacyLabOverviewApi());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateExperiment(e: React.FormEvent) {
    e.preventDefault();
    if (expTitle.trim().length < 3 || methodA === methodB || creatingExp) return;
    setCreatingExp(true);
    try {
      await createExperimentApi({
        title: expTitle.trim(),
        hypothesis: expHypothesis.trim(),
        methodA,
        methodB,
        metricTarget: "outcome_score",
        scopeType: "global",
      });
      setExpTitle("");
      setExpHypothesis("");
      await loadData();
    } finally {
      setCreatingExp(false);
    }
  }

  const stageLabel = (num: number) => {
    const keys = [
      "effStage1",
      "effStage2",
      "effStage3",
      "effStage4",
      "effStage5",
      "effStage6",
      "effStage7",
    ] as const;
    return t(keys[num - 1] ?? "effStage1");
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-5 py-8 sm:px-8">
      <PageHeader
        icon={FlaskConical}
        title={t("effPageTitle")}
        count={data?.experiments.length ?? 0}
        subtitle={t("effPageSubtitle")}
      />

      {loading && !data ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
        </div>
      ) : !data ? null : (
        <>
          <section className="space-y-2.5 rounded-xl border border-border p-4 text-xs">
            <h2 className="font-semibold text-sm">{t("effLadderTitle")}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {data.bloomLadder.map((s) => (
                <div
                  key={s.stageNumber}
                  className="rounded-lg border border-border bg-bg-secondary/60 p-2.5 space-y-1"
                >
                  <div className="font-medium text-text-secondary">
                    {stageLabel(s.stageNumber)}
                  </div>
                  <div className="text-lg font-semibold text-text-primary">
                    {s.evidenceCount}
                  </div>
                  <div className="text-[11px] text-text-muted">
                    {s.avgScore !== null ? `${Math.round(s.avgScore * 100)}%` : "—"}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <HigherOrderBloomPanel
            concepts={data.selectableConcepts}
            onSubmitted={loadData}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="space-y-3 rounded-xl border border-border p-4 text-xs">
              <h3 className="font-semibold text-sm">{t("effMethodTableTitle")}</h3>
              {data.methodAttribution.length === 0 ? (
                <p className="text-text-muted">{t("effNoMethodData")}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-border text-text-muted">
                        <th className="py-1.5 pr-2">{t("effMethodCol")}</th>
                        <th className="py-1.5 pr-2">{t("effSamplesCol")}</th>
                        <th className="py-1.5 pr-2">{t("effAvgOutcomeCol")}</th>
                        <th className="py-1.5 pr-2">{t("effDelayed7dCol")}</th>
                        <th className="py-1.5">{t("effLiftCol")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.methodAttribution.map((row) => (
                        <tr key={row.methodTag} className="border-b border-border/50">
                          <td className="py-1.5 pr-2 font-mono">{row.methodTag}</td>
                          <td className="py-1.5 pr-2">
                            {row.sampleCount}
                            {row.lowSampleWarning && (
                              <span className="ml-1 text-[10px] text-amber-600 dark:text-amber-400">
                                ({t("effLowSampleNote")})
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 pr-2">
                            {Math.round(row.avgOutcome * 100)}%
                          </td>
                          <td className="py-1.5 pr-2">
                            {row.delayedRetention7d !== null
                              ? `${Math.round(row.delayedRetention7d * 100)}%`
                              : "—"}
                          </td>
                          <td className="py-1.5">
                            {row.liftVsBaseline >= 0 ? "+" : ""}
                            {Math.round(row.liftVsBaseline * 100)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="space-y-3 rounded-xl border border-border p-4 text-xs">
              <h3 className="font-semibold text-sm">{t("effExperimentsTitle")}</h3>
              <form
                onSubmit={(e) => void handleCreateExperiment(e)}
                className="space-y-2"
              >
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder={t("effExpTitlePlaceholder")}
                  className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs"
                />
                <input
                  type="text"
                  value={expHypothesis}
                  onChange={(e) => setExpHypothesis(e.target.value)}
                  placeholder={t("effExpHypPlaceholder")}
                  className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Method A"
                    value={methodA}
                    onChange={(e) =>
                      setMethodA(e.target.value as LearningMethodTag)
                    }
                    className="rounded-lg border border-border bg-bg-primary px-2 py-1.5 text-xs"
                  >
                    {LEARNING_METHOD_TAGS.map((m) => (
                      <option key={m} value={m}>
                        A: {m}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Method B"
                    value={methodB}
                    onChange={(e) =>
                      setMethodB(e.target.value as LearningMethodTag)
                    }
                    className="rounded-lg border border-border bg-bg-primary px-2 py-1.5 text-xs"
                  >
                    {LEARNING_METHOD_TAGS.map((m) => (
                      <option key={m} value={m}>
                        B: {m}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    loading={creatingExp}
                    disabled={methodA === methodB || expTitle.trim().length < 3}
                  >
                    {t("effCreateExpBtn")}
                  </Button>
                </div>
              </form>

              <div className="space-y-2 pt-2">
                {data.experiments.map((exp) => (
                  <div
                    key={exp.id}
                    className="space-y-1.5 rounded-lg bg-bg-secondary p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-text-primary">
                        {exp.title}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-bg-primary px-2 py-0.5 text-[10px]">
                          {exp.status}
                        </span>
                        {exp.status === "running" && (
                          <button
                            type="button"
                            onClick={() =>
                              void updateExperimentStatusApi(exp.id, "completed").then(
                                loadData
                              )
                            }
                            className="rounded border border-border px-1.5 py-0.5 text-[10px] hover:border-accent"
                          >
                            {t("effCompleteExpBtn")}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="text-text-secondary">
                      A ({exp.armA.method}): n={exp.armA.sampleCount} ·{" "}
                      {exp.armA.avgOutcome !== null
                        ? `${Math.round(exp.armA.avgOutcome * 100)}%`
                        : "—"}{" "}
                      | B ({exp.armB.method}): n={exp.armB.sampleCount} ·{" "}
                      {exp.armB.avgOutcome !== null
                        ? `${Math.round(exp.armB.avgOutcome * 100)}%`
                        : "—"}
                    </div>
                    <div className="text-[11px] text-text-muted">
                      {exp.winner === "insufficient"
                        ? t("effWinnerInsufficient")
                        : `Winner: ${exp.winner} (Δ=${exp.deltaOutcome !== null ? Math.round(exp.deltaOutcome * 100) : 0}%)`}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
