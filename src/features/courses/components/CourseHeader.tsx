"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft, Brain, Calendar, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Zap,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { LearningMode } from "@/contracts";
import type { CourseDetail } from "../schemas";

interface CourseHeaderProps {
  course: CourseDetail;
  daysLeft: number | null;
  locale: "vi" | "en";
  setShowLeft: React.Dispatch<React.SetStateAction<boolean>>;
  showLeft: boolean;
  t: ReturnType<typeof useApp>["t"];
  setShowRight: React.Dispatch<React.SetStateAction<boolean>>;
  showRight: boolean;
  onToggleLearningMode?: (nextMode: LearningMode) => void;
}

export function CourseHeader({
  course, daysLeft, locale, setShowLeft, showLeft, t, setShowRight, showRight, onToggleLearningMode,
}: CourseHeaderProps) {
  const isCram = course.learningMode === "exam_cram";
  return (
    <header
      className="flex flex-wrap items-center justify-between gap-2 border-b px-3 sm:px-4 py-2"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Link
          href="/courses"
          className="rounded-lg border p-1.5 hover:opacity-80 shrink-0"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <span
          className="h-3 w-3 rounded-full shrink-0"
          style={{ backgroundColor: course.color }}
        />
        <h1 className="text-sm sm:text-base font-bold truncate">
          {course.title}
        </h1>
        <button
          type="button"
          onClick={() =>
            onToggleLearningMode?.(isCram ? "deep_mastery" : "exam_cram")
          }
          disabled={!onToggleLearningMode}
          title={isCram ? t("learnModeCramDesc") : t("learnModeDeepDesc")}
          className="hidden sm:inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-85 disabled:cursor-default"
          style={{
            backgroundColor: isCram
              ? "rgba(217, 119, 6, 0.12)"
              : "var(--accent-soft)",
            borderColor: isCram
              ? "rgba(217, 119, 6, 0.35)"
              : "color-mix(in srgb, var(--accent) 30%, transparent)",
            color: isCram ? "#d97706" : "var(--accent)",
          }}
        >
          {isCram ? <Zap className="h-3 w-3" /> : <Brain className="h-3 w-3" />}
          <span>{isCram ? t("learnModeCram") : t("learnModeDeep")}</span>
        </button>
        {daysLeft !== null && (
          <span
            className="hidden md:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor:
                daysLeft <= 7
                  ? "rgba(217, 119, 6, 0.14)"
                  : "var(--accent-soft)",
              color: daysLeft <= 7 ? "#d97706" : "var(--accent)",
            }}
          >
            <Calendar className="h-3 w-3" />
            {daysLeft >= 0
              ? locale === "vi"
                ? `Còn ${daysLeft} ngày thi`
                : `${daysLeft}d to exam`
              : locale === "vi"
                ? "Đã qua ngày thi"
                : "Past exam"}
          </span>
        )}
      </div>

      {/* Desktop Pane Toggles */}
      <div className="hidden lg:flex items-center gap-1.5 text-xs">
        <button
          type="button"
          onClick={() => setShowLeft((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer"
          style={{
            backgroundColor: showLeft
              ? "var(--accent-soft)"
              : "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: showLeft ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          {showLeft ? (
            <PanelLeftClose className="h-3.5 w-3.5" />
          ) : (
            <PanelLeftOpen className="h-3.5 w-3.5" />
          )}
          <span>{t("nbSources")}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowRight((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer"
          style={{
            backgroundColor: showRight
              ? "var(--accent-soft)"
              : "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: showRight ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          {showRight ? (
            <PanelRightClose className="h-3.5 w-3.5" />
          ) : (
            <PanelRightOpen className="h-3.5 w-3.5" />
          )}
          <span>{t("nbStudio")}</span>
        </button>
      </div>
    </header>
  );
}
