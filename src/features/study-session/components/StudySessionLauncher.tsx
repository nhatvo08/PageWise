"use client";

import { useState } from "react";
import { Brain, Clock, Play, RotateCcw, Sparkles, Zap } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Button } from "@/components/ui";
import type { LearningMode } from "@/contracts";
import type {
  CreateStudySessionInput,
  StudyLauncherContext,
  StudySessionScope,
} from "../schemas";

const BUDGET_PRESETS = [10, 20, 30] as const;

interface StudySessionLauncherProps {
  context: StudyLauncherContext;
  starting: boolean;
  onStart: (input: CreateStudySessionInput) => Promise<void>;
  onResume: () => void;
}

export function StudySessionLauncher({
  context,
  starting,
  onStart,
  onResume,
}: StudySessionLauncherProps) {
  const { locale, defaultLearningMode } = useApp();
  const [budgetMinutes, setBudgetMinutes] = useState<number>(10);
  const [learningMode, setLearningMode] = useState<LearningMode>(defaultLearningMode);
  const [scopeType, setScopeType] = useState<StudySessionScope>("global");
  const [scopeId, setScopeId] = useState<string>("");

  const handleLaunch = (forceNew: boolean) => {
    void onStart({
      scopeType,
      scopeId: scopeType === "global" ? null : scopeId || null,
      learningMode,
      budgetMinutes,
      locale,
      forceNew,
    });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
          <Sparkles className="h-3.5 w-3.5" />
          <span>
            {locale === "vi" ? "Phiên học có chủ đích" : "Intentional Study Session"}
          </span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          {locale === "vi"
            ? "Tập trung đúng thứ quan trọng nhất"
            : "Focus on what matters most right now"}
        </h1>
        <p className="text-xs leading-relaxed text-text-secondary">
          {locale === "vi"
            ? "Hệ thống tự động chọn khái niệm ở vùng quên vàng, chuyển thẻ leech sang chẩn đoán sửa ngộ nhận, xen kẽ câu chuyển giao mới và dàn đều phần tồn đọng để bạn không bị ngợp."
            : "Automatically prioritizes golden-zone memories, diverts leech cards to misconception repair, interleaves novel transfer probes, and softly defers overflow backlog."}
        </p>
      </div>

      {context.activeSession && context.activeSession.status === "active" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent-soft/50 p-4">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-accent">
              {locale === "vi"
                ? "Bạn đang có một phiên học dở"
                : "You have an active session in progress"}
            </div>
            <div className="text-xs text-text-secondary">
              {context.activeSession.completedSteps.length}/
              {context.activeSession.items.length}{" "}
              {locale === "vi" ? "bước đã hoàn thành" : "steps completed"} ·{" "}
              {context.activeSession.budgetMinutes}{" "}
              {locale === "vi" ? "phút" : "min"}
            </div>
          </div>
          <Button variant="primary" size="sm" onClick={onResume}>
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{locale === "vi" ? "Học tiếp ngay" : "Resume session"}</span>
          </Button>
        </div>
      )}

      <div className="rounded-2xl border border-border-subtle bg-bg-elevated p-5 space-y-5">
        {/* 1. Time budget */}
        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
            <Clock className="h-3.5 w-3.5 text-accent" />
            <span>{locale === "vi" ? "Ngân sách thời gian" : "Time budget"}</span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {BUDGET_PRESETS.map((m) => {
              const active = budgetMinutes === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setBudgetMinutes(m)}
                  className="rounded-xl border py-2.5 text-sm font-semibold transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                    borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  {m} {locale === "vi" ? "phút" : "min"}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Mode */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-text-primary">
            {locale === "vi" ? "Mục tiêu phiên học" : "Session objective"}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(["deep_mastery", "exam_cram"] as const).map((mode) => {
              const active = learningMode === mode;
              const isCram = mode === "exam_cram";
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setLearningMode(mode)}
                  className="flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? isCram
                        ? "rgba(217, 119, 6, 0.12)"
                        : "var(--accent-soft)"
                      : "var(--bg-primary)",
                    borderColor: active
                      ? isCram
                        ? "#d97706"
                        : "var(--accent)"
                      : "var(--border-subtle)",
                    color: active
                      ? isCram
                        ? "#d97706"
                        : "var(--accent)"
                      : "var(--text-primary)",
                  }}
                >
                  {isCram ? <Zap className="h-4 w-4" /> : <Brain className="h-4 w-4" />}
                  <span>
                    {isCram
                      ? locale === "vi"
                        ? "Ôn thi cấp tốc"
                        : "Exam Cram"
                      : locale === "vi"
                        ? "Học sâu dài hạn"
                        : "Deep Mastery"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Scope */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-text-primary">
            {locale === "vi" ? "Phạm vi học" : "Scope"}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              aria-label={locale === "vi" ? "Loại phạm vi" : "Scope type"}
              value={scopeType}
              onChange={(e) => {
                const next = e.target.value as StudySessionScope;
                setScopeType(next);
                if (next === "course") setScopeId(context.courses[0]?.id || "");
                else if (next === "document") setScopeId(context.documents[0]?.id || "");
                else setScopeId("");
              }}
              className="rounded-xl border border-border-subtle bg-bg-primary px-3 py-2 text-xs outline-none"
            >
              <option value="global">
                {locale === "vi" ? "Toàn bộ thư viện" : "All documents"}
              </option>
              {context.courses.length > 0 && (
                <option value="course">
                  {locale === "vi" ? "Theo Môn học" : "Specific Course"}
                </option>
              )}
              {context.documents.length > 0 && (
                <option value="document">
                  {locale === "vi" ? "Theo Tài liệu" : "Specific Document"}
                </option>
              )}
            </select>

            {scopeType === "course" && (
              <select
                aria-label={locale === "vi" ? "Chọn môn học" : "Select course"}
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value)}
                className="rounded-xl border border-border-subtle bg-bg-primary px-3 py-2 text-xs outline-none"
              >
                {context.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            )}

            {scopeType === "document" && (
              <select
                aria-label={locale === "vi" ? "Chọn tài liệu" : "Select document"}
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value)}
                className="rounded-xl border border-border-subtle bg-bg-primary px-3 py-2 text-xs outline-none"
              >
                {context.documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.dueCount})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
          <span className="text-[11px] text-text-muted">
            {context.hasAiProvider
              ? locale === "vi"
                ? "AI đang sẵn sàng cho bài tập chuyển giao."
                : "AI enabled for live transfer grading."
              : locale === "vi"
                ? "Chế độ Offline: dùng thẻ FSRS & rubric tự đối chiếu."
                : "Offline mode: uses FSRS cards & self-assessed rubrics."}
          </span>
          <Button
            variant="primary"
            size="md"
            loading={starting}
            data-testid="study-session-start-btn"
            onClick={() => handleLaunch(true)}
          >
            <Play className="h-4 w-4" />
            <span>
              {locale === "vi"
                ? `Bắt đầu phiên ${budgetMinutes} phút`
                : `Start ${budgetMinutes}-min session`}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
