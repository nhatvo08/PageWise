"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Brain,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Layers,
  NotebookPen,
  Play,
  RotateCcw,
  Upload,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { apiFetch } from "@/shared/api/http-client";
import type {
  DailyMinutes,
  DailySession,
  DailyStep,
  DashboardSummary,
} from "../schemas";

const DURATION_OPTIONS: readonly DailyMinutes[] = [5, 10, 20, 30];

const STEP_ICONS: Record<DailyStep["kind"], typeof BookOpen> = {
  cards: Layers,
  quiz: Brain,
  read: BookOpen,
  notes: NotebookPen,
  exam: Calendar,
  library: Upload,
};

function DailySessionSkeleton() {
  return (
    <div className="space-y-3 animate-pulse">
      <div className="divide-y divide-border-subtle/70">
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="flex items-center gap-3 py-3">
            <div className="h-8 w-8 shrink-0 rounded-lg bg-bg-secondary" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="h-3.5 w-48 rounded bg-bg-secondary" />
              <div className="h-3 w-32 rounded bg-bg-secondary/70" />
            </div>
            <div className="h-5 w-14 shrink-0 rounded-md bg-bg-secondary" />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-border-subtle pt-3.5">
        <div className="h-3.5 w-28 rounded bg-bg-secondary" />
        <div className="h-8.5 w-36 rounded-lg bg-bg-secondary" />
      </div>
    </div>
  );
}

export function DailySessionCard({ summary }: { summary: DashboardSummary }) {
  const { t, locale } = useApp();
  const [minutes, setMinutes] = useState<DailyMinutes>(10);
  const [data, setData] = useState<DailySession>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setFailed(false);
    setLoading(true);
    apiFetch<DailySession>(
      `/api/dashboard/daily-session?minutes=${minutes}&locale=${locale}`,
      { signal: ctrl.signal }
    )
      .then((result) => {
        if (!ctrl.signal.aborted) {
          setData(result);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          setFailed(true);
          setLoading(false);
        }
      });
    return () => ctrl.abort();
  }, [minutes, locale, summary, retryKey]);

  const totalPlannedMinutes = data
    ? data.steps.reduce((sum, step) => sum + step.estimatedMinutes, 0)
    : minutes;

  return (
    <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4">
      {/* Header matching StudyActivityCard & ContinueReadingSection */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-accent shrink-0" />
          <h2 className="text-[15px] font-semibold tracking-tight text-text-primary">
            {t("dailyHeading")}
          </h2>
        </div>

        <div
          role="group"
          aria-label={t("dailyHeading")}
          className="inline-flex items-center rounded-lg border border-border-subtle bg-bg-primary p-0.5 text-xs"
        >
          {DURATION_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={minutes === n}
              onClick={() => setMinutes(n)}
              className="rounded-md px-2.5 py-1 text-[11px] font-medium tabular-nums text-text-secondary hover:text-text-primary aria-pressed:bg-nav-active aria-pressed:text-text-primary transition-colors cursor-pointer"
            >
              {n} {t("dailyMinute")}
            </button>
          ))}
        </div>
      </div>

      {/* Error state */}
      {failed && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-bg-primary/60 px-3.5 py-3 text-xs text-text-secondary"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0 text-danger" />
            <span>{t("dashLoadError")}</span>
          </div>
          <button
            type="button"
            onClick={() => setRetryKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg-elevated px-2.5 py-1 text-[11px] font-medium text-text-primary hover:bg-bg-hover hover:border-border-strong transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{t("dashRetry")}</span>
          </button>
        </div>
      )}

      {/* Initial loading skeleton */}
      {!failed && !data && <DailySessionSkeleton />}

      {/* Loaded steps */}
      {!failed && data && (
        <div
          className={`space-y-4 transition-opacity duration-150 ${
            loading ? "opacity-60" : "opacity-100"
          }`}
        >
          {data.goalMet && (
            <div className="flex items-center gap-2 rounded-lg border border-border-subtle/80 bg-success-soft/50 px-3 py-2 text-xs text-text-primary">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
              <span>{t("dailyDone")}</span>
            </div>
          )}

          <ol className="divide-y divide-border-subtle/70">
            {data.steps.map((step, i) => {
              const Icon = STEP_ICONS[step.kind];
              const isFirst = i === 0;
              return (
                <li key={step.id}>
                  <Link
                    href={step.href}
                    className="group flex items-center gap-3 py-3 -mx-2.5 px-2.5 rounded-lg hover:bg-bg-hover/35 transition-colors"
                  >
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                        isFirst
                          ? "border-accent/25 bg-accent-soft text-accent"
                          : "border-border-subtle bg-bg-secondary/80 text-text-secondary group-hover:border-border-strong group-hover:text-accent"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] font-semibold tabular-nums text-text-muted shrink-0">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="text-[13.5px] font-medium text-text-primary truncate group-hover:text-accent transition-colors">
                          {step.title}
                        </span>
                        {isFirst && (
                          <span className="hidden sm:inline-flex shrink-0 rounded border border-accent/20 bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent">
                            {t("dailyNextUp")}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-text-muted">
                        <span className="truncate">{step.reason}</span>
                        {step.offlineCapable && (
                          <span className="inline-flex shrink-0 rounded border border-border-subtle bg-bg-secondary/70 px-1.5 py-px text-[10px] font-medium text-text-muted">
                            {t("dailyNoAi")}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="rounded-md bg-bg-secondary px-2 py-0.5 text-[11px] font-medium tabular-nums text-text-secondary">
                        {step.estimatedMinutes} {t("dailyMinute")}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-text-muted transition-all group-hover:translate-x-0.5 group-hover:text-accent" />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ol>

          {/* Footer bar matching StudyActivityCard divider rhythm */}
          {data.steps.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3.5">
              <div className="flex items-center gap-1.5 text-xs text-text-muted tabular-nums">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {data.steps.length} {t("dailyStepsCount")} ·{" "}
                  {totalPlannedMinutes} {t("dailyMinute")}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/study"
                  data-testid="unified-study-launch"
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-primary px-3 text-xs font-medium text-text-primary hover:border-accent hover:text-accent transition-colors"
                >
                  <Brain className="h-3.5 w-3.5 text-accent" />
                  <span>
                    {locale === "vi" ? "Phiên tập trung" : "Focus session"}
                  </span>
                </Link>
                <Link
                  href={data.steps[0].href}
                  data-testid="daily-start"
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-foreground hover:bg-accent-hover transition-colors"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{t("dailyStart")}</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
