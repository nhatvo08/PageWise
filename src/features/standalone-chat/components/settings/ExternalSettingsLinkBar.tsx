"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, ExternalLink, Settings } from "lucide-react";
import type { ChatSettingsTabId } from "./ChatSettingsTabs";

export interface ExternalSettingsDestination {
  tab: string;
  group: "ai" | "learning" | "system";
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  keywords: string;
}

export const EXTERNAL_SETTINGS_DIRECTORY: readonly ExternalSettingsDestination[] = [
  {
    tab: "ai",
    group: "ai",
    labelVi: "Nhà cung cấp AI & Vai trò",
    labelEn: "AI Providers & Core Roles",
    descVi: "Quản lý API key, endpoint và phân vai 4 nhóm chính (Chat, Fast, Vision, Embedding).",
    descEn: "Manage API connections, endpoints, and the 4 core roles (Chat, Fast, Vision, Embedding).",
    keywords: "provider api key roles chat fast vision embedding openai gemini claude ollama",
  },
  {
    tab: "ai-routing",
    group: "ai",
    labelVi: "AI Task Studio & Prompt Templates",
    labelEn: "AI Task Studio & Prompt Templates",
    descVi: "Toàn bộ 20+ tác vụ AI toàn hệ thống, mẫu prompt, custom headers/body và repair model.",
    descEn: "All 20+ system-wide AI tasks, prompt templates, custom headers/body, and repair models.",
    keywords: "task studio routing prompt templates headers body repair model",
  },
  {
    tab: "scope-overrides",
    group: "ai",
    labelVi: "Ghi đè theo Khóa học / Tài liệu",
    labelEn: "Course & Document Scope Overrides",
    descVi: "Áp dụng cấu hình AI riêng cho từng khóa học hoặc từng tài liệu cụ thể.",
    descEn: "Override AI routing and parameters for specific courses or documents.",
    keywords: "scope overrides course document per-course",
  },
  {
    tab: "quick-ai",
    group: "ai",
    labelVi: "Quick AI khi bôi đen văn bản",
    labelEn: "Selection Quick AI",
    descVi: "Cấu hình thẻ AI nổi khi chọn chữ trong trình đọc (dịch, giải thích, tóm tắt, flashcard).",
    descEn: "Configure the floating Quick AI card for text selection in the reader.",
    keywords: "quick ai selection translate explain summarize highlight",
  },
  {
    tab: "profile",
    group: "learning",
    labelVi: "Hồ sơ người học AI",
    labelEn: "AI Learner Profile",
    descVi: "Trình độ nền, phong cách giải thích, giữ thuật ngữ tiếng Anh và hướng dẫn học tập.",
    descEn: "Knowledge level, explanation style, English terminology preference, and study instructions.",
    keywords: "learner profile level style beginner advanced study",
  },
  {
    tab: "rag",
    group: "learning",
    labelVi: "RAG & Nạp tài liệu",
    labelEn: "RAG & Document Ingestion",
    descVi: "Chiến lược tìm kiếm lai FTS5 + Vector, reranker, chunking và OCR.",
    descEn: "Hybrid FTS5 + Vector retrieval strategy, reranker, chunking, and OCR.",
    keywords: "rag vector fts embedding chunking ocr retrieval ingestion",
  },
  {
    tab: "study",
    group: "learning",
    labelVi: "FSRS & Lịch ôn tập",
    labelEn: "FSRS & Study Goals",
    descVi: "Mục tiêu phút/ngày, giới hạn thẻ mới/ôn, tham số FSRS nâng cao và ngưỡng Leech.",
    descEn: "Daily goal, new/review card caps, advanced FSRS parameters, and leech handling.",
    keywords: "fsrs spaced repetition flashcards review daily goal leech",
  },
  {
    tab: "canvas",
    group: "learning",
    labelVi: "Bảng vẽ Canvas & Ghi chú",
    labelEn: "Notes Canvas & Knowledge",
    descVi: "Chuột, bàn di, bắt dính lưới, bản đồ thu nhỏ và đồng bộ kho ghi chú.",
    descEn: "Pointer controls, snapping, minimap, and notes vault behavior.",
    keywords: "canvas notes vault minimap snapping knowledge",
  },
  {
    tab: "appearance",
    group: "system",
    labelVi: "Chủ đề, Ngôn ngữ & Trình đọc",
    labelEn: "Global Theme, Language & Reader",
    descVi: "Chế độ Sáng/Tối/Sepia toàn app, ngôn ngữ Việt/Anh và kiểu chữ trình đọc.",
    descEn: "App-wide Light/Dark/Sepia theme, Vietnamese/English locale, and reader typography.",
    keywords: "theme dark light sepia locale vietnamese english typography",
  },
  {
    tab: "keybindings",
    group: "system",
    labelVi: "Phím tắt toàn cục",
    labelEn: "Global Keybindings",
    descVi: "Tùy biến phím tắt mở Quick Chat, điều hướng và các thao tác nhanh toàn ứng dụng.",
    descEn: "Customize global shortcuts for Quick Chat, navigation, and app commands.",
    keywords: "keybindings shortcuts hotkeys keyboard",
  },
  {
    tab: "diagnostics",
    group: "system",
    labelVi: "Chẩn đoán, Nhật ký & Sao lưu",
    labelEn: "Diagnostics, Logs & Backup",
    descVi: "Xem nhật ký gọi AI chi tiết, sao lưu/khôi phục .zip toàn bộ dữ liệu và Web Clipper.",
    descEn: "Inspect detailed AI request logs, full .zip backup/restore, and Web Clipper token.",
    keywords: "diagnostics logs backup restore zip clipper token errors",
  },
  {
    tab: "json-editor",
    group: "system",
    labelVi: "JSON Editor & Bộ cấu hình (Profiles)",
    labelEn: "JSON Editor & Config Profiles",
    descVi: "Chỉnh trực tiếp JSON cấu hình, lưu/chuyển đổi Profile và khôi phục mặc định.",
    descEn: "Inspect and edit raw settings JSON, manage reusable profiles, and reset defaults.",
    keywords: "json editor raw config profiles export import reset",
  },
];

export function buildExternalSettingsHref(
  targetTab: string,
  opts?: {
    sessionId?: string | null;
    chatTab?: ChatSettingsTabId;
  }
): string {
  const params = new URLSearchParams();
  if (targetTab && targetTab !== "overview") {
    params.set("tab", targetTab);
  }
  params.set("from", "chat");
  if (opts?.sessionId) {
    params.set("session", opts.sessionId);
  }
  if (opts?.chatTab) {
    params.set("chatTab", opts.chatTab);
  }
  const qs = params.toString();
  return qs ? `/settings?${qs}` : "/settings";
}

export interface ExternalSettingsLinkItem {
  tab: string;
  labelVi: string;
  labelEn: string;
}

export function ExternalSettingsLinkBar({
  locale,
  links,
  activeSessionId,
  currentChatTab,
  onNavigate,
}: {
  locale: "vi" | "en";
  links: ExternalSettingsLinkItem[];
  activeSessionId?: string | null;
  currentChatTab?: ChatSettingsTabId;
  onNavigate?: () => void;
}) {
  const isVi = locale === "vi";
  if (links.length === 0) return null;

  return (
    <div
      className="rounded-2xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Settings className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
        <span className="text-[11.5px] font-medium" style={{ color: "var(--text-secondary)" }}>
          {isVi ? "Liên kết cài đặt hệ thống (/settings):" : "Linked system settings (/settings):"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {links.map((item) => {
          const href = buildExternalSettingsHref(item.tab, {
            sessionId: activeSessionId,
            chatTab: currentChatTab,
          });
          return (
            <div
              key={item.tab}
              className="inline-flex items-center rounded-full border overflow-hidden"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Link
                href={href}
                onClick={onNavigate}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--bg-elevated)]"
                style={{ color: "var(--text-primary)" }}
              >
                <span>{isVi ? item.labelVi : item.labelEn}</span>
                <ArrowUpRight className="h-3 w-3 opacity-70" />
              </Link>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="border-l px-1.5 py-1 transition-colors hover:bg-[var(--bg-elevated)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
                title={isVi ? "Mở trong tab mới" : "Open in new tab"}
                aria-label={`${isVi ? "Mở trong tab mới" : "Open in new tab"}: ${
                  isVi ? item.labelVi : item.labelEn
                }`}
              >
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          );
        })}
      </div>
    </div>
  );
}
