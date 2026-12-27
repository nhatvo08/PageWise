"use client";

import React from "react";
import { AtSign, Search, Trash2, X } from "lucide-react";
import type { ProviderRow } from "@/features/settings";
import type { ChatProjectItem, WorkspaceRefItem } from "../types";

export const PROJECT_COLORS = [
  "#6366f1",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
];

interface ProjectBasicFieldsProps {
  locale: "vi" | "en";
  providers: ProviderRow[];
  name: string;
  setName: (v: string) => void;
  defaultProviderId: string;
  setDefaultProviderId: (v: string) => void;
  color: string;
  setColor: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  systemPrompt: string;
  setSystemPrompt: (v: string) => void;
}

export function ProjectBasicFields({
  locale,
  providers,
  name,
  setName,
  defaultProviderId,
  setDefaultProviderId,
  color,
  setColor,
  description,
  setDescription,
  systemPrompt,
  setSystemPrompt,
}: ProjectBasicFieldsProps) {
  return (
    <>
      <div>
        <label className="block text-xs font-medium mb-1">
          {locale === "vi" ? "Tên dự án *" : "Project name *"}
        </label>
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={
            locale === "vi"
              ? "VD: Xây dựng SaaS, Luận văn Thạc sĩ..."
              : "e.g., SaaS Launch, Thesis Research..."
          }
          className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium mb-1">
            {locale === "vi" ? "Model mặc định cho dự án" : "Project default model"}
          </label>
          <select
            value={defaultProviderId}
            onChange={(e) => setDefaultProviderId(e.target.value)}
            className="w-full rounded-lg border px-2.5 py-2 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="">
              {locale === "vi" ? "Theo mặc định chung" : "Inherit global default"}
            </option>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.model})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            {locale === "vi" ? "Màu nhận diện" : "Accent color"}
          </label>
          <div className="flex items-center gap-2 pt-1.5">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="h-6 w-6 rounded-full cursor-pointer transition-transform"
                style={{
                  backgroundColor: c,
                  transform: color === c ? "scale(1.18)" : "scale(1)",
                  outline: color === c ? "2px solid var(--text-primary)" : "none",
                  outlineOffset: "2px",
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">
          {locale === "vi" ? "Mô tả ngắn" : "Short description"}
        </label>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">
          {locale === "vi"
            ? "System Prompt riêng cho mọi cuộc trò chuyện trong Dự án"
            : "Project-wide System Prompt"}
        </label>
        <textarea
          rows={4}
          maxLength={4000}
          value={systemPrompt}
          onChange={(e) => setSystemPrompt(e.target.value)}
          placeholder={
            locale === "vi"
              ? "VD: Dự án dùng Next.js 15, TypeScript strict, Tailwind v4. Luôn đề xuất giải pháp tối giản..."
              : "e.g., This project uses Next.js 15, strict TypeScript, Tailwind v4..."
          }
          className="w-full rounded-lg border px-3 py-2 text-xs outline-none resize-y"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>
    </>
  );
}

interface ProjectPinnedRefsSectionProps {
  locale: "vi" | "en";
  pinnedRefs: WorkspaceRefItem[];
  setPinnedRefs: React.Dispatch<React.SetStateAction<WorkspaceRefItem[]>>;
  refQuery: string;
  setRefQuery: (v: string) => void;
  refResults: WorkspaceRefItem[];
  setRefResults: React.Dispatch<React.SetStateAction<WorkspaceRefItem[]>>;
}

export function ProjectPinnedRefsSection({
  locale,
  pinnedRefs,
  setPinnedRefs,
  refQuery,
  setRefQuery,
  refResults,
  setRefResults,
}: ProjectPinnedRefsSectionProps) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium">
        {locale === "vi"
          ? "Tài liệu / Ghi chú / Khóa học ghim sẵn cho Dự án"
          : "Pinned Project Context (Docs, Notes, Courses)"}
      </label>
      {pinnedRefs.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {pinnedRefs.map((ref) => (
            <span
              key={`${ref.kind}:${ref.id}`}
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              <AtSign className="h-2.5 w-2.5" />
              <span className="max-w-[160px] truncate">{ref.title}</span>
              <button
                type="button"
                onClick={() =>
                  setPinnedRefs((prev) =>
                    prev.filter((r) => !(r.kind === ref.kind && r.id === ref.id))
                  )
                }
                className="cursor-pointer opacity-75 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <div
          className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Search className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
          <input
            type="text"
            value={refQuery}
            onChange={(e) => setRefQuery(e.target.value)}
            placeholder={
              locale === "vi"
                ? "Tìm tài liệu, ghi chú hoặc khóa học để ghim..."
                : "Search documents, notes, or courses to pin..."
            }
            className="w-full bg-transparent text-xs outline-none"
          />
        </div>
        {refResults.length > 0 && (
          <div
            className="mt-1 max-h-36 overflow-y-auto pw-chat-scroll-subtle rounded-lg border divide-y text-xs"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {refResults.map((ref) => {
              const already = pinnedRefs.some((r) => r.kind === ref.kind && r.id === ref.id);
              return (
                <button
                  key={`${ref.kind}:${ref.id}`}
                  type="button"
                  disabled={already}
                  onClick={() => {
                    if (!already) setPinnedRefs((prev) => [...prev.slice(0, 11), ref]);
                    setRefQuery("");
                    setRefResults([]);
                  }}
                  className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-45"
                >
                  <span className="truncate font-medium">{ref.title}</span>
                  <span className="text-[10px] uppercase shrink-0" style={{ color: "var(--text-muted)" }}>
                    {ref.kind}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface ProjectModalFooterProps {
  editing: ChatProjectItem | null;
  locale: "vi" | "en";
  saving: boolean;
  canSave: boolean;
  onDelete?: (id: string) => Promise<void>;
  onClose: () => void;
}

export function ProjectModalFooter({
  editing,
  locale,
  saving,
  canSave,
  onDelete,
  onClose,
}: ProjectModalFooterProps) {
  return (
    <div className="flex items-center justify-between pt-1">
      {editing && onDelete ? (
        <button
          type="button"
          onClick={() => {
            void onDelete(editing.id).then(onClose);
          }}
          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
          style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{locale === "vi" ? "Xóa dự án" : "Delete"}</span>
        </button>
      ) : (
        <span />
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {locale === "vi" ? "Hủy" : "Cancel"}
        </button>
        <button
          type="submit"
          disabled={saving || !canSave}
          className="rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {saving ? "..." : locale === "vi" ? "Lưu dự án" : "Save Project"}
        </button>
      </div>
    </div>
  );
}
