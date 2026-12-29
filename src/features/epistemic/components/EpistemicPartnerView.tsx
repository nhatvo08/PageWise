"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Scale, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Button, PageHeader } from "@/components/ui";
import { fetchEpistemicOverviewApi, runEpistemicAnalysisApi } from "../api";
import type {
  EpistemicAnalysisItem,
  EpistemicMode,
  EpistemicOverview,
} from "../schemas";
import { EpistemicSeparationCard } from "./EpistemicSeparationCard";

export function EpistemicPartnerView() {
  const { t, locale } = useApp();
  const [overview, setOverview] = useState<EpistemicOverview | null>(null);
  const [mode, setMode] = useState<EpistemicMode>("critique");
  const [argumentText, setArgumentText] = useState("");
  const [preferAi, setPreferAi] = useState(true);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [latest, setLatest] = useState<EpistemicAnalysisItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      setOverview(await fetchEpistemicOverviewApi());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    if (argumentText.trim().length < 8 || running) return;
    setRunning(true);
    setError(null);
    try {
      const result = await runEpistemicAnalysisApi({
        mode,
        userArgument: argumentText.trim(),
        locale,
        preferAi,
      });
      setLatest(result);
      setArgumentText("");
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Critique failed");
    } finally {
      setRunning(false);
    }
  }

  const indep = overview?.independence;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-5 py-8 sm:px-8">
      <PageHeader
        icon={Scale}
        title={t("epiPageTitle")}
        count={overview?.recentAnalyses.length ?? 0}
        subtitle={t("epiPageSubtitle")}
      />

      {indep && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
            <div className="text-xs text-text-muted">{t("epiIndepIndexLabel")}</div>
            <div className="mt-1 text-xl font-semibold text-accent">
              {indep.independenceIndex !== null ? `${indep.independenceIndex}%` : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
            <div className="text-xs text-text-muted">{t("epiIndepThinkFirst")}</div>
            <div className="mt-1 text-xl font-semibold text-emerald-600 dark:text-emerald-400">
              {indep.independentEventsCount}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
            <div className="text-xs text-text-muted">{t("epiIndepOffload")}</div>
            <div className="mt-1 text-xl font-semibold text-amber-600 dark:text-amber-400">
              {indep.offloadEventsCount}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
            <div className="text-xs text-text-muted">{t("epiIndepAvgDraft")}</div>
            <div className="mt-1 text-xl font-semibold">
              {indep.avgUserDraftChars} ch
            </div>
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => void handleRun(e)}
        className="space-y-3 rounded-xl border border-border bg-bg-secondary/50 p-4 text-xs"
      >
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["critique", t("epiModeCritique")],
              ["assumptions", t("epiModeAssumptions")],
              ["steelman", t("epiModeSteelman")],
              ["contradictions", t("epiModeContradictions")],
              ["self_explain", t("epiModeSelfExplain")],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                mode === id
                  ? "bg-accent text-accent-foreground font-semibold"
                  : "border border-border bg-bg-primary text-text-secondary hover:text-text-primary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="block space-y-1">
          <span className="font-medium text-text-secondary">
            {t("epiArgumentLabel")}
          </span>
          <textarea
            rows={4}
            required
            value={argumentText}
            onChange={(e) => setArgumentText(e.target.value)}
            placeholder={t("epiArgumentPlaceholder")}
            className="w-full rounded-lg border border-border bg-bg-primary p-3 text-sm text-text-primary focus:border-accent focus:outline-none"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-text-muted">
            <input
              type="checkbox"
              checked={preferAi}
              onChange={(e) => setPreferAi(e.target.checked)}
            />
            <span>{t("epiPreferAiLabel")}</span>
          </label>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            loading={running}
            disabled={argumentText.trim().length < 8}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t("epiRunBtn")}</span>
          </Button>
        </div>

        {error && <p className="text-danger">{error}</p>}
      </form>

      {latest && <EpistemicSeparationCard analysis={latest} />}

      {loading && !overview ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-text-muted" />
        </div>
      ) : (
        overview &&
        overview.recentAnalyses.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-semibold text-sm text-text-secondary">
              {t("epiRecentTitle")}
            </h2>
            {overview.recentAnalyses.slice(0, 5).map((item) => (
              <EpistemicSeparationCard key={item.id} analysis={item} />
            ))}
          </section>
        )
      )}
    </main>
  );
}
