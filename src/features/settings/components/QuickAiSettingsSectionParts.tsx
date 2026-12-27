"use client";

import { useApp } from "@/components/providers/AppProvider";
import {
  DEFAULT_QUICK_AI_SETTINGS,
  QUICK_AI_LIMITS,
  type QuickAiPopoverAction,
  type QuickAiSettings,
} from "../quick-ai-settings";

type QuickAiUpdateFn = (
  patch: Partial<QuickAiSettings>,
  immediate?: boolean
) => void;

export function QuickAiTokenLimitsPanel({
  settings,
  actionKeys,
  actionLabel,
  update,
  onUpdateActionTokens,
}: {
  settings: QuickAiSettings;
  actionKeys: readonly QuickAiPopoverAction[];
  actionLabel: Record<QuickAiPopoverAction, string>;
  update: QuickAiUpdateFn;
  onUpdateActionTokens: (action: QuickAiPopoverAction, raw: string) => void;
}) {
  const { t } = useApp();

  return (
    <div
      className="space-y-3 border-t pt-5"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{t("quickAiTokensTitle")}</h3>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            {t("quickAiTokensDesc")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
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
                    Math.round(
                      Number(e.target.value) ||
                        DEFAULT_QUICK_AI_SETTINGS.defaultMaxTokens
                    )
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
        {actionKeys.map((key) => (
          <label
            key={key}
            className="rounded-lg border p-2.5 space-y-1.5"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <span
              className="block text-[11px] font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              {actionLabel[key]}
            </span>
            <input
              type="number"
              min={QUICK_AI_LIMITS.MIN_MAX_TOKENS}
              max={QUICK_AI_LIMITS.MAX_MAX_TOKENS}
              step={256}
              placeholder={String(settings.defaultMaxTokens)}
              value={settings.actionMaxTokens[key] ?? ""}
              onChange={(e) => onUpdateActionTokens(key, e.target.value)}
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
  );
}

export function QuickAiCardUxPanel({
  settings,
  update,
}: {
  settings: QuickAiSettings;
  update: QuickAiUpdateFn;
}) {
  const { t } = useApp();

  return (
    <div
      className="space-y-4 border-t pt-5"
      style={{ borderColor: "var(--border-subtle)" }}
    >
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
            onChange={(e) => update({ closeOnEscape: e.target.checked }, true)}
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
  );
}

export function QuickAiVisibleActionsPanel({
  settings,
  actionKeys,
  actionLabel,
  onToggleVisibleAction,
}: {
  settings: QuickAiSettings;
  actionKeys: readonly QuickAiPopoverAction[];
  actionLabel: Record<QuickAiPopoverAction, string>;
  onToggleVisibleAction: (action: QuickAiPopoverAction) => void;
}) {
  const { t } = useApp();

  return (
    <div
      className="space-y-3 border-t pt-5"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div>
        <h3 className="text-sm font-semibold">
          {t("quickAiVisibleActionsTitle")}
        </h3>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          {t("quickAiVisibleActionsDesc")}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {actionKeys.map((key) => {
          const checked = settings.visibleActions[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => onToggleVisibleAction(key)}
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
  );
}
