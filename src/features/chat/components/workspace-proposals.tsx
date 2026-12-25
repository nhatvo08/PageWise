"use client";

import React from "react";
import {
  BookMarked, FileText, FolderKanban, GraduationCap, Highlighter, Layers, Trash2, UserCheck,
} from "lucide-react";
import type { ChatActionCardData, WorkspaceProposalAction } from "../types";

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
  "create_course_flashcards",
  "update_course_study_plan_step",
]);

export const SAFE_CREATE_WORKSPACE_KINDS = new Set<WorkspaceProposalAction["kind"]>([
  "create_quiz",
  "create_summary",
  "create_course_studio_item",
  "create_course_flashcards",
  "update_course_study_plan_step",
]);

export function isWorkspaceProposalData(
  data: ChatActionCardData
): data is WorkspaceProposalAction {
  return WORKSPACE_KINDS.has(data.kind as WorkspaceProposalAction["kind"]);
}

export function getHeaderInfo(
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
    case "create_course_flashcards":
      return {
        icon: <Layers className="h-3.5 w-3.5 shrink-0" />,
        title: isVi
          ? `Đề xuất ${data.cards.length} Thẻ ghi nhớ cho "${data.courseTitle}"`
          : `Proposed ${data.cards.length} Flashcards for "${data.courseTitle}"`,
        isDestructive: false,
      };
    case "update_course_study_plan_step":
      return {
        icon: <GraduationCap className="h-3.5 w-3.5 shrink-0" />,
        title: isVi
          ? `Đề xuất cập nhật kế hoạch học (${data.courseTitle})`
          : `Proposed Study Plan Update (${data.courseTitle})`,
        isDestructive: false,
      };
  }
}
