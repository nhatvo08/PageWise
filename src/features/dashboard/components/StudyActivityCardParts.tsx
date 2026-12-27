"use client";

import { useMemo } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { formatDuration } from "@/lib/utils";
import type { ActivityDayPoint } from "../schemas";

export type ActivityMode = "7d" | "14d" | "heatmap";

function parseLocalDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

function formatShortAxisDate(
  dateKey: string,
  locale: "vi" | "en",
  compact: boolean
): string {
  const date = parseLocalDate(dateKey);
  if (compact) {
    return `${date.getDate()}/${date.getMonth() + 1}`;
  }
  return date.toLocaleDateString(locale === "vi" ? "vi-VN" : "en-US", {
    weekday: "short",
  });
}

export function formatFullDayLabel(dateKey: string, locale: "vi" | "en"): string {
  const date = parseLocalDate(dateKey);
  return date.toLocaleDateString(locale === "vi" ? "vi-VN" : "en-US", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
}

function getHeatmapLevel(
  day: ActivityDayPoint,
  dailyGoalSeconds: number
): 0 | 1 | 2 | 3 | 4 {
  const ratio = day.readingSeconds / Math.max(60, dailyGoalSeconds);
  if (day.readingSeconds === 0 && day.reviewsCount === 0) return 0;
  if (ratio >= 1.25) return 4;
  if (ratio >= 0.85) return 3;
  if (ratio >= 0.35 || day.reviewsCount >= 10) return 2;
  return 1;
}

const HEATMAP_FILLS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "var(--bg-secondary)",
  1: "color-mix(in srgb, var(--accent) 26%, var(--bg-secondary))",
  2: "color-mix(in srgb, var(--accent) 50%, var(--bg-secondary))",
  3: "color-mix(in srgb, var(--accent) 76%, var(--bg-secondary))",
  4: "var(--accent)",
};

export function StudyActivityBarChart({
  visibleDays,
  mode,
  dailyGoalMinutes,
  hoveredKey,
  onHover,
}: {
  visibleDays: ActivityDayPoint[];
  mode: "7d" | "14d";
  dailyGoalMinutes: number;
  hoveredKey: string | null;
  onHover: (key: string | null) => void;
}) {
  const { t, locale } = useApp();

  const maxMinutes = useMemo(() => {
    const peakDataMin = visibleDays.reduce(
      (max, d) => Math.max(max, Math.ceil(d.readingSeconds / 60)),
      0
    );
    return Math.max(dailyGoalMinutes, peakDataMin, 15);
  }, [dailyGoalMinutes, visibleDays]);

  const svgWidth = 560;
  const svgHeight = 176;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 26;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const goalY = padTop + plotH - (dailyGoalMinutes / maxMinutes) * plotH;

  return (
    <div className="w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="w-full h-auto block select-none"
        role="img"
        aria-label={t("dashActivityTitle")}
        onMouseLeave={() => onHover(null)}
      >
        {[0, 0.5, 1].map((step) => {
          const y = padTop + plotH - step * plotH;
          const labelMin = Math.round(step * maxMinutes);
          return (
            <g key={step}>
              <line
                x1={padLeft}
                y1={y}
                x2={svgWidth - padRight}
                y2={y}
                stroke="var(--border-subtle)"
                strokeWidth={1}
              />
              <text
                x={padLeft - 6}
                y={y + 3.5}
                textAnchor="end"
                fontSize={10}
                fill="var(--text-muted)"
              >
                {labelMin}m
              </text>
            </g>
          );
        })}

        <line
          x1={padLeft}
          y1={goalY}
          x2={svgWidth - padRight}
          y2={goalY}
          stroke="var(--accent)"
          strokeWidth={1.25}
          strokeDasharray="4 4"
          opacity={0.7}
        />

        {visibleDays.map((day, idx) => {
          const slotW = plotW / Math.max(1, visibleDays.length);
          const barW = Math.min(mode === "7d" ? 34 : 20, Math.max(10, slotW * 0.58));
          const x = padLeft + idx * slotW + (slotW - barW) / 2;
          const mins = day.readingSeconds / 60;
          const rawH = (mins / maxMinutes) * plotH;
          const barH =
            day.readingSeconds > 0 || day.reviewsCount > 0
              ? Math.max(4, Math.min(plotH, rawH))
              : 0;
          const y = padTop + plotH - barH;
          const isHovered = hoveredKey === day.dateKey;
          const fill = day.goalMet
            ? "var(--accent)"
            : "color-mix(in srgb, var(--accent) 68%, var(--bg-secondary))";
          const showLabel =
            mode === "7d" || idx % 2 === 0 || idx === visibleDays.length - 1;

          return (
            <g
              key={day.dateKey}
              className="cursor-pointer"
              onMouseEnter={() => onHover(day.dateKey)}
              onFocus={() => onHover(day.dateKey)}
              tabIndex={0}
            >
              <rect
                x={padLeft + idx * slotW}
                y={padTop}
                width={slotW}
                height={plotH}
                fill="transparent"
              />
              <rect
                x={x}
                y={padTop}
                width={barW}
                height={plotH}
                rx={4}
                fill="var(--bg-secondary)"
                opacity={isHovered ? 0.9 : 0.45}
              />
              {barH > 0 && (
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={4}
                  fill={fill}
                  opacity={isHovered ? 1 : 0.9}
                />
              )}
              {showLabel && (
                <text
                  x={x + barW / 2}
                  y={svgHeight - 8}
                  textAnchor="middle"
                  fontSize={10}
                  fill={isHovered ? "var(--text-primary)" : "var(--text-muted)"}
                  fontWeight={isHovered ? 600 : 400}
                >
                  {formatShortAxisDate(day.dateKey, locale, mode === "14d")}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function StudyActivityHeatmap({
  activityDays,
  dailyGoalSeconds,
  hoveredKey,
  onHover,
}: {
  activityDays: ActivityDayPoint[];
  dailyGoalSeconds: number;
  hoveredKey: string | null;
  onHover: (key: string | null) => void;
}) {
  const { t, locale } = useApp();

  const heatmapWeeks = useMemo(() => {
    if (activityDays.length === 0) return [];
    const firstDate = parseLocalDate(activityDays[0].dateKey);
    const firstDowMon = (firstDate.getDay() + 6) % 7;
    const padded: Array<ActivityDayPoint | null> = [
      ...Array.from({ length: firstDowMon }, () => null),
      ...activityDays,
    ];
    const weeks: Array<Array<ActivityDayPoint | null>> = [];
    for (let i = 0; i < padded.length; i += 7) {
      const slice = padded.slice(i, i + 7);
      while (slice.length < 7) slice.push(null);
      weeks.push(slice);
    }
    return weeks;
  }, [activityDays]);

  return (
    <div className="space-y-3 overflow-x-auto pb-1">
      <div
        className="flex items-stretch gap-2 min-w-[380px]"
        onMouseLeave={() => onHover(null)}
      >
        <div
          className="flex flex-col gap-1.5 text-[10px] shrink-0"
          style={{ color: "var(--text-muted)" }}
        >
          <span className="h-3.5" aria-hidden="true" />
          <div className="grid flex-1 grid-rows-7 gap-1.5 items-center">
            <span>{locale === "vi" ? "T2" : "Mon"}</span>
            <span />
            <span>{locale === "vi" ? "T4" : "Wed"}</span>
            <span />
            <span>{locale === "vi" ? "T6" : "Fri"}</span>
            <span />
            <span>{locale === "vi" ? "CN" : "Sun"}</span>
          </div>
        </div>

        <div className="flex-1 grid grid-flow-col auto-cols-fr gap-1.5">
          {heatmapWeeks.map((week, wIdx) => {
            const firstRealDay = week.find(Boolean);
            const prevWeekFirst =
              wIdx > 0 ? heatmapWeeks[wIdx - 1].find(Boolean) : null;
            const monthChanged =
              firstRealDay &&
              (!prevWeekFirst ||
                firstRealDay.dateKey.slice(0, 7) !==
                  prevWeekFirst.dateKey.slice(0, 7));
            const monthLabel =
              monthChanged && firstRealDay
                ? parseLocalDate(firstRealDay.dateKey).toLocaleDateString(
                    locale === "vi" ? "vi-VN" : "en-US",
                    { month: "short" }
                  )
                : "";

            return (
              <div key={wIdx} className="flex flex-col gap-1.5">
                <span
                  className="h-3.5 text-[10px] leading-none truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {monthLabel}
                </span>
                <div className="grid grid-rows-7 gap-1.5">
                  {week.map((day, dIdx) => {
                    if (!day) {
                      return (
                        <div
                          key={`empty-${wIdx}-${dIdx}`}
                          className="aspect-square rounded-[4px]"
                        />
                      );
                    }
                    const level = getHeatmapLevel(day, dailyGoalSeconds);
                    const isHovered = hoveredKey === day.dateKey;
                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        onMouseEnter={() => onHover(day.dateKey)}
                        onFocus={() => onHover(day.dateKey)}
                        aria-label={`${day.dateKey}: ${formatDuration(
                          day.readingSeconds,
                          locale
                        )}`}
                        className="aspect-square w-full rounded-[4px] transition-transform cursor-pointer"
                        style={{
                          backgroundColor: HEATMAP_FILLS[level],
                          outline: isHovered ? "2px solid var(--accent)" : undefined,
                          outlineOffset: "1px",
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div
        className="flex items-center justify-end gap-1.5 text-[10px]"
        style={{ color: "var(--text-muted)" }}
      >
        <span>{t("dashActivityLess")}</span>
        {([0, 1, 2, 3, 4] as const).map((lvl) => (
          <span
            key={lvl}
            className="h-2.5 w-2.5 rounded-[3px]"
            style={{ backgroundColor: HEATMAP_FILLS[lvl] }}
          />
        ))}
        <span>{t("dashActivityMore")}</span>
      </div>
    </div>
  );
}

export function StudyActivityFooter({ visibleDays }: { visibleDays: ActivityDayPoint[] }) {
  const { t, locale } = useApp();
  const summary = useMemo(() => {
    const totalSeconds = visibleDays.reduce((sum, d) => sum + d.readingSeconds, 0);
    const goalDays = visibleDays.filter((d) => d.goalMet).length;
    const avgSeconds =
      visibleDays.length > 0 ? Math.round(totalSeconds / visibleDays.length) : 0;
    return { totalSeconds, goalDays, avgSeconds };
  }, [visibleDays]);

  return (
    <div
      className="grid grid-cols-3 gap-3 border-t pt-3.5 text-xs tabular-nums"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div>
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {t("dashActivityTotal")}
        </p>
        <p className="mt-0.5 font-semibold">
          {formatDuration(summary.totalSeconds, locale)}
        </p>
      </div>
      <div>
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {t("dashActivityDailyAvg")}
        </p>
        <p className="mt-0.5 font-semibold">
          {formatDuration(summary.avgSeconds, locale)}
        </p>
      </div>
      <div>
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {t("dashActivityGoalDays")}
        </p>
        <p className="mt-0.5 font-semibold">
          {summary.goalDays} / {visibleDays.length}
        </p>
      </div>
    </div>
  );
}
