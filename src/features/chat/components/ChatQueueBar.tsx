"use client";

import React, { useState } from "react";
import { Check, CornerDownRight, ListOrdered, Pencil, Play, Trash2, X } from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import type { QueuedChatMessage } from "../hooks/useChatQueueAndSteer";

interface ChatQueueBarProps {
  queue: QueuedChatMessage[];
  full?: boolean;
  lastSteeredNotice?: string | null;
  locale: "vi" | "en";
  onEdit: (id: string, nextText: string) => void;
  onRemove: (id: string) => void;
  onSendNow?: (id: string) => void;
  onClearAll?: () => void;
}

export function ChatQueueBar({
  queue,
  full,
  lastSteeredNotice,
  locale,
  onEdit,
  onRemove,
  onSendNow,
  onClearAll,
}: ChatQueueBarProps) {
  const isVi = locale === "vi";
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  if (!full && queue.length === 0 && !lastSteeredNotice) return null;

  return (
    <div className="mb-1.5 space-y-1.5 text-[11.5px]">
      {full && <p role="status">{translations[locale].chatQueueFull}</p>}
      {lastSteeredNotice && (
        <div
          className="flex items-center gap-2 rounded-xl border px-2.5 py-1.5"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <CornerDownRight className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate font-medium">
            {isVi
              ? `Đã tiêm chỉnh hướng vào bước tiếp theo: "${lastSteeredNotice}"`
              : `Injected steering for next step: "${lastSteeredNotice}"`}
          </span>
        </div>
      )}

      {queue.length > 0 && (
        <div
          data-testid="chat-queue-bar"
          className="rounded-xl border px-2.5 py-2 space-y-1.5"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold"
              style={{ color: "var(--text-secondary)" }}
            >
              <ListOrdered className="h-3.5 w-3.5 text-[var(--accent)]" />
              {isVi
                ? `Hàng đợi (${queue.length}) — sẽ tự gửi sau khi AI xong`
                : `Queued (${queue.length}) — auto-sends when reply finishes`}
            </span>
            {onClearAll && queue.length > 1 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-[10.5px] cursor-pointer hover:underline"
                style={{ color: "var(--text-muted)" }}
              >
                {isVi ? "Xóa hết" : "Clear all"}
              </button>
            )}
          </div>

          <div className="space-y-1">
            {queue.map((item, idx) => {
              const isEditing = editingId === item.id;
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-1.5 rounded-lg border px-2 py-1"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span
                    className="font-mono text-[10px] shrink-0 opacity-65"
                    style={{ color: "var(--text-muted)" }}
                  >
                    #{idx + 1}
                  </span>

                  {isEditing ? (
                    <>
                      <input
                        autoFocus
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            onEdit(item.id, draft);
                            setEditingId(null);
                          } else if (e.key === "Escape") {
                            setEditingId(null);
                          }
                        }}
                        className="flex-1 bg-transparent text-[11.5px] outline-none"
                        style={{ color: "var(--text-primary)" }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onEdit(item.id, draft);
                          setEditingId(null);
                        }}
                        className="p-0.5 rounded hover:bg-[var(--bg-secondary)] cursor-pointer text-emerald-500"
                        title={isVi ? "Lưu" : "Save"}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="p-0.5 rounded hover:bg-[var(--bg-secondary)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                        title={isVi ? "Hủy" : "Cancel"}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span
                        className="flex-1 truncate"
                        style={{ color: "var(--text-primary)" }}
                        title={item.text}
                      >
                        {item.text}
                      </span>
                      {onSendNow && (
                        <button
                          type="button"
                          onClick={() => onSendNow(item.id)}
                          className="p-1 rounded hover:bg-[var(--bg-secondary)] cursor-pointer"
                          style={{ color: "var(--accent)" }}
                          title={
                            isVi
                              ? "Dừng lượt hiện tại & gửi ngay"
                              : "Stop current turn & send now"
                          }
                        >
                          <Play className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(item.id);
                          setDraft(item.text);
                        }}
                        className="p-1 rounded hover:bg-[var(--bg-secondary)] cursor-pointer"
                        style={{ color: "var(--text-secondary)" }}
                        title={isVi ? "Sửa tin chờ" : "Edit queued message"}
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemove(item.id)}
                        className="p-1 rounded hover:bg-[var(--bg-secondary)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                        title={isVi ? "Xóa khỏi hàng đợi" : "Remove from queue"}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
