"use client";

import React from "react";
import { translations } from "@/lib/i18n/translations";
import {
  BookOpen,
  FilePlus2,
  FolderKanban,
  Globe,
  Link2,
  ShieldCheck,
  StickyNote,
  Terminal,
  Wrench,
} from "lucide-react";
import type { WorkspaceToolPermissions } from "../../chat-settings-types";
import type { AppSettingsValues } from "../../types";
import { WebSearchSettingsCard } from "./WebSearchSettingsCard";

export interface ChatToolsSettingsSectionProps {
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

function ToolToggleCard({
  icon,
  title,
  description,
  active,
  disabled,
  onToggle,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  active: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      className={`w-full flex items-center justify-between gap-4 rounded-2xl border px-3.5 py-3 text-left transition-colors ${
        disabled
          ? "opacity-50 cursor-not-allowed"
          : "cursor-pointer hover:bg-[var(--bg-secondary)]"
      }`}
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      <div className="flex items-start gap-3 min-w-0">
        <span
          className="mt-0.5 shrink-0"
          style={{ color: active ? "var(--accent)" : "var(--text-muted)" }}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <div
            className="text-xs font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            {title}
          </div>
          <div
            className="mt-0.5 text-[11px] leading-relaxed"
            style={{ color: "var(--text-muted)" }}
          >
            {description}
          </div>
        </div>
      </div>

      <span
        className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
        style={{
          backgroundColor: active ? "var(--accent)" : "var(--border-strong)",
        }}
      >
        <span
          className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform"
          style={{
            transform: active ? "translateX(18px)" : "translateX(3px)",
          }}
        />
      </span>
    </button>
  );
}

export function ChatToolsSettingsSection({
  appSettings,
  locale,
  onUpdate,
}: ChatToolsSettingsSectionProps) {
  const isVi = locale === "vi";
  const perms = appSettings.chatWorkspaceToolPermissions;

  const togglePermission = (key: keyof WorkspaceToolPermissions) => {
    onUpdate(
      {
        chatWorkspaceToolPermissions: {
          ...perms,
          [key]: !perms[key],
        },
      },
      { immediate: true }
    );
  };

  return (
    <div className="space-y-5">
      <section className="space-y-2.5">
        <div
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi
            ? "Công cụ bật sẵn cho cuộc trò chuyện mới"
            : "Default Capabilities for New Chats"}
        </div>

        <ToolToggleCard
          icon={<Globe className="h-4 w-4" />}
          title={isVi ? "Tìm kiếm Web (Web Search)" : "Web Search"}
          description={
            isVi
              ? "Tra cứu thông tin thời gian thực qua Native Search hoặc PageWise Safe Search."
              : "Search real-time web information via native search or PageWise Safe Search."
          }
          active={appSettings.chatDefaultWebSearch}
          onToggle={() =>
            onUpdate(
              { chatDefaultWebSearch: !appSettings.chatDefaultWebSearch },
              { immediate: true }
            )
          }
        />

        <ToolToggleCard
          icon={<Link2 className="h-4 w-4" />}
          title={isVi ? "Đọc nội dung URL (URL Context)" : "URL Context"}
          description={
            isVi
              ? "Tự động đọc và phân tích nội dung bài viết khi bạn dán đường link vào khung chat."
              : "Fetch and analyze web page content when URLs are included in prompts."
          }
          active={appSettings.chatDefaultUrlContext}
          onToggle={() =>
            onUpdate(
              { chatDefaultUrlContext: !appSettings.chatDefaultUrlContext },
              { immediate: true }
            )
          }
        />

        <ToolToggleCard
          icon={<Terminal className="h-4 w-4" />}
          title={isVi ? "Chạy mã (Code Sandbox)" : "Code Execution Sandbox"}
          description={
            isVi
              ? "Cho phép AI thực thi mã tính toán trong môi trường sandbox an toàn."
              : "Allow AI to execute code snippets in a sandboxed runtime."
          }
          active={appSettings.chatDefaultCodeExecution}
          onToggle={() =>
            onUpdate(
              {
                chatDefaultCodeExecution: !appSettings.chatDefaultCodeExecution,
              },
              { immediate: true }
            )
          }
        />

        <ToolToggleCard
          icon={<Wrench className="h-4 w-4" />}
          title={
            isVi
              ? "Công cụ Thư viện PageWise (Workspace Tools)"
              : "PageWise Workspace Tools"
          }
          description={
            isVi
              ? "Cho phép AI chủ động tìm sách, đọc ghi chú, xem khóa học và đề xuất lưu ghi chú/flashcard."
              : "Allow AI to search your library, read notes, inspect courses, and propose new notes/flashcards."
          }
          active={appSettings.chatDefaultWorkspaceTools}
          onToggle={() =>
            onUpdate(
              {
                chatDefaultWorkspaceTools:
                  !appSettings.chatDefaultWorkspaceTools,
              },
              { immediate: true }
            )
          }
        />

        <ToolToggleCard
          icon={<ShieldCheck className="h-4 w-4" />}
          title={
            isVi
              ? "Tự duyệt thao tác thêm mới an toàn (Auto-approve safe additions)"
              : "Auto-approve safe additions"
          }
          description={
            isVi
              ? "Tự động lưu ghi chú mới, thẻ flashcard, bookmark và highlight mà không cần bấm xác nhận. Thao tác sửa hoặc xóa luôn hỏi xác nhận."
              : "Automatically save new notes, flashcards, bookmarks, and highlights without clicking approve. Edits and deletes always ask for confirmation."
          }
          active={Boolean(appSettings.chatAutoApproveSafeWrites)}
          onToggle={() =>
            onUpdate(
              {
                chatAutoApproveSafeWrites:
                  !appSettings.chatAutoApproveSafeWrites,
              },
              { immediate: true }
            )
          }
        />
      </section>

      <section className="space-y-2.5">
        <div className="flex items-center gap-1.5">
          <ShieldCheck
            className="h-3.5 w-3.5"
            style={{ color: "var(--accent)" }}
          />
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi
              ? "Phân quyền chi tiết Công cụ Thư viện"
              : "Granular Workspace Tool Permissions"}
          </span>
        </div>
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {isVi
            ? "Áp dụng mỗi khi Công cụ Thư viện được bật trong phiên chat. Tắt nhóm nào sẽ ẩn hoàn toàn tool đó khỏi AI."
            : "Applied whenever Workspace Tools are active in a session. Disabled groups are hidden from the AI model."}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <ToolToggleCard
            icon={<BookOpen className="h-4 w-4" />}
            title={isVi ? "Đọc Thư viện Tài liệu" : "Read Library Documents"}
            description="search_library_documents, read_document_excerpt"
            active={perms.library}
            onToggle={() => togglePermission("library")}
          />

          <ToolToggleCard
            icon={<StickyNote className="h-4 w-4" />}
            title={isVi ? "Đọc Ghi chú (Notes Vault)" : "Read Notes Vault"}
            description={translations[locale].noteToolsRead}
            active={perms.notes}
            onToggle={() => togglePermission("notes")}
          />

          <ToolToggleCard
            icon={<FolderKanban className="h-4 w-4" />}
            title={isVi ? "Xem danh sách Khóa học" : "Inspect Courses"}
            description="list_courses"
            active={perms.courses}
            onToggle={() => togglePermission("courses")}
          />

          <ToolToggleCard
            icon={<FilePlus2 className="h-4 w-4" />}
            title={
              isVi
                ? "Đề xuất lưu Ghi chú / Flashcard"
                : "Propose Notes & Flashcards"
            }
            description={translations[locale].noteToolsWrite}
            active={perms.proposeWrites}
            onToggle={() => togglePermission("proposeWrites")}
          />
        </div>
      </section>

      <WebSearchSettingsCard locale={locale} />
    </div>
  );
}
