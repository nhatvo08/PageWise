"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import React, { useState } from "react";
import { Headphones, Loader2, Sparkles, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { generateCourseAudioOverviewApi } from "../api";
import type { AudioOverviewLength, CourseStudioItem } from "../schemas";

interface AudioOverviewModalProps {
  open: boolean;
  courseId: string;
  selectedDocIds: string[];
  onClose: () => void;
  onGenerated: (item: CourseStudioItem) => void;
}

export function AudioOverviewModal({
  open,
  courseId,
  selectedDocIds,
  onClose,
  onGenerated,
}: AudioOverviewModalProps) {
  const { locale, t } = useApp();
  const { courseDefaultAudioLength } = usePreferences().knowledgeWorkspaceSettings;
  const [length, setLength] = usePreferenceDefault<AudioOverviewLength>(
    courseDefaultAudioLength === "standard" ? "medium" : courseDefaultAudioLength
  );
  const [focusPrompt, setFocusPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (generating) return;
    if (selectedDocIds.length === 0) {
      setErrorMsg(
        locale === "vi"
          ? "Vui lòng chọn ít nhất 1 nguồn tài liệu trước."
          : "Select at least 1 source document first."
      );
      return;
    }

    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await generateCourseAudioOverviewApi(courseId, {
        length,
        focusPrompt: focusPrompt.trim(),
        documentIds: selectedDocIds,
        locale,
      });
      setFocusPrompt("");
      onGenerated(res.item);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to generate Audio Overview"
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.58)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !generating) onClose();
      }}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <Headphones className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>{t("nbToolAudio")}</span>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={onClose}
            className="rounded-lg p-1 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4 text-xs">
          <p className="leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {locale === "vi"
              ? `Tạo tập Podcast 2 người dẫn đối thoại tổng hợp từ ${selectedDocIds.length} nguồn đang chọn. Tự động dùng giọng AI Studio (Gemini/OpenAI TTS) nếu có cấu hình, hoặc phát mượt qua giọng đọc trình duyệt.`
              : `Generate a 2-host podcast discussion synthesized from ${selectedDocIds.length} selected sources. Uses AI Studio multi-speaker voice (Gemini/OpenAI TTS) when available, with seamless browser voice fallback.`}
          </p>

          {errorMsg && (
            <div
              className="rounded-xl px-3 py-2"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "short" as const, label: t("nbAudioLengthShort") },
                { id: "medium" as const, label: t("nbAudioLengthMedium") },
                { id: "deep" as const, label: t("nbAudioLengthDeep") },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={generating}
                onClick={() => setLength(opt.id)}
                className="rounded-xl border px-2.5 py-2.5 text-center font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    length === opt.id
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                  borderColor:
                    length === opt.id
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  color:
                    length === opt.id ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            disabled={generating}
            value={focusPrompt}
            onChange={(e) => setFocusPrompt(e.target.value)}
            placeholder={t("nbAudioFocusPlaceholder")}
            className="w-full rounded-xl border p-3 outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={generating}
              onClick={onClose}
              className="rounded-xl border px-3.5 py-2 cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {t("cancel")}
            </button>
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>
                {generating
                  ? locale === "vi"
                    ? "Đang biên tập & tổng hợp giọng..."
                    : "Writing & synthesizing audio..."
                  : t("nbAudioGenerate")}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
