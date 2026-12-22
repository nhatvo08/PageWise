"use client";

import React, { useState } from "react";
import { Brain, Plus, Trash2 } from "lucide-react";
import type { ChatMemoryItem } from "../../chat-settings-types";
import type { AppSettingsValues } from "../../types";

export interface ChatMemorySettingsSectionProps {
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

export function ChatMemorySettingsSection({
  appSettings,
  locale,
  onUpdateSettings,
}: ChatMemorySettingsSectionProps) {
  const isVi = locale === "vi";
  const [draft, setDraft] = useState("");
  const memories = appSettings.chatMemoryItems;

  const saveMemory = () => {
    const content = draft.trim();
    if (!content) return;
    const now = Date.now();
    const item: ChatMemoryItem = {
      id: `mem-${now}-${Math.random().toString(36).slice(2, 7)}`,
      content: content.slice(0, 1200),
      enabled: true,
      createdAt: now,
      updatedAt: now,
    };
    onUpdateSettings(
      { chatMemoryItems: [...memories, item].slice(-60) },
      { immediate: true }
    );
    setDraft("");
  };

  const toggleMemory = (id: string) => {
    onUpdateSettings(
      {
        chatMemoryItems: memories.map((item) =>
          item.id === id
            ? { ...item, enabled: !item.enabled, updatedAt: Date.now() }
            : item
        ),
      },
      { immediate: true }
    );
  };

  const deleteMemory = (id: string) => {
    onUpdateSettings(
      { chatMemoryItems: memories.filter((item) => item.id !== id) },
      { immediate: true }
    );
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-1.5">
        <Brain className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi
            ? `Bộ nhớ AI dùng chung (${memories.filter((m) => m.enabled).length}/${memories.length} đang bật)`
            : `Shared AI Memory (${memories.filter((m) => m.enabled).length}/${memories.length} active)`}
        </span>
      </div>
      <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
        {isVi
          ? "Những điều bạn muốn AI nhớ xuyên suốt các cuộc trò chuyện (sở thích, ngữ cảnh học tập, cách trình bày...). Có thể tắt hoặc xóa bất cứ lúc nào."
          : "Facts you want the assistant to remember across conversations (preferences, learning context, response style...). Disable or delete them at any time."}
      </p>
      <div
        className="rounded-2xl border p-3 space-y-2"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <textarea
          rows={2}
          maxLength={1200}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            isVi
              ? "VD: Tôi đang học về hệ điều hành; thích giải thích bằng ví dụ thực tế và trả lời ngắn gọn."
              : "E.g. I am studying operating systems; prefer practical examples and concise answers."
          }
          className="w-full rounded-xl border px-3 py-1.5 text-xs outline-none resize-y"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        />
        <div className="flex justify-end">
          <button
            type="button"
            disabled={!draft.trim()}
            onClick={saveMemory}
            className="inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Plus className="h-3 w-3" />
            {isVi ? "Thêm vào bộ nhớ" : "Add memory"}
          </button>
        </div>
      </div>
      {memories.length > 0 && (
        <div className="space-y-1.5">
          {memories.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border px-3 py-2 flex items-start justify-between gap-3"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: item.enabled
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                opacity: item.enabled ? 1 : 0.65,
              }}
            >
              <p className="min-w-0 flex-1 text-[11px] leading-relaxed">
                {item.content}
              </p>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleMemory(item.id)}
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: item.enabled
                      ? "var(--accent-soft)"
                      : "var(--bg-secondary)",
                    color: item.enabled
                      ? "var(--accent)"
                      : "var(--text-muted)",
                  }}
                >
                  {item.enabled ? "ON" : "OFF"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteMemory(item.id)}
                  className="rounded-lg p-1 cursor-pointer hover:bg-[var(--danger-soft)]"
                  style={{ color: "var(--danger)" }}
                  title={isVi ? "Xóa" : "Delete"}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
