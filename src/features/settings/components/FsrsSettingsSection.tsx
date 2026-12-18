"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Clock, Layers } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { FSRS_PRESETS } from "../catalog";
import type { SaveIndicatorState } from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";

interface FsrsSettingsSectionProps {
  dailyGoalMinutes: number;
  dailyNewLimit: number;
  dailyReviewLimit: number;
  leechThreshold: number;
  burySiblings: boolean;
  saveStatus: SaveIndicatorState;
  onDailyGoalChange: (v: number, immediate?: boolean) => void;
  onDailyNewLimitChange: (v: number) => void;
  onDailyReviewLimitChange: (v: number) => void;
  onLeechThresholdChange: (v: number) => void;
  onBurySiblingsChange: (v: boolean) => void;
  onApplyPreset: (preset: (typeof FSRS_PRESETS)[number]) => void;
}

const DAILY_GOAL_CHIPS = [15, 30, 45, 60, 90] as const;

function IntegerSettingInput({
  value,
  min,
  max,
  fallback,
  onCommit,
  className,
  style,
}: {
  value: number;
  min: number;
  max: number;
  fallback: number;
  onCommit: (next: number) => void;
  className: string;
  style: CSSProperties;
}) {
  const [draft, setDraft] = useState(String(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(String(value));
    }
  }, [value]);

  return (
    <input
      type="number"
      step={1}
      min={min}
      max={max}
      value={draft}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const trimmed = raw.trim();
        if (!trimmed) return;
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed)) return;
        const intVal = Math.trunc(parsed);
        if (intVal >= min && intVal <= max) {
          onCommit(intVal);
        }
      }}
      onBlur={() => {
        focusedRef.current = false;
        const trimmed = draft.trim();
        const parsed = trimmed ? Number(trimmed) : NaN;
        const safeFallback = Math.max(
          min,
          Math.min(max, Number.isFinite(value) ? Math.trunc(value) : fallback)
        );
        const clamped = Number.isFinite(parsed)
          ? Math.max(min, Math.min(max, Math.trunc(parsed)))
          : safeFallback;
        setDraft(String(clamped));
        if (clamped !== value) {
          onCommit(clamped);
        }
      }}
      className={className}
      style={style}
    />
  );
}

export function FsrsSettingsSection({
  dailyGoalMinutes,
  dailyNewLimit,
  dailyReviewLimit,
  leechThreshold,
  burySiblings,
  saveStatus,
  onDailyGoalChange,
  onDailyNewLimitChange,
  onDailyReviewLimitChange,
  onLeechThresholdChange,
  onBurySiblingsChange,
  onApplyPreset,
}: FsrsSettingsSectionProps) {
  const { t, locale } = useApp();

  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-6"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Layers
            className="h-5 w-5 mt-0.5 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <div>
            <h2 className="text-base font-semibold">{t("fsrsSettingsTitle")}</h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
              {t("fsrsSettingsSubtitle")}
            </p>
          </div>
        </div>
        <SaveStatusBadge status={saveStatus} />
      </div>

      {/* Daily Study Goal */}
      <div
        className="rounded-xl border p-4 space-y-3"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span className="text-xs font-semibold">{t("dailyGoalLabel")}</span>
          </div>
          <div className="flex items-center gap-2">
            <IntegerSettingInput
              min={5}
              max={480}
              fallback={30}
              value={dailyGoalMinutes}
              onCommit={(v) => onDailyGoalChange(v)}
              className="w-24 rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none text-right"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
              {locale === "vi" ? "phút" : "min"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] mr-1" style={{ color: "var(--text-muted)" }}>
            {t("dailyGoalQuickLabel")}:
          </span>
          {DAILY_GOAL_CHIPS.map((minutes) => {
            const active = dailyGoalMinutes === minutes;
            return (
              <button
                key={minutes}
                type="button"
                onClick={() => onDailyGoalChange(minutes, true)}
                className="rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-elevated)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {minutes} {locale === "vi" ? "phút" : "m"}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick FSRS Intensity Presets */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold">
          {t("fsrsPresetsTitle")}
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {FSRS_PRESETS.map((preset) => {
            const matches =
              dailyNewLimit === preset.dailyNewLimit &&
              dailyReviewLimit === preset.dailyReviewLimit &&
              leechThreshold === preset.leechThreshold;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset)}
                className="text-left rounded-xl border p-3.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: matches
                    ? "var(--accent-soft)"
                    : "var(--bg-primary)",
                  borderColor: matches ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <div
                  className="text-xs font-semibold"
                  style={{
                    color: matches ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  {locale === "vi" ? preset.labelVi : preset.labelEn}
                </div>
                <div
                  className="mt-1 text-[11px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {locale === "vi" ? preset.descVi : preset.descEn}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* FSRS Numeric Limits */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <label className="block space-y-1.5 text-xs">
          <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
            {t("fsrsDailyNewLabel")}
          </span>
          <IntegerSettingInput
            min={0}
            max={500}
            fallback={20}
            value={dailyNewLimit}
            onCommit={onDailyNewLimitChange}
            className="w-full rounded-lg border px-3 py-2 text-sm font-mono outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </label>

        <label className="block space-y-1.5 text-xs">
          <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
            {t("fsrsDailyReviewLabel")}
          </span>
          <IntegerSettingInput
            min={1}
            max={2000}
            fallback={150}
            value={dailyReviewLimit}
            onCommit={onDailyReviewLimitChange}
            className="w-full rounded-lg border px-3 py-2 text-sm font-mono outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </label>

        <label className="block space-y-1.5 text-xs">
          <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
            {t("fsrsLeechThresholdLabel")}
          </span>
          <IntegerSettingInput
            min={2}
            max={30}
            fallback={5}
            value={leechThreshold}
            onCommit={onLeechThresholdChange}
            className="w-full rounded-lg border px-3 py-2 text-sm font-mono outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </label>
      </div>

      {/* Bury Siblings */}
      <label
        className="flex items-start gap-3 rounded-xl border p-3.5 text-xs cursor-pointer"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <input
          type="checkbox"
          checked={burySiblings}
          onChange={(e) => onBurySiblingsChange(e.target.checked)}
          className="mt-0.5 accent-[var(--accent)]"
        />
        <span>
          <span className="font-semibold block">{t("fsrsBurySiblingsLabel")}</span>
          <span
            className="mt-0.5 block leading-relaxed"
            style={{ color: "var(--text-secondary)" }}
          >
            {t("fsrsBurySiblingsDesc")}
          </span>
        </span>
      </label>
    </section>
  );
}
