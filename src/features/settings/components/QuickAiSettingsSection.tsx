"use client";

import { RotateCcw, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  DEFAULT_QUICK_AI_SETTINGS,
  QUICK_AI_LIMITS,
  type QuickAiDetailLevel,
  type QuickAiPopoverAction,
  type QuickAiSettings,
} from "../quick-ai-settings";
import type { SaveIndicatorState } from "../types";
import {
  QuickAiCardUxPanel,
  QuickAiTokenLimitsPanel,
  QuickAiVisibleActionsPanel,
} from "./QuickAiSettingsSectionParts";
import { QuickModelPicker } from "./QuickModelPicker";
import { SaveStatusBadge } from "./SaveStatusBadge";

interface QuickAiSettingsSectionProps {
  settings: QuickAiSettings;
  saveStatus: SaveIndicatorState;
  onChange: (next: QuickAiSettings, immediate?: boolean) => void;
}

const ACTION_KEYS: readonly QuickAiPopoverAction[] = [
  "explain",
  "summarize",
  "translate",
  "ask",
  "flashcard",
];

export function QuickAiSettingsSection({
  settings,
  saveStatus,
  onChange,
}: QuickAiSettingsSectionProps) {
  const { t, locale } = useApp();

  const actionLabel: Record<QuickAiPopoverAction, string> = {
    explain: t("actionExplain"),
    summarize: t("actionSummarize"),
    translate: t("actionTranslate"),
    ask: t("actionAskAi"),
    flashcard: t("actionFlashcard"),
  };

  const detailLabel: Record<QuickAiDetailLevel, { title: string; desc: string }> = {
    concise: {
      title: locale === "vi" ? "Ngắn gọn" : "Concise",
      desc:
        locale === "vi"
          ? "Súc tích, đi thẳng vào ý chính"
          : "Crisp and straight to the point",
    },
    complete: {
      title: locale === "vi" ? "Đầy đủ trọn vẹn" : "Complete",
      desc:
        locale === "vi"
          ? "Rõ ràng, mạch lạc, không cụt ý"
          : "Clear, thorough, never abruptly cut off",
    },
    deep: {
      title: locale === "vi" ? "Chuyên sâu" : "Deep Dive",
      desc:
        locale === "vi"
          ? "Phân tích kỹ bản chất & nhiều ví dụ"
          : "In-depth analysis with rich examples",
    },
  };

  const update = (patch: Partial<QuickAiSettings>, immediate = false) => {
    onChange({ ...settings, ...patch }, immediate);
  };

  const updateActionTokens = (action: QuickAiPopoverAction, raw: string) => {
    const trimmed = raw.trim();
    const value =
      trimmed === ""
        ? null
        : Math.min(
            QUICK_AI_LIMITS.MAX_MAX_TOKENS,
            Math.max(
              QUICK_AI_LIMITS.MIN_MAX_TOKENS,
              Math.round(Number(trimmed) || 0)
            )
          );
    update({
      actionMaxTokens: {
        ...settings.actionMaxTokens,
        [action]: value,
      },
    });
  };

  const toggleVisibleAction = (action: QuickAiPopoverAction) => {
    const enabledCount = ACTION_KEYS.filter(
      (k) => settings.visibleActions[k]
    ).length;
    if (settings.visibleActions[action] && enabledCount <= 1) return;
    update(
      {
        visibleActions: {
          ...settings.visibleActions,
          [action]: !settings.visibleActions[action],
        },
      },
      true
    );
  };

  const resetDefaults = () => {
    onChange(
      {
        ...DEFAULT_QUICK_AI_SETTINGS,
        actionMaxTokens: { ...DEFAULT_QUICK_AI_SETTINGS.actionMaxTokens },
        visibleActions: { ...DEFAULT_QUICK_AI_SETTINGS.visibleActions },
      },
      true
    );
  };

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
          <div
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">{t("quickAiTitle")}</h2>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--text-secondary)" }}
            >
              {t("quickAiSubtitle")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SaveStatusBadge status={saveStatus} />
          <button
            type="button"
            onClick={resetDefaults}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{locale === "vi" ? "Mặc định" : "Reset"}</span>
          </button>
        </div>
      </div>

      <QuickAiTokenLimitsPanel
        settings={settings}
        actionKeys={ACTION_KEYS}
        actionLabel={actionLabel}
        update={update}
        onUpdateActionTokens={updateActionTokens}
      />

      <QuickModelPicker {...{ t, settings, update, detailLabel, locale }} />

      <QuickAiCardUxPanel settings={settings} update={update} />

      <QuickAiVisibleActionsPanel
        settings={settings}
        actionKeys={ACTION_KEYS}
        actionLabel={actionLabel}
        onToggleVisibleAction={toggleVisibleAction}
      />
    </section>
  );
}
