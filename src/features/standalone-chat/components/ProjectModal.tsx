"use client";

import React, { useEffect, useState } from "react";
import { FolderPlus, Trash2, X } from "lucide-react";
import type { ProviderRow } from "@/features/settings";
import type { ChatProjectItem } from "../types";

interface ProjectModalProps {
  open: boolean;
  editing: ChatProjectItem | null;
  providers: ProviderRow[];
  locale: "vi" | "en";
  onClose: () => void;
  onSave: (payload: Partial<ChatProjectItem> & { name: string }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

const COLORS = [
  "#6366f1",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
];

export function ProjectModal({
  open,
  editing,
  providers,
  locale,
  onClose,
  onSave,
  onDelete,
}: ProjectModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [defaultProviderId, setDefaultProviderId] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? "");
    setDescription(editing?.description ?? "");
    setColor(editing?.color || COLORS[0]);
    setSystemPrompt(editing?.systemPrompt ?? "");
    setDefaultProviderId(editing?.defaultProviderId ?? "");
  }, [editing, open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave({
        id: editing?.id,
        name: name.trim(),
        description: description.trim(),
        color,
        systemPrompt: systemPrompt.trim(),
        defaultProviderId: defaultProviderId || null,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border p-5 shadow-2xl space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderPlus className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <h3 className="text-sm font-semibold">
              {editing
                ? locale === "vi"
                  ? "Chỉnh sửa Dự án / Thư mục"
                  : "Edit Project"
                : locale === "vi"
                  ? "Tạo Dự án / Thư mục mới"
                  : "New Project"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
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
                {COLORS.map((c) => (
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
        </div>

        <div className="flex items-center justify-between pt-1">
          {editing && onDelete ? (
            <button
              type="button"
              onClick={() => {
                void onDelete(editing.id).then(onClose);
              }}
              className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                borderColor: "var(--danger)",
                color: "var(--danger)",
              }}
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
              disabled={saving || !name.trim()}
              className="rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {saving
                ? "..."
                : locale === "vi"
                  ? "Lưu dự án"
                  : "Save Project"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
