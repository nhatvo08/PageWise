"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  FlaskConical,
  GitMerge,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import type { LongitudinalLearnerSnapshot } from "@/core";
import { useApp } from "@/components/providers/AppProvider";
import { Button, EmptyState, PageHeader } from "@/components/ui";
import {
  fetchLongitudinalDiagnosticsApi,
  runLearnerBenchmarkApi,
  syncCanonicalConceptsApi,
  type DiagnosticsClientResponse,
  type LearnerBenchmarkClientReport,
} from "../api";

export function LearnerDiagnosticsView() {
  const { t } = useApp();
  const [engineId, setEngineId] = useState("graph-bayesian-v2");
  const [data, setData] = useState<DiagnosticsClientResponse | null>(null);
  const [benchmark, setBenchmark] = useState<LearnerBenchmarkClientReport | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [runningBench, setRunningBench] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadDiagnostics = useCallback(async (selectedEngine: string) => {
    setLoading(true);
    try {
      setData(await fetchLongitudinalDiagnosticsApi({ engineId: selectedEngine }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDiagnostics(engineId);
  }, [engineId, loadDiagnostics]);

  async function handleSyncCanonical() {
    setSyncing(true);
    setStatusMsg(null);
    try {
      const res = await syncCanonicalConceptsApi();
      setStatusMsg(
        `${t("diagSyncDone")} (${res.canonicalCount} canonical, ${res.linkedConceptsCount} linked)`
      );
      await loadDiagnostics(engineId);
    } finally {
      setSyncing(false);
    }
  }

  async function handleRunBenchmark() {
    setRunningBench(true);
    try {
      setBenchmark(await runLearnerBenchmarkApi(42));
    } finally {
      setRunningBench(false);
    }
  }

  const snap: LongitudinalLearnerSnapshot | undefined = data?.snapshot;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-5 py-8 sm:px-8">
      <PageHeader
        icon={Activity}
        title={t("diagPageTitle")}
        count={snap?.summary.totalConcepts ?? 0}
        subtitle={t("diagPageSubtitle")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t("diagEngineLabel")}
              value={engineId}
              onChange={(e) => setEngineId(e.target.value)}
              className="rounded-lg border border-border bg-bg-primary px-2.5 py-1.5 text-xs text-text-primary"
            >
              {(data?.availableEngines ?? []).map((eng) => (
                <option key={eng.id} value={eng.id}>
                  {eng.name}
                </option>
              ))}
            </select>
            <Button
              variant="secondary"
              size="sm"
              loading={syncing}
              onClick={() => void handleSyncCanonical()}
            >
              <GitMerge className="h-3.5 w-3.5" />
              <span>{t("diagSyncCanonicalBtn")}</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={runningBench}
              onClick={() => void handleRunBenchmark()}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span>{t("diagRunBenchmarkBtn")}</span>
            </Button>
          </div>
        }
      />

      {statusMsg && (
        <div
          role="status"
          className="rounded-xl bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300"
        >
          {statusMsg}
        </div>
      )}

      {benchmark && (
        <section className="space-y-2 rounded-xl border border-border bg-bg-secondary/60 p-4 text-xs">
          <div className="font-semibold text-sm text-text-primary">
            {t("diagBenchmarkTitle")} (seed={benchmark.seed}, n={benchmark.cohortSize},{" "}
            {benchmark.totalEventsEvaluated} events)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border text-text-muted">
                  <th className="py-1.5 pr-3">Engine</th>
                  <th className="py-1.5 pr-3">AUC-ROC</th>
                  <th className="py-1.5 pr-3">Brier</th>
                  <th className="py-1.5 pr-3">ECE</th>
                  <th className="py-1.5">{t("diagPrereqRecallCol")}</th>
                </tr>
              </thead>
              <tbody>
                {benchmark.results.map((r) => (
                  <tr key={r.engineId} className="border-b border-border/50">
                    <td className="py-1.5 pr-3 font-medium">{r.engineId}</td>
                    <td className="py-1.5 pr-3">{r.aucRoc.toFixed(3)}</td>
                    <td className="py-1.5 pr-3">{r.brierScore.toFixed(3)}</td>
                    <td className="py-1.5 pr-3">{r.ece.toFixed(3)}</td>
                    <td className="py-1.5">
                      {Math.round(r.prereqRootCauseRecall * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {loading && !snap ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
        </div>
      ) : !snap || snap.summary.totalConcepts === 0 ? (
        <EmptyState
          icon={Activity}
          title={t("diagEmptyTitle")}
          description={t("diagEmptyDesc")}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
              <div className="text-xs text-text-muted">{t("diagStatAvgKnow")}</div>
              <div className="mt-1 text-xl font-semibold text-accent">
                {Math.round(snap.summary.avgPKnow * 100)}%
              </div>
            </div>
            <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
              <div className="text-xs text-text-muted">{t("diagStatIllusion")}</div>
              <div className="mt-1 text-xl font-semibold text-amber-600 dark:text-amber-400">
                {snap.summary.illusionCount}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
              <div className="text-xs text-text-muted">{t("diagStatPrereqBlocked")}</div>
              <div className="mt-1 text-xl font-semibold text-rose-600 dark:text-rose-400">
                {snap.summary.prerequisiteBlockedCount}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
              <div className="text-xs text-text-muted">{t("diagStatCanonical")}</div>
              <div className="mt-1 text-xl font-semibold">
                {data?.canonicalConcepts.length ?? 0}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="space-y-2.5 rounded-xl border border-border p-4 text-xs">
              <h3 className="flex items-center gap-1.5 font-semibold text-sm">
                <AlertTriangle className="h-4 w-4 text-rose-500" aria-hidden="true" />
                <span>{t("diagMissingPrereqsTitle")}</span>
              </h3>
              {snap.missingPrerequisites.length === 0 ? (
                <p className="text-text-muted">{t("diagNoneDetected")}</p>
              ) : (
                snap.missingPrerequisites.map((mp) => (
                  <div key={mp.prerequisiteConceptId} className="rounded-lg bg-bg-secondary p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 font-medium">
                      <span>{mp.prerequisiteTitle}</span>
                      <span className="text-rose-600 dark:text-rose-400">
                        P(know)={Math.round(mp.pKnow * 100)}%
                      </span>
                    </div>
                    <div className="text-text-muted">
                      {t("diagBlockingLabel")}: {mp.blockingTitles.join(", ")}
                    </div>
                  </div>
                ))
              )}
            </section>

            <section className="space-y-2.5 rounded-xl border border-border p-4 text-xs">
              <h3 className="flex items-center gap-1.5 font-semibold text-sm">
                <ShieldAlert className="h-4 w-4 text-amber-500" aria-hidden="true" />
                <span>{t("diagRecurringErrorsTitle")}</span>
              </h3>
              {snap.recurringErrors.length === 0 ? (
                <p className="text-text-muted">{t("diagNoneDetected")}</p>
              ) : (
                snap.recurringErrors.map((err) => (
                  <div key={err.category} className="rounded-lg bg-bg-secondary p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 font-medium">
                      <span className="font-mono">{err.category}</span>
                      <span>×{err.totalOccurrences}</span>
                    </div>
                    {err.sampleSummaries.length > 0 && (
                      <p className="text-text-muted">{err.sampleSummaries[0]}</p>
                    )}
                  </div>
                ))
              )}
            </section>
          </div>
        </>
      )}
    </main>
  );
}
