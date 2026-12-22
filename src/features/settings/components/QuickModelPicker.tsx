"use client";

import { useApp } from "@/components/providers/AppProvider";
import {
  QUICK_AI_LIMITS, type QuickAiDetailLevel, type QuickAiSettings, type QuickAiTranslateLang,
} from "../quick-ai-settings";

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

interface QuickModelPickerProps {
  t: ReturnType<typeof useApp>["t"];
  settings: QuickAiSettings;
  update: (patch: Partial<QuickAiSettings>, immediate?: boolean) => void;
  detailLabel: Record<QuickAiDetailLevel, { title: string; desc: string; }>;
  locale: "vi" | "en";
}

export function QuickModelPicker({ t, settings, update, detailLabel, locale }: QuickModelPickerProps) {
  return (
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
  );
}
