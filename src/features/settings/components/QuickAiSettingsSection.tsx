"use client";

import { RotateCcw, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  DEFAULT_QUICK_AI_SETTINGS,
  QUICK_AI_LIMITS,
  type QuickAiDetailLevel,
  type QuickAiPopoverAction,
  type QuickAiSettings,
  type QuickAiTranslateLang,
} from "../quick-ai-settings";
import type { SaveIndicatorState } from "../types";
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

const DETAIL_OPTIONS: readonly QuickAiDetailLevel[] = [
  "concise",
  "complete",
  "deep",
];

const TRANSLATE_LANGS: Array<{
  value: QuickAiTranslateLang;
  vi: string;
  en: string;
}> = [
  { value: "auto", vi: "Tự động theo giao diện", en: "Auto (match UI locale)" },
  { value: "vi", vi: "Tiếng Việt", en: "Vietnamese" },
  { value: "en", vi: "Tiếng Anh", en: "English" },
  { value: "ja", vi: "Tiếng Nhật", en: "Japanese" },
  { value: "zh", vi: "Tiếng Trung (Giản thể)", en: "Chinese (Simplified)" },
  { value: "fr", vi: "Tiếng Pháp", en: "French" },
  { value: "ko", vi: "Tiếng Hàn", en: "Korean" },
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

  const updateActionTokens = (
    action: QuickAiPopoverAction,
    raw: string
  ) => {
    const trimmed = raw.trim();
    const value =
      trimmed === ""
        ? null
        : Math.min(
            QUICK_AI_LIMITS.MAX_MAX_TOKENS,
            Math.max(QUICK_AI_LIMITS.MIN_MAX_TOKENS, Math.round(Number(trimmed) || 0))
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
      {/* Header */}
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

      {/* Token limits */}
      <div className="space-y-3 border-t pt-5" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">{t("quickAiTokensTitle")}</h3>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {t("quickAiTokensDesc")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
              {t("quickAiDefaultMaxTokens")}:
            </span>
            <input
              type="number"
              min={QUICK_AI_LIMITS.MIN_MAX_TOKENS}
              max={QUICK_AI_LIMITS.MAX_MAX_TOKENS}
              step={256}
              value={settings.defaultMaxTokens}
              onChange={(e) =>
                update({
                  defaultMaxTokens: Math.min(
                    QUICK_AI_LIMITS.MAX_MAX_TOKENS,
                    Math.max(
                      QUICK_AI_LIMITS.MIN_MAX_TOKENS,
                      Math.round(Number(e.target.value) || DEFAULT_QUICK_AI_SETTINGS.defaultMaxTokens)
                    )
                  ),
                })
              }
              className="w-24 rounded-lg border px-2.5 py-1 text-xs font-mono outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {ACTION_KEYS.map((key) => (
            <label
              key={key}
              className="rounded-lg border p-2.5 space-y-1.5"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span className="block text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
                {actionLabel[key]}
              </span>
              <input
                type="number"
                min={QUICK_AI_LIMITS.MIN_MAX_TOKENS}
                max={QUICK_AI_LIMITS.MAX_MAX_TOKENS}
                step={256}
                placeholder={String(settings.defaultMaxTokens)}
                value={settings.actionMaxTokens[key] ?? ""}
                onChange={(e) => updateActionTokens(key, e.target.value)}
                className="w-full rounded-md border px-2 py-1 text-xs font-mono outline-none"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </label>
          ))}
        </div>
      </div>

      {/* Detail level & Translate target */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 border-t pt-5" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold">{t("quickAiDetailTitle")}</h3>
          <div className="grid grid-cols-1 gap-2">
            {DETAIL_OPTIONS.map((opt) => {
              const active = settings.detailLevel === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => update({ detailLevel: opt }, true)}
                  className="rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  <div
                    className="text-xs font-semibold"
                    style={{
                      color: active ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    {detailLabel[opt].title}
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {detailLabel[opt].desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold">
              {t("quickAiTranslateLang")}
            </label>
            <select
              value={settings.translateTargetLang}
              onChange={(e) =>
                update(
                  { translateTargetLang: e.target.value as QuickAiTranslateLang },
                  true
                )
              }
              className="w-full rounded-lg border px-3 py-2 text-xs font-medium outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {TRANSLATE_LANGS.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {locale === "vi" ? lang.vi : lang.en}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">{t("quickAiMaxSelectedChars")}</span>
              <span className="font-mono" style={{ color: "var(--accent)" }}>
                {settings.maxSelectedChars.toLocaleString()}
              </span>
            </div>
            <input
              type="range"
              min={QUICK_AI_LIMITS.MIN_SELECTED_CHARS}
              max={QUICK_AI_LIMITS.MAX_SELECTED_CHARS}
              step={500}
              value={settings.maxSelectedChars}
              onChange={(e) =>
                update({ maxSelectedChars: Number(e.target.value) })
              }
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">{t("quickAiMaxContextChars")}</span>
              <span className="font-mono" style={{ color: "var(--accent)" }}>
                {settings.maxContextChars.toLocaleString()}
              </span>
            </div>
            <input
              type="range"
              min={QUICK_AI_LIMITS.MIN_CONTEXT_CHARS}
              max={QUICK_AI_LIMITS.MAX_CONTEXT_CHARS}
              step={500}
              value={settings.maxContextChars}
              onChange={(e) =>
                update({ maxContextChars: Number(e.target.value) })
              }
              className="w-full accent-[var(--accent)]"
            />
          </div>
        </div>
      </div>

      {/* Card appearance & behavior */}
      <div className="space-y-4 border-t pt-5" style={{ borderColor: "var(--border-subtle)" }}>
        <h3 className="text-sm font-semibold">{t("quickAiCardUxTitle")}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">{t("quickAiFontSize")}</span>
              <span className="font-mono" style={{ color: "var(--accent)" }}>
                {settings.fontSize}px
              </span>
            </div>
            <input
              type="range"
              min={QUICK_AI_LIMITS.MIN_FONT_SIZE}
              max={QUICK_AI_LIMITS.MAX_FONT_SIZE}
              step={0.5}
              value={settings.fontSize}
              onChange={(e) => update({ fontSize: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">{t("quickAiBgOpacity")}</span>
              <span className="font-mono" style={{ color: "var(--accent)" }}>
                {settings.bgOpacity}%
              </span>
            </div>
            <input
              type="range"
              min={QUICK_AI_LIMITS.MIN_BG_OPACITY}
              max={QUICK_AI_LIMITS.MAX_BG_OPACITY}
              step={1}
              value={settings.bgOpacity}
              onChange={(e) => update({ bgOpacity: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <label
            className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <input
              type="checkbox"
              checked={settings.closeOnEscape}
              onChange={(e) =>
                update({ closeOnEscape: e.target.checked }, true)
              }
              className="accent-[var(--accent)]"
            />
            <span>{t("quickAiCloseOnEscape")}</span>
          </label>

          <label
            className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <input
              type="checkbox"
              checked={settings.bgBlur}
              onChange={(e) => update({ bgBlur: e.target.checked }, true)}
              className="accent-[var(--accent)]"
            />
            <span>{t("quickAiBgBlur")}</span>
          </label>
        </div>
      </div>

      {/* Visible popover buttons */}
      <div className="space-y-3 border-t pt-5" style={{ borderColor: "var(--border-subtle)" }}>
        <div>
          <h3 className="text-sm font-semibold">
            {t("quickAiVisibleActionsTitle")}
          </h3>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            {t("quickAiVisibleActionsDesc")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {ACTION_KEYS.map((key) => {
            const checked = settings.visibleActions[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleVisibleAction(key)}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: checked
                    ? "var(--accent-soft)"
                    : "var(--bg-primary)",
                  borderColor: checked
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: checked ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                <span>{checked ? "✓" : "○"}</span>
                <span>{actionLabel[key]}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
