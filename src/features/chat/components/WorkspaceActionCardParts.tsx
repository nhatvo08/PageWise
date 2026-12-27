"use client";

import React from "react";
import type { WorkspaceProposalAction } from "../types";

interface WorkspaceActionCallbacks {
  onFlashcardsSaved?: () => void;
  onHighlightSaved?: () => void;
  onCourseStudioSaved?: (itemId?: string) => void;
}

const FLASHCARD_KINDS = new Set<WorkspaceProposalAction["kind"]>([
  "update_flashcard",
  "delete_flashcard",
  "create_course_flashcards",
]);

const HIGHLIGHT_KINDS = new Set<WorkspaceProposalAction["kind"]>([
  "update_highlight",
  "delete_highlight",
]);

function dispatchWindowEvent(name: string) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(name));
  }
}

export function notifyWorkspaceActionSaved(
  kind: WorkspaceProposalAction["kind"],
  targetId: string | undefined,
  callbacks: WorkspaceActionCallbacks
) {
  if (FLASHCARD_KINDS.has(kind)) {
    callbacks.onFlashcardsSaved?.();
    dispatchWindowEvent("pw-indexed");
  } else if (HIGHLIGHT_KINDS.has(kind)) {
    callbacks.onHighlightSaved?.();
  } else if (kind === "create_course_studio_item") {
    callbacks.onCourseStudioSaved?.(targetId);
    dispatchWindowEvent("pw-studio");
  } else if (kind === "update_course_study_plan_step") {
    dispatchWindowEvent("pw-indexed");
  }
}

export function getWorkspaceApplyLabel(
  status: "pending" | "saving" | "saved" | "dismissed" | "error",
  isDestructive: boolean,
  locale: "vi" | "en"
): string {
  if (status === "saved") return locale === "vi" ? "Đã áp dụng" : "Applied";
  if (isDestructive) return locale === "vi" ? "Xác nhận xóa" : "Confirm delete";
  return locale === "vi" ? "Áp dụng" : "Apply";
}

function UpdateFlashcardDetails({
  data, locale,
}: {
  data: Extract<WorkspaceProposalAction, { kind: "update_flashcard" }>;
  locale: "vi" | "en";
}) {
  return (
    <>
      <div className="font-medium" style={{ color: "var(--text-primary)" }}>
        {data.front ?? data.frontPreview}
      </div>
      {data.back && <div>A: {data.back}</div>}
      <div className="flex flex-wrap gap-2 text-[10.5px]">
        {data.isSuspended !== undefined && (
          <span>
            {data.isSuspended
              ? locale === "vi" ? "Tạm ngưng (Suspend)" : "Suspend card"
              : locale === "vi" ? "Kích hoạt lại (Unsuspend)" : "Unsuspend card"}
          </span>
        )}
        {data.buryHours && (
          <span>
            {locale === "vi" ? `Hoãn ôn ${data.buryHours} giờ` : `Bury for ${data.buryHours}h`}
          </span>
        )}
        {data.reason && <span>· {data.reason}</span>}
      </div>
    </>
  );
}

function CreateQuizDetails({
  data, locale,
}: {
  data: Extract<WorkspaceProposalAction, { kind: "create_quiz" }>;
  locale: "vi" | "en";
}) {
  return (
    <div
      className="max-h-40 overflow-y-auto pw-chat-scroll-subtle space-y-1 rounded-lg p-2"
      style={{ backgroundColor: "var(--bg-secondary)" }}
    >
      {data.questions.slice(0, 6).map((q, idx) => (
        <div key={q.id || idx} className="truncate">
          <span className="font-semibold">{idx + 1}.</span> {q.question}
        </div>
      ))}
      {data.questions.length > 6 && (
        <div className="text-[10.5px] opacity-75">
          +{data.questions.length - 6}{" "}
          {locale === "vi" ? "câu hỏi khác" : "more questions"}
        </div>
      )}
    </div>
  );
}

function UpdateDocumentMetadataDetails({
  data, locale,
}: {
  data: Extract<WorkspaceProposalAction, { kind: "update_document_metadata" }>;
  locale: "vi" | "en";
}) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1">
      {data.title && (
        <span>
          {locale === "vi" ? "Tiêu đề" : "Title"}: <strong>{data.title}</strong>
        </span>
      )}
      {data.folder !== undefined && (
        <span>
          {locale === "vi" ? "Thư mục" : "Folder"}: <strong>{data.folder || "(Root)"}</strong>
        </span>
      )}
      {data.tags && (
        <span>
          Tags: <strong>{data.tags.join(", ") || "—"}</strong>
        </span>
      )}
    </div>
  );
}

function UpdateLearnerProfileDetails({
  data, locale,
}: {
  data: Extract<WorkspaceProposalAction, { kind: "update_learner_profile" }>;
  locale: "vi" | "en";
}) {
  return (
    <div className="space-y-0.5">
      {data.dailyGoalMinutes !== undefined && (
        <div>
          {locale === "vi" ? "Mục tiêu mỗi ngày" : "Daily goal"}:{" "}
          <strong>{data.dailyGoalMinutes} min</strong>
        </div>
      )}
      {data.learnerLevel && (
        <div>
          {locale === "vi" ? "Trình độ" : "Level"}: <strong>{data.learnerLevel}</strong>
        </div>
      )}
      {data.explanationStyle && (
        <div>
          {locale === "vi" ? "Phong cách giải thích" : "Explanation style"}:{" "}
          <strong>{data.explanationStyle}</strong>
        </div>
      )}
      {data.customStudyInstructions && (
        <div className="line-clamp-3">{data.customStudyInstructions}</div>
      )}
    </div>
  );
}

function CourseFlashcardsDetails({
  data, locale,
}: {
  data: Extract<WorkspaceProposalAction, { kind: "create_course_flashcards" }>;
  locale: "vi" | "en";
}) {
  return (
    <div
      className="max-h-40 overflow-y-auto pw-chat-scroll-subtle space-y-1.5 rounded-lg p-2"
      style={{ backgroundColor: "var(--bg-secondary)" }}
    >
      {data.cards.slice(0, 6).map((c, idx) => (
        <div key={idx} className="space-y-0.5">
          <div className="font-medium" style={{ color: "var(--text-primary)" }}>
            {idx + 1}. {c.front}
          </div>
          <div className="text-[11px] opacity-85 line-clamp-2">{c.back}</div>
        </div>
      ))}
      {data.cards.length > 6 && (
        <div className="text-[10.5px] opacity-75">
          +{data.cards.length - 6} {locale === "vi" ? "thẻ khác" : "more cards"}
        </div>
      )}
    </div>
  );
}

function renderProposalContent(data: WorkspaceProposalAction, locale: "vi" | "en"): React.ReactNode {
  switch (data.kind) {
    case "update_flashcard":
      return <UpdateFlashcardDetails data={data} locale={locale} />;
    case "delete_flashcard":
      return (
        <div>
          “{data.frontPreview}”{data.reason ? ` — ${data.reason}` : ""}
        </div>
      );
    case "create_quiz":
      return <CreateQuizDetails data={data} locale={locale} />;
    case "create_summary":
      return (
        <div
          className="max-h-40 overflow-y-auto pw-chat-scroll-subtle whitespace-pre-wrap rounded-lg p-2 text-[11px]"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        >
          {(data.summaryMarkdown || data.mermaidCode || "").slice(0, 600)}
        </div>
      );
    case "update_highlight":
    case "delete_highlight":
      return (
        <div className="space-y-1">
          <blockquote
            className="border-l-2 pl-2 italic"
            style={{ borderColor: "var(--accent)", color: "var(--text-primary)" }}
          >
            “{data.quotePreview}”
          </blockquote>
          {data.kind === "update_highlight" && data.note !== undefined && <div>{data.note}</div>}
        </div>
      );
    case "update_document_metadata":
      return <UpdateDocumentMetadataDetails data={data} locale={locale} />;
    case "update_learner_profile":
      return <UpdateLearnerProfileDetails data={data} locale={locale} />;
    case "create_course_studio_item":
      return (
        <div
          className="max-h-40 overflow-y-auto pw-chat-scroll-subtle whitespace-pre-wrap rounded-lg p-2 text-[11px]"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        >
          {data.contentMarkdown.slice(0, 600)}
        </div>
      );
    case "create_course_flashcards":
      return <CourseFlashcardsDetails data={data} locale={locale} />;
    case "update_course_study_plan_step":
      return (
        <div className="space-y-0.5">
          {data.stepGoal && (
            <div className="font-medium" style={{ color: "var(--text-primary)" }}>
              {data.stepGoal}
            </div>
          )}
          <div>
            {locale === "vi" ? "Trạng thái mới" : "New status"}:{" "}
            <strong className="uppercase">{data.status}</strong>
            {data.reason ? ` · ${data.reason}` : ""}
          </div>
        </div>
      );
  }
}

export function WorkspaceProposalDetails({
  data, locale,
}: {
  data: WorkspaceProposalAction;
  locale: "vi" | "en";
}) {
  return (
    <div
      className="space-y-1 text-[11.5px] leading-relaxed"
      style={{ color: "var(--text-secondary)" }}
    >
      {renderProposalContent(data, locale)}
    </div>
  );
}
