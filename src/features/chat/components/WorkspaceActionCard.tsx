"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import type { ChatActionCardPart, WorkspaceProposalAction } from "../types";
import { SAFE_CREATE_WORKSPACE_KINDS, getHeaderInfo } from "./workspace-proposals";
export { isWorkspaceProposalData } from "./workspace-proposals";

interface WorkspaceActionCardProps {
  part: ChatActionCardPart;
  data: WorkspaceProposalAction;
  messageId: string;
  locale: "vi" | "en";
  streaming?: boolean;
  autoApproveSafeWrites?: boolean;
  onFlashcardsSaved?: () => void;
  onHighlightSaved?: () => void;
  onCourseStudioSaved?: (itemId?: string) => void;
}

export const WorkspaceActionCard = React.memo(function WorkspaceActionCard({
  part,
  data,
  messageId,
  locale,
  streaming,
  autoApproveSafeWrites = false,
  onFlashcardsSaved,
  onHighlightSaved,
  onCourseStudioSaved,
}: WorkspaceActionCardProps) {
  const [status, setStatus] = useState<
    "pending" | "saving" | "saved" | "dismissed" | "error"
  >(
    part.status === "saved"
      ? "saved"
      : part.status === "dismissed"
        ? "dismissed"
        : "pending"
  );
  const [errorText, setErrorText] = useState<string | null>(null);
  const autoApprovedRef = useRef(false);

  useEffect(() => {
    if (part.status === "saved") setStatus("saved");
    else if (part.status === "dismissed") setStatus("dismissed");
  }, [part.status]);

  const handleApprove = useCallback(async () => {
    if (
      status === "saving" ||
      status === "saved" ||
      status === "dismissed" ||
      streaming
    ) {
      return;
    }
    setStatus("saving");
    setErrorText(null);
    try {
      const res = await fetch("/api/chat/workspace-actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, cardId: part.id, locale }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const result = (await res.json().catch(() => ({}))) as { targetId?: string };
      if (
        data.kind === "update_flashcard" ||
        data.kind === "delete_flashcard" ||
        data.kind === "create_course_flashcards"
      ) {
        onFlashcardsSaved?.();
        if (typeof window !== "undefined") window.dispatchEvent(new Event("pw-indexed"));
      } else if (
        data.kind === "update_highlight" ||
        data.kind === "delete_highlight"
      ) {
        onHighlightSaved?.();
      } else if (data.kind === "create_course_studio_item") {
        onCourseStudioSaved?.(result.targetId);
        if (typeof window !== "undefined") window.dispatchEvent(new Event("pw-studio"));
      } else if (data.kind === "update_course_study_plan_step") {
        if (typeof window !== "undefined") window.dispatchEvent(new Event("pw-indexed"));
      }
      setStatus("saved");
    } catch (err) {
      setStatus("error");
      setErrorText(err instanceof Error ? err.message : "Action failed");
    }
  }, [
    data.kind,
    locale,
    messageId,
    onCourseStudioSaved,
    onFlashcardsSaved,
    onHighlightSaved,
    part.id,
    status,
    streaming,
  ]);

  const handleDismiss = async () => {
    if (
      status === "saving" ||
      status === "saved" ||
      status === "dismissed" ||
      streaming
    ) {
      return;
    }
    setStatus("saving");
    try {
      const res = await fetch("/api/chat/action-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId,
          cardId: part.id,
          action: "dismiss",
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStatus("dismissed");
    } catch {
      setStatus("pending");
      setErrorText(
        locale === "vi"
          ? "Không thể bỏ qua đề xuất này."
          : "Failed to dismiss proposal."
      );
    }
  };

  useEffect(() => {
    if (
      autoApproveSafeWrites &&
      !streaming &&
      status === "pending" &&
      !autoApprovedRef.current &&
      SAFE_CREATE_WORKSPACE_KINDS.has(data.kind)
    ) {
      autoApprovedRef.current = true;
      void handleApprove();
    }
  }, [autoApproveSafeWrites, data.kind, handleApprove, status, streaming]);

  const header = getHeaderInfo(data, locale);

  if (status === "dismissed") {
    return (
      <div
        className="my-2 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px]"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-secondary)",
          color: "var(--text-muted)",
        }}
      >
        {header.icon}
        <span className="truncate">{header.title}</span>
        <span>·</span>
        <span>{locale === "vi" ? "Đã bỏ qua" : "Dismissed"}</span>
      </div>
    );
  }

  return (
    <div
      className="my-2.5 rounded-xl border p-3 text-xs space-y-2"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor:
          status === "saved"
            ? "var(--accent)"
            : header.isDestructive
              ? "var(--danger)"
              : "var(--border-strong)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5 font-semibold text-[11.5px] min-w-0"
          style={{
            color: header.isDestructive ? "var(--danger)" : "var(--accent)",
          }}
        >
          {header.icon}
          <span className="truncate">{header.title}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {status !== "saved" && !streaming && (
            <button
              type="button"
              onClick={() => void handleDismiss()}
              disabled={status === "saving"}
              className="inline-flex items-center rounded-lg px-1.5 py-1 text-[11px] cursor-pointer opacity-70 hover:opacity-100 disabled:opacity-40"
              style={{ color: "var(--text-muted)" }}
              title={locale === "vi" ? "Bỏ qua" : "Dismiss"}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={Boolean(streaming) || status === "saving" || status === "saved"}
            onClick={() => void handleApprove()}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-70"
            style={{
              backgroundColor:
                status === "saved"
                  ? "var(--accent-soft)"
                  : header.isDestructive
                    ? "var(--danger)"
                    : "var(--accent)",
              color:
                status === "saved"
                  ? "var(--accent)"
                  : "#fff",
            }}
          >
            {status === "saving" ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : status === "saved" ? (
              <Check className="h-3 w-3" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            <span>
              {status === "saved"
                ? locale === "vi"
                  ? "Đã áp dụng"
                  : "Applied"
                : header.isDestructive
                  ? locale === "vi"
                    ? "Xác nhận xóa"
                    : "Confirm delete"
                  : locale === "vi"
                    ? "Áp dụng"
                    : "Apply"}
            </span>
          </button>
        </div>
      </div>

      {/* Proposal Details */}
      <div
        className="space-y-1 text-[11.5px] leading-relaxed"
        style={{ color: "var(--text-secondary)" }}
      >
        {data.kind === "update_flashcard" && (
          <>
            <div className="font-medium" style={{ color: "var(--text-primary)" }}>
              {data.front ?? data.frontPreview}
            </div>
            {data.back && <div>A: {data.back}</div>}
            <div className="flex flex-wrap gap-2 text-[10.5px]">
              {data.isSuspended !== undefined && (
                <span>
                  {data.isSuspended
                    ? locale === "vi"
                      ? "Tạm ngưng (Suspend)"
                      : "Suspend card"
                    : locale === "vi"
                      ? "Kích hoạt lại (Unsuspend)"
                      : "Unsuspend card"}
                </span>
              )}
              {data.buryHours && (
                <span>
                  {locale === "vi"
                    ? `Hoãn ôn ${data.buryHours} giờ`
                    : `Bury for ${data.buryHours}h`}
                </span>
              )}
              {data.reason && <span>· {data.reason}</span>}
            </div>
          </>
        )}

        {data.kind === "delete_flashcard" && (
          <div>
            “{data.frontPreview}”{data.reason ? ` — ${data.reason}` : ""}
          </div>
        )}

        {data.kind === "create_quiz" && (
          <div className="max-h-40 overflow-y-auto pw-chat-scroll-subtle space-y-1 rounded-lg p-2" style={{ backgroundColor: "var(--bg-secondary)" }}>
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
        )}

        {data.kind === "create_summary" && (
          <div
            className="max-h-40 overflow-y-auto pw-chat-scroll-subtle whitespace-pre-wrap rounded-lg p-2 text-[11px]"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          >
            {(data.summaryMarkdown || data.mermaidCode || "").slice(0, 600)}
          </div>
        )}

        {(data.kind === "update_highlight" || data.kind === "delete_highlight") && (
          <div className="space-y-1">
            <blockquote
              className="border-l-2 pl-2 italic"
              style={{ borderColor: "var(--accent)", color: "var(--text-primary)" }}
            >
              “{data.quotePreview}”
            </blockquote>
            {data.kind === "update_highlight" && data.note !== undefined && (
              <div>{data.note}</div>
            )}
          </div>
        )}

        {data.kind === "update_document_metadata" && (
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {data.title && (
              <span>
                {locale === "vi" ? "Tiêu đề" : "Title"}: <strong>{data.title}</strong>
              </span>
            )}
            {data.folder !== undefined && (
              <span>
                {locale === "vi" ? "Thư mục" : "Folder"}:{" "}
                <strong>{data.folder || "(Root)"}</strong>
              </span>
            )}
            {data.tags && (
              <span>
                Tags: <strong>{data.tags.join(", ") || "—"}</strong>
              </span>
            )}
          </div>
        )}

        {data.kind === "update_learner_profile" && (
          <div className="space-y-0.5">
            {data.dailyGoalMinutes !== undefined && (
              <div>
                {locale === "vi" ? "Mục tiêu mỗi ngày" : "Daily goal"}:{" "}
                <strong>{data.dailyGoalMinutes} min</strong>
              </div>
            )}
            {data.learnerLevel && (
              <div>
                {locale === "vi" ? "Trình độ" : "Level"}:{" "}
                <strong>{data.learnerLevel}</strong>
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
        )}

        {data.kind === "create_course_studio_item" && (
          <div
            className="max-h-40 overflow-y-auto pw-chat-scroll-subtle whitespace-pre-wrap rounded-lg p-2 text-[11px]"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          >
            {data.contentMarkdown.slice(0, 600)}
          </div>
        )}

        {data.kind === "create_course_flashcards" && (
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
                +{data.cards.length - 6}{" "}
                {locale === "vi" ? "thẻ khác" : "more cards"}
              </div>
            )}
          </div>
        )}

        {data.kind === "update_course_study_plan_step" && (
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
        )}
      </div>

      {errorText && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {errorText}
        </p>
      )}
    </div>
  );
});
