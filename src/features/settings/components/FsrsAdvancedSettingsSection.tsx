"use client";

import React from "react";
import { Gauge, RotateCcw, SlidersHorizontal } from "lucide-react";
import {
  DEFAULT_FSRS_ADVANCED_SETTINGS,
  type FsrsAdvancedSettings,
  type FsrsLeechAction,
  type QuizDifficultyDefault,
} from "../domain-settings-types";
import type { SaveIndicatorState } from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";

export interface FsrsAdvancedSettingsSectionProps {
  locale: "vi" | "en";
  settings: FsrsAdvancedSettings;
  saveStatus: SaveIndicatorState;
  onChange: (next: FsrsAdvancedSettings, immediate?: boolean) => void;
}

export function FsrsAdvancedSettingsSection({
  locale,
  settings,
  saveStatus,
  onChange,
}: FsrsAdvancedSettingsSectionProps) {
  const isVi = locale === "vi";
  const patch = (partial: Partial<FsrsAdvancedSettings>, immediate = false) =>
    onChange({ ...settings, ...partial }, immediate);

  return (
    <div className="space-y-5">
      <section
        className="rounded-xl border p-5 sm:p-6 space-y-4"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <SlidersHorizontal className="h-4 w-4 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
            <div>
              <h2 className="text-base font-semibold">
                {isVi ? "Thuật toán FSRS-6 chuyên sâu" : "Advanced FSRS-6 Parameters"}
              </h2>
              <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                {isVi
                  ? "Điều chỉnh tỷ lệ ghi nhớ mục tiêu, khoảng cách tối đa, Fuzz, Short-term và trọng số tùy chỉnh."
                  : "Fine-tune desired retention, maximum interval, fuzzing, short-term steps, and custom weights."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SaveStatusBadge status={saveStatus} />
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_FSRS_ADVANCED_SETTINGS }, true)}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer hover:bg-[var(--bg-secondary)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              <RotateCcw className="h-3 w-3" />
              <span>{isVi ? "Mặc định" : "Reset"}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
                {isVi ? "Request retention" : "Desired retention"}
              </span>
              <span className="font-mono font-semibold" style={{ color: "var(--accent)" }}>
                {Math.round(settings.requestRetention * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.7}
              max={0.99}
              step={0.01}
              value={settings.requestRetention}
              onChange={(e) => patch({ requestRetention: Number(e.target.value) })}
              className="w-full accent-[var(--accent)] mt-1.5"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Khoảng cách tối đa (ngày)" : "Max interval (days)"}
            </span>
            <input
              type="number"
              min={30}
              max={36500}
              value={settings.maximumInterval}
              onChange={(e) => patch({ maximumInterval: Math.max(30, Math.min(36500, Math.trunc(Number(e.target.value) || 36500))) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Hành động với thẻ Leech" : "Leech card action"}
            </span>
            <select
              value={settings.leechAction}
              onChange={(e) => patch({ leechAction: e.target.value as FsrsLeechAction }, true)}
              className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            >
              <option value="flag">{isVi ? "Gắn cờ cảnh báo" : "Flag warning"}</option>
              <option value="tag">{isVi ? "Gắn nhãn leech" : "Add leech tag"}</option>
              <option value="suspend">{isVi ? "Tạm ngưng (Suspend)" : "Suspend card"}</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <label
            className="rounded-lg border p-3 flex items-center gap-2 cursor-pointer"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <input
              type="checkbox"
              checked={settings.enableFuzz}
              onChange={(e) => patch({ enableFuzz: e.target.checked }, true)}
              className="accent-[var(--accent)]"
            />
            <span className="font-medium">{isVi ? "Bật Fuzz (rải ngẫu nhiên ngày ôn)" : "Enable fuzz factor"}</span>
          </label>
          <label
            className="rounded-lg border p-3 flex items-center gap-2 cursor-pointer"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <input
              type="checkbox"
              checked={settings.enableShortTerm}
              onChange={(e) => patch({ enableShortTerm: e.target.checked }, true)}
              className="accent-[var(--accent)]"
            />
            <span className="font-medium">{isVi ? "Bật bước học ngắn hạn (Short-term)" : "Enable short-term scheduling"}</span>
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Trọng số FSRS-6 tùy chỉnh (tùy chọn · 17/19/21 số)" : "Custom FSRS-6 weights (optional · 17/19/21 numbers)"}
          </span>
          <input
            value={settings.customWeights}
            onChange={(e) => patch({ customWeights: e.target.value })}
            placeholder={isVi ? "Để trống để dùng trọng số mặc định chuẩn của ts-fsrs..." : "Leave blank to use ts-fsrs defaults..."}
            className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          />
        </label>
      </section>

      <section
        className="rounded-xl border p-5 sm:p-6 space-y-4"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2">
          <Gauge className="h-4 w-4" style={{ color: "var(--accent)" }} />
          <h3 className="text-sm font-semibold">
            {isVi ? "Mastery Decay, Study Plan & Mặc định Quiz" : "Mastery Decay, Study Plan & Quiz Defaults"}
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Ngày ân hạn Quiz decay" : "Quiz decay grace days"}
            </span>
            <input
              type="number"
              min={0}
              max={90}
              value={settings.quizDecayGraceDays}
              onChange={(e) => patch({ quizDecayGraceDays: Math.max(0, Math.min(90, Math.trunc(Number(e.target.value) || 0))) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Tốc độ giảm mỗi ngày" : "Decay rate / day"}
            </span>
            <input
              type="number"
              min={0}
              max={0.05}
              step={0.001}
              value={settings.quizDecayRatePerDay}
              onChange={(e) => patch({ quizDecayRatePerDay: Math.max(0, Math.min(0.05, Number(e.target.value) || 0)) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Mức sàn decay (0.1–1.0)" : "Decay floor (0.1–1.0)"}
            </span>
            <input
              type="number"
              min={0.1}
              max={1}
              step={0.02}
              value={settings.quizDecayFloor}
              onChange={(e) => patch({ quizDecayFloor: Math.max(0.1, Math.min(1, Number(e.target.value) || 0.72)) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Số bước tối đa / kế hoạch ngày" : "Max steps / daily plan"}
            </span>
            <input
              type="number"
              min={1}
              max={8}
              value={settings.studyPlanMaxSteps}
              onChange={(e) => patch({ studyPlanMaxSteps: Math.max(1, Math.min(8, Math.trunc(Number(e.target.value) || 4))) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Phút ước tính mỗi thẻ" : "Est. minutes per card"}
            </span>
            <input
              type="number"
              min={0.2}
              max={3}
              step={0.1}
              value={settings.studyPlanMinutesPerCard}
              onChange={(e) => patch({ studyPlanMinutesPerCard: Math.max(0.2, Math.min(3, Number(e.target.value) || 0.7)) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Số câu Quiz mặc định" : "Default quiz questions"}
            </span>
            <input
              type="number"
              min={3}
              max={12}
              value={settings.quizDefaultCount}
              onChange={(e) => patch({ quizDefaultCount: Math.max(3, Math.min(12, Math.trunc(Number(e.target.value) || 6))) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
        </div>

        <label className="block max-w-xs space-y-1 text-xs">
          <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Độ khó Quiz mặc định" : "Default quiz difficulty"}
          </span>
          <select
            value={settings.quizDefaultDifficulty}
            onChange={(e) => patch({ quizDefaultDifficulty: e.target.value as QuizDifficultyDefault }, true)}
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <option value="mixed">{isVi ? "Hỗn hợp" : "Mixed"}</option>
            <option value="easy">{isVi ? "Dễ" : "Easy"}</option>
            <option value="medium">{isVi ? "Trung bình" : "Medium"}</option>
            <option value="hard">{isVi ? "Khó" : "Hard"}</option>
          </select>
        </label>
      </section>
    </div>
  );
}
