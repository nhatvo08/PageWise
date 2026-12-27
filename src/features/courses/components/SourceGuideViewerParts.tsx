"use client";

import React from "react";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseSourceGuide, CourseSourcePassagePreview } from "../schemas";

function renderHighlightedPassage(content: string, snippet: string) {
  if (!content) return null;
  const cleanSnippet = snippet.trim();
  if (!cleanSnippet || cleanSnippet.length < 12) {
    return <p className="whitespace-pre-wrap leading-relaxed">{content}</p>;
  }

  const probe = cleanSnippet.replace(/^\.{2,3}|\.{2,3}$/g, "").trim();
  const idx = probe ? content.toLowerCase().indexOf(probe.slice(0, 48).toLowerCase()) : -1;

  if (idx === -1) {
    return <p className="whitespace-pre-wrap leading-relaxed">{content}</p>;
  }

  const matchLen = Math.min(probe.length, content.length - idx);
  return (
    <p className="whitespace-pre-wrap leading-relaxed">
      {content.slice(0, idx)}
      <mark
        className="rounded px-1 py-0.5 font-medium"
        style={{ backgroundColor: "rgba(250, 204, 21, 0.32)", color: "var(--text-primary)" }}
      >
        {content.slice(idx, idx + matchLen)}
      </mark>
      {content.slice(idx + matchLen)}
    </p>
  );
}

interface SourceGuideBoxProps {
  preview: CourseSourcePassagePreview;
  guide: CourseSourceGuide | null;
  generatingGuide: boolean;
  guideError: string | null;
  onGenerateGuide: (force: boolean) => void;
  onAskQuestion: (question: string) => void;
}

export function SourceGuideBox({
  preview,
  guide,
  generatingGuide,
  guideError,
  onGenerateGuide,
  onAskQuestion,
}: SourceGuideBoxProps) {
  const { locale, t } = useApp();

  return (
    <div
      className="rounded-xl border p-3 space-y-2.5 text-xs"
      style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{t("nbSourceGuideTitle")}</span>
        </span>
        <button
          type="button"
          disabled={generatingGuide}
          onClick={() => onGenerateGuide(Boolean(guide))}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
        >
          {generatingGuide ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <RefreshCw className="h-3 w-3" />
          )}
          <span>{guide ? t("nbRegenerateGuide") : t("nbGenerateSourceGuide")}</span>
        </button>
      </div>

      {guideError && (
        <div
          className="rounded-lg px-2.5 py-2 text-[11px]"
          style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
        >
          {guideError}
        </div>
      )}

      {guide ? (
        <div className="space-y-2.5">
          <p className="leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {guide.summary}
          </p>
          {guide.keyTopics.length > 0 && (
            <div className="space-y-1">
              <div
                className="text-[10px] font-semibold uppercase"
                style={{ color: "var(--text-muted)" }}
              >
                {t("nbKeyTopics")}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {guide.keyTopics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() =>
                      onAskQuestion(
                        locale === "vi"
                          ? `Giải thích chi tiết chủ đề "${topic}" trong tài liệu "${preview.documentTitle}" và liên hệ với các nguồn khác.`
                          : `Explain "${topic}" from "${preview.documentTitle}" in detail and connect it with other sources.`
                      )
                    }
                    className="rounded-full border px-2 py-0.5 text-[11px] cursor-pointer hover:opacity-80"
                    style={{
                      backgroundColor: "var(--bg-secondary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </div>
          )}
          {guide.keyQuestions.length > 0 && (
            <div className="space-y-1">
              <div
                className="text-[10px] font-semibold uppercase"
                style={{ color: "var(--text-muted)" }}
              >
                {t("nbExploreQuestions")}
              </div>
              <div className="space-y-1">
                {guide.keyQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onAskQuestion(q)}
                    className="block w-full rounded-lg border px-2.5 py-1.5 text-left text-[11px] cursor-pointer hover:opacity-85"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {locale === "vi"
            ? "Nhấn tạo Source Guide để AI tóm tắt nhanh trọng tâm và các chủ đề chính của nguồn này."
            : "Click Generate Source Guide for an instant AI summary, key topics, and questions for this source."}
        </p>
      )}
    </div>
  );
}

interface SourcePassagePreviewProps {
  preview: CourseSourcePassagePreview;
  unitIndex: number;
  query?: string;
  onChangeUnit: (updater: (u: number) => number) => void;
}

export function SourcePassagePreview({
  preview,
  unitIndex,
  query,
  onChangeUnit,
}: SourcePassagePreviewProps) {
  const { locale, t } = useApp();

  return (
    <div
      className="rounded-xl border p-3 space-y-2 text-xs"
      style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold truncate">
            {t("nbPassagePreview")} · {preview.unitLabel}
          </div>
          {preview.heading && (
            <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
              {preview.heading}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={unitIndex <= 1}
            onClick={() => onChangeUnit((u) => Math.max(1, u - 1))}
            className="rounded-md border p-1 cursor-pointer disabled:opacity-40"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="text-[11px] px-1" style={{ color: "var(--text-muted)" }}>
            {unitIndex}/{preview.totalUnits}
          </span>
          <button
            type="button"
            disabled={unitIndex >= preview.totalUnits}
            onClick={() => onChangeUnit((u) => Math.min(preview.totalUnits, u + 1))}
            className="rounded-md border p-1 cursor-pointer disabled:opacity-40"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        className="max-h-[420px] overflow-y-auto rounded-lg p-2.5 text-[12px]"
        style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text-primary)" }}
      >
        {preview.content ? (
          renderHighlightedPassage(preview.content, query || preview.highlightSnippet)
        ) : (
          <p style={{ color: "var(--text-muted)" }}>
            {locale === "vi"
              ? "Không có nội dung văn bản ở mục này (có thể là trang ảnh cần OCR trong Reader)."
              : "No text content extracted for this unit (may require OCR in Reader)."}
          </p>
        )}
      </div>
    </div>
  );
}
