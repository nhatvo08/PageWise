"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { apiFetch } from "@/shared/api/http-client";
import type { DailyMinutes, DailySession, DashboardSummary } from "../schemas";

export function DailySessionCard({ summary }: { summary: DashboardSummary }) {
  const { t, locale } = useApp();
  const [minutes, setMinutes] = useState<DailyMinutes>(10);
  const [data, setData] = useState<DailySession>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    setFailed(false);
    setData(undefined);
    apiFetch<DailySession>("/api/dashboard/daily-session?minutes=" + minutes + "&locale=" + locale,
      { signal: ctrl.signal }).then(result => {
      if (!ctrl.signal.aborted) setData(result);
    }).catch(() => { if (!ctrl.signal.aborted) setFailed(true); });
    return () => ctrl.abort();
  }, [minutes, locale, summary]);

  return (
    <section className="rounded-xl bg-bg-elevated border border-border-subtle p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{t("dailyHeading")}</h2>
        <div className="flex gap-1">
          {([5, 10, 20, 30] as const).map(n => (
            <button key={n} aria-pressed={minutes === n} onClick={() => setMinutes(n)}
              className="py-2 px-2 rounded-lg text-xs bg-bg-secondary aria-pressed:bg-accent aria-pressed:text-accent-foreground">
              {n} {t("dailyMinute")}
            </button>
          ))}
        </div>
      </div>
      {failed && <p role="alert">{t("dashLoadError")}</p>}
      {data && <>
        {data.goalMet && <p className="text-sm text-text-secondary">{t("dailyDone")}</p>}
        <ol className="space-y-2">
          {data.steps.map((step, i) => (
            <li key={step.id}>
              <Link href={step.href} className="flex justify-between gap-2 text-sm hover:text-accent">
                <span className="break-words min-w-0">{i + 1}. {step.title}</span>
                <span className="shrink-0">{step.estimatedMinutes} {t("dailyMinute")}</span>
              </Link>
              <p className="text-xs text-text-muted">{step.reason}{step.offlineCapable && " · " + t("dailyNoAi")}</p>
            </li>
          ))}
        </ol>
        <Link href={data.steps[0].href} data-testid="daily-start"
          className="inline-block rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground">
          {t("dailyStart")}
        </Link>
      </>}
    </section>
  );
}
