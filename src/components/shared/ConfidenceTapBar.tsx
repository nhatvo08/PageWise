"use client";

import { useApp } from "@/components/providers/AppProvider";
import type { ConfidenceLevel } from "@/lib/learning/calibration";

interface ConfidenceTapBarProps {
  value: ConfidenceLevel | null;
  onChange: (level: ConfidenceLevel) => void;
  compact?: boolean;
  label?: string;
}

export function ConfidenceTapBar({
  value,
  onChange,
  compact = false,
  label,
}: ConfidenceTapBarProps) {
  const { locale } = useApp();

  const options: Array<{ level: ConfidenceLevel; vi: string; en: string }> = [
    { level: 1, vi: "Mơ hồ", en: "Low" },
    { level: 2, vi: "Khá nhớ", en: "Mid" },
    { level: 3, vi: "Chắc chắn", en: "Sure" },
  ];

  return (
    <div
      data-testid="confidence-tap-bar"
      className={`flex flex-wrap items-center gap-1.5 ${compact ? "text-[11px]" : "text-xs"}`}
    >
      <span className="text-text-muted font-medium">
        {label ??
          (locale === "vi" ? "Mức tự tin trước khi xem:" : "Confidence:")}
      </span>
      <div className="inline-flex items-center gap-1" role="group">
        {options.map((opt) => {
          const active = value === opt.level;
          return (
            <button
              key={opt.level}
              type="button"
              data-confidence-level={opt.level}
              aria-pressed={active}
              onClick={() => onChange(opt.level)}
              className={`rounded-md border font-medium transition-colors cursor-pointer ${
                compact ? "px-2 py-0.5 text-[10.5px]" : "px-2.5 py-1 text-[11px]"
              }`}
              style={{
                backgroundColor: active
                  ? "var(--accent-soft)"
                  : "var(--bg-elevated)",
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {locale === "vi" ? opt.vi : opt.en}
            </button>
          );
        })}
      </div>
    </div>
  );
}
