"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookMarked,
  Check,
  FileText,
  FolderKanban,
  GraduationCap,
  Highlighter,
  Layers,
  Loader2,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import type {
  ChatActionCardData,
  ChatActionCardPart,
  WorkspaceProposalAction,
} from "../types";

const WORKSPACE_KINDS = new Set<WorkspaceProposalAction["kind"]>([
  "update_flashcard",
  "delete_flashcard",
  "create_quiz",
  "create_summary",
  "update_highlight",
  "delete_highlight",
  "update_document_metadata",
  "update_learner_profile",
  "create_course_studio_item",
]);

const SAFE_CREATE_WORKSPACE_KINDS = new Set<WorkspaceProposalAction["kind"]>([
  "create_quiz",
  "create_summary",
  "create_course_studio_item",
]);

export function isWorkspaceProposalData(
  data: ChatActionCardData
): data is WorkspaceProposalAction {
  return WORKSPACE_KINDS.has(data.kind as WorkspaceProposalAction["kind"]);
}

interface WorkspaceActionCardProps {
  part: ChatActionCardPart;
  data: WorkspaceProposalAction;
  messageId: string;
  locale: "vi" | "en";
  streaming?: boolean;
  autoApproveSafeWrites?: boolean;
  onFlashcardsSaved?: () => void;
  onHighlightSaved?: () => void;
}

function getHeaderInfo(
  data: WorkspaceProposalAction,
  locale: "vi" | "en"
): { icon: React.ReactNode; title: string; isDestructive: boolean } {
  const isVi = locale === "vi";
  switch (data.kind) {
    case "update_flashcard":
      return {
        icon: <Layers className="h-3.5 w-3.5 shrink-0" />,
        title: isVi
          ? "Đề xuất cập nhật Flashcard"
          : "Proposed Flashcard Update",
        isDestructive: false,
      };
    case "delete_flashcard":
      return {
        icon: <Trash2 className="h-3.5 w-3.5 shrink-0" />,
        title: isVi ? "Đề xuất xóa Flashcard" : "Proposed Flashcard Deletion",
        isDestructive: true,
      };
    case "create_quiz":
      return {
        icon: <GraduationCap className="h-3.5 w-3.5 shrink-0" />,
        title: isVi
          ? `Đề xuất Bài kiểm tra: ${data.title} (${data.questions.length} câu)`
          : `Proposed Quiz: ${data.title} (${data.questions.length} Qs)`,
        isDestructive: false,
      };
    case "create_summary":
      return {
        icon: <FileText className="h-3.5 w-3.5 shrink-0" />,
        title: isVi
          ? `Đề xuất ${data.mermaidCode ? "Tóm tắt & Sơ đồ" : "Bản tóm tắt"}: ${data.scopeLabel}`
          : `Proposed ${data.mermaidCode ? "Summary & Mindmap" : "Summary"}: ${data.scopeLabel}`,
        isDestructive: false,
      };
    case "update_highlight":
      return {
        icon: <Highlighter className="h-3.5 w-3.5 shrink-0" />,
        title: isVi ? "Đề xuất sửa Highlight" : "Proposed Highlight Update",
        isDestructive: false,
      };
    case "delete_highlight":
      return {
        icon: <Trash2 className="h-3.5 w-3.5 shrink-0" />,
        title: isVi ? "Đề xuất xóa Highlight" : "Proposed Highlight Deletion",
        isDestructive: true,
      };
    case "update_document_metadata":
      return {
        icon: <BookMarked className="h-3.5 w-3.5 shrink-0" />,
        title: isVi
          ? `Đề xuất phân loại tài liệu: ${data.documentTitle}`
          : `Proposed Document Organization: ${data.documentTitle}`,
        isDestructive: false,
      };
    case "update_learner_profile":
      return {
        icon: <UserCheck className="h-3.5 w-3.5 shrink-0" />,
        title: isVi
          ? "Đề xuất cập nhật Hồ sơ học tập"
          : "Proposed Learner Profile Update",
        isDestructive: false,
      };
    case "create_course_studio_item":
      return {
        icon: <FolderKanban className="h-3.5 w-3.5 shrink-0" />,
        title: isVi
          ? `Đề xuất lưu vào Khóa học (${data.courseTitle}): ${data.title}`
          : `Proposed Course Studio Item (${data.courseTitle}): ${data.title}`,
        isDestructive: false,
      };
  }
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
      if (data.kind === "update_flashcard" || data.kind === "delete_flashcard") {
        onFlashcardsSaved?.();
      } else if (
        data.kind === "update_highlight" ||
        data.kind === "delete_highlight"
      ) {
        onHighlightSaved?.();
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
          <div className="max-h-40 overflow-y-auto space-y-1 rounded-lg p-2" style={{ backgroundColor: "var(--bg-secondary)" }}>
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
            className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg p-2 text-[11px]"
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
            className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg p-2 text-[11px]"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          >
            {data.contentMarkdown.slice(0, 600)}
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
