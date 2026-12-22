"use client";

import React from "react";
import { Eye, RotateCcw, Sparkles } from "lucide-react";
import type { ThemeMode } from "@/components/providers/AppProvider";
import {
  getChatAccentCssVars,
  getChatFontCssFamily,
  type ChatAppearanceSettings,
  type ChatMessageDensity,
} from "../../chat-settings-types";

export function ChatAppearancePreviewCard({
  appearance: ap,
  density,
  theme,
  locale,
  onReset,
}: {
  appearance: ChatAppearanceSettings;
  density: ChatMessageDensity;
  theme: ThemeMode;
  locale: "vi" | "en";
  onReset: () => void;
}) {
  const isVi = locale === "vi";
  const previewAccentVars = getChatAccentCssVars(ap.accentPreset, theme);
  const previewFont = getChatFontCssFamily(ap.fontFamily);
  const userUsesAccentFill = ap.accentPreset !== "default" && ap.messageStyle === "bubble";

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi ? "Xem trước trực tiếp" : "Live Preview"}
          </span>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
          style={{ color: "var(--text-muted)" }}
        >
          <RotateCcw className="h-3 w-3" />
          <span>{isVi ? "Đặt lại mặc định" : "Reset defaults"}</span>
        </button>
      </div>

      <div
        className={`rounded-2xl border p-4 ${
          density === "compact" ? "space-y-2.5" : "space-y-4"
        }`}
        style={{
          ...(previewAccentVars as React.CSSProperties | undefined),
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          fontFamily: previewFont,
        }}
      >
        <div
          className={
            ap.messageStyle === "flat"
              ? "flex flex-col items-start"
              : "flex flex-col items-end"
          }
        >
          <div
            className={
              ap.messageStyle === "flat"
                ? "w-full rounded-xl px-3 py-2 border-l-2"
                : ap.messageStyle === "card"
                  ? "max-w-[88%] rounded-2xl border px-3.5 py-2.5 shadow-xs"
                  : "max-w-[85%] rounded-3xl border px-3.5 py-2"
            }
            style={{
              fontSize: `${ap.fontSize}px`,
              lineHeight: ap.lineHeight,
              backgroundColor: userUsesAccentFill
                ? "var(--accent-soft)"
                : ap.messageStyle === "flat"
                  ? "var(--bg-secondary)"
                  : "var(--bg-elevated)",
              borderColor:
                ap.messageStyle === "flat"
                  ? "var(--accent)"
                  : userUsesAccentFill
                    ? "var(--accent)"
                    : "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {isVi
              ? "Tóm tắt nguyên lý hoạt động của Spaced Repetition trong 1 câu?"
              : "Summarize how Spaced Repetition works in one sentence?"}
          </div>
        </div>

        <div
          className={
            ap.messageStyle === "card"
              ? "rounded-2xl border p-3.5 space-y-2 shadow-xs"
              : "space-y-1.5"
          }
          style={
            ap.messageStyle === "card"
              ? {
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }
              : undefined
          }
        >
          {(ap.showAvatars || ap.showModelBadge) && (
            <div className="flex items-center gap-2 text-xs">
              {ap.showAvatars && (
                <div
                  className="flex h-5 w-5 items-center justify-center rounded-full shrink-0"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  <Sparkles className="h-3 w-3" />
                </div>
              )}
              {ap.showModelBadge && (
                <>
                  <span className="font-semibold">gemini-2.5-pro</span>
                  <span
                    className="text-[10.5px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Google AI
                  </span>
                </>
              )}
            </div>
          )}
          <div
            className={
              ap.showAvatars && ap.messageStyle !== "card" ? "pl-7" : ""
            }
            style={{
              fontSize: `${ap.fontSize}px`,
              lineHeight: ap.lineHeight,
              color: "var(--text-primary)",
            }}
          >
            {isVi
              ? "Ôn tập ngay trước thời điểm não sắp quên giúp củng cố trí nhớ dài hạn với số lần lặp ít nhất."
              : "Reviewing information right before you forget it strengthens long-term retention with minimal repetition."}
          </div>
          {ap.showTokenUsage && (
            <div
              className={`text-[10px] font-mono ${
                ap.showAvatars && ap.messageStyle !== "card" ? "pl-7" : ""
              }`}
              style={{ color: "var(--text-muted)" }}
            >
              1.2s · 184 tok
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
