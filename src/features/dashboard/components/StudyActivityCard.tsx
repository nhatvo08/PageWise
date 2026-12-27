"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatDuration } from "@/lib/utils";
import type { ActivityDayPoint } from "../schemas";
import {
  formatFullDayLabel,
  StudyActivityBarChart,
  StudyActivityFooter,
  StudyActivityHeatmap,
  type ActivityMode,
} from "./StudyActivityCardParts";

interface StudyActivityCardProps {
  activityDays: ActivityDayPoint[];
  dailyGoalMinutes: number;
}

export function StudyActivityCard({
  activityDays,
  dailyGoalMinutes,
}: StudyActivityCardProps) {
  const { t, locale } = useApp();
  const [mode, setMode] = usePreferenceDefault<ActivityMode>(
    usePreferences().activityPeriod
  );
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const dailyGoalSeconds = Math.max(60, dailyGoalMinutes * 60);

  const visibleDays = useMemo(() => {
    if (mode === "7d") return activityDays.slice(-7);
    if (mode === "14d") return activityDays.slice(-14);
    return activityDays;
  }, [activityDays, mode]);

  const activePoint = useMemo(() => {
    if (!hoveredKey) return null;
    return visibleDays.find((d) => d.dateKey === hoveredKey) ?? null;
  }, [hoveredKey, visibleDays]);

  const tabs: Array<{ id: ActivityMode; label: string }> = [
    { id: "7d", label: t("dashActivity7d") },
    { id: "14d", label: t("dashActivity14d") },
    { id: "heatmap", label: t("dashActivityHeatmap") },
  ];

  return (
    <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-text-secondary" />
          <h2 className="text-[15px] font-semibold tracking-tight text-text-primary">
            {t("dashActivityTitle")}
          </h2>
        </div>

        <div className="inline-flex items-center rounded-lg border border-border-subtle bg-bg-primary p-0.5 text-xs">
          {tabs.map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setHoveredKey(null);
                }}
                className="rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--nav-active-bg)" : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-secondary)",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Hover readout bar (fixed height to avoid layout shift) */}
      <div
        className="flex min-h-6 items-center justify-between gap-2 text-xs"
        style={{ color: "var(--text-secondary)" }}
      >
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
              {formatFullDayLabel(activePoint.dateKey, locale)}
            </span>
            <span>·</span>
            <span>
              {activePoint.readingSeconds > 0
                ? formatDuration(activePoint.readingSeconds, locale)
                : t("dashActivityNoTime")}
            </span>
            {activePoint.reviewsCount > 0 && (
              <>
                <span>·</span>
                <span style={{ color: "var(--accent)" }}>
                  {activePoint.reviewsCount} {t("dashActivityReviewsLabel")}
                </span>
              </>
            )}
          </div>
        ) : (
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {t("dashActivityGoalLine")}: {dailyGoalMinutes} {t("minutes")}/
            {locale === "vi" ? "ngày" : "day"}
          </span>
        )}
      </div>

      {mode !== "heatmap" ? (
        <StudyActivityBarChart
          visibleDays={visibleDays}
          mode={mode}
          dailyGoalMinutes={dailyGoalMinutes}
          hoveredKey={hoveredKey}
          onHover={setHoveredKey}
        />
      ) : (
        <StudyActivityHeatmap
          activityDays={activityDays}
          dailyGoalSeconds={dailyGoalSeconds}
          hoveredKey={hoveredKey}
          onHover={setHoveredKey}
        />
      )}

      <StudyActivityFooter visibleDays={visibleDays} />
    </section>
  );
}
