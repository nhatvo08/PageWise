"use client";

import { AlertTriangle, CheckCircle2, Compass, HelpCircle, Scale } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { EpistemicAnalysisItem } from "../schemas";

interface Props {
  analysis: EpistemicAnalysisItem;
}

export function EpistemicSeparationCard({ analysis }: Props) {
  const { t, locale } = useApp();

  const layers = [
    {
      key: "facts",
      title: t("epiBadgeFact"),
      items: analysis.facts,
      icon: CheckCircle2,
      accent: "text-emerald-600 dark:text-emerald-400",
    },
    {
      key: "inferences",
      title: t("epiBadgeInference"),
      items: analysis.inferences,
      icon: Compass,
      accent: "text-sky-600 dark:text-sky-400",
    },
    {
      key: "speculations",
      title: t("epiBadgeSpeculation"),
      items: analysis.speculations,
      icon: HelpCircle,
      accent: "text-amber-600 dark:text-amber-400",
    },
    {
      key: "limits",
      title: t("epiBadgeLimit"),
      items: analysis.knowledgeLimits,
      icon: Scale,
      accent: "text-rose-600 dark:text-rose-400",
    },
  ];

  return (
    <article className="space-y-4 rounded-xl border border-border bg-bg-primary p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-accent/15 px-2.5 py-0.5 font-semibold text-accent">
            {analysis.mode}
          </span>
          <span className="rounded-full bg-bg-secondary px-2 py-0.5 text-[11px] text-text-muted">
            {analysis.sourceType}
          </span>
        </div>
        <span className="text-text-muted">
          {new Date(analysis.createdAt).toLocaleString(locale)}
        </span>
      </div>

      <p className="rounded-lg bg-bg-secondary/70 p-3 text-sm text-text-primary">
        {analysis.userArgument}
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {layers.map(({ key, title, items, icon: Icon, accent }) => (
          <div key={key} className="space-y-1.5 rounded-lg border border-border p-3">
            <div className={`flex items-center gap-1.5 font-semibold ${accent}`}>
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{title}</span>
            </div>
            {items.length === 0 ? (
              <p className="text-text-muted">{t("epiEmptyItem")}</p>
            ) : (
              <ul className="list-disc space-y-1 pl-4 text-text-secondary">
                {items.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {analysis.findings.length > 0 && (
        <div className="space-y-2">
          {analysis.findings.map((f, idx) => (
            <div key={idx} className="rounded-lg bg-bg-secondary p-3 space-y-1">
              <div className="font-semibold text-text-primary">{f.title}</div>
              <p className="text-text-secondary">{f.detail}</p>
              {f.challengeQuestion && (
                <p className="font-medium text-accent">→ {f.challengeQuestion}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {analysis.contradictions.length > 0 && (
        <div className="space-y-2 rounded-lg border border-rose-500/30 bg-rose-500/5 p-3">
          <div className="flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>{t("epiContradictionsTitle")}</span>
          </div>
          {analysis.contradictions.map((c) => (
            <div key={c.claimId} className="space-y-0.5 text-text-secondary">
              <div className="font-medium text-text-primary">
                “{c.claimStatement}” ({c.claimStance} · tension {Math.round(c.tensionScore * 100)}%)
              </div>
              <p>{c.reason}</p>
            </div>
          ))}
        </div>
      )}

      {analysis.selfExplainPrompt && (
        <div className="rounded-lg border border-accent/30 bg-accent-soft/40 p-3">
          <div className="font-semibold text-accent">{t("epiSelfExplainBoxTitle")}</div>
          <p className="mt-1 text-text-primary">{analysis.selfExplainPrompt}</p>
        </div>
      )}
    </article>
  );
}
