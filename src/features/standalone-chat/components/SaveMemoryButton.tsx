"use client";

import React, { useState } from "react";
import { Brain, Check, Loader2, X } from "lucide-react";

interface SaveMemoryButtonProps {
  defaultContent: string;
  locale: "vi" | "en";
  onSave: (content: string) => Promise<void>;
}

export function SaveMemoryButton({
  defaultContent,
  locale,
  onSave,
}: SaveMemoryButtonProps) {
  const isVi = locale === "vi";
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleOpen = () => {
    setDraft(defaultContent.replace(/\s+/g, " ").trim().slice(0, 1200));
    setSaved(false);
    setOpen(true);
  };

  const handleSave = async () => {
    if (!draft.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(draft);
      setSaved(true);
      setTimeout(() => {
        setOpen(false);
        setSaved(false);
      }, 900);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 cursor-pointer transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        title={
          isVi
            ? "Lưu điều quan trọng vào Bộ nhớ AI dùng chung"
            : "Save something important to shared AI Memory"
        }
      >
        <Brain className="h-3.5 w-3.5" />
        <span>{isVi ? "Ghi nhớ" : "Remember"}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[var(--z-modal,80)] flex items-center justify-center bg-black/45 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border p-4 shadow-2xl space-y-3"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Brain
                  className="h-4 w-4"
                  style={{ color: "var(--accent)" }}
                />
                <span>{isVi ? "Ghi nhớ điều này" : "Remember this"}</span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-lg p-1 hover:bg-[var(--bg-secondary)]"
                title={isVi ? "Đóng" : "Close"}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {isVi
                ? "Thông tin này sẽ được dùng làm ngữ cảnh trong các cuộc trò chuyện sau. Bạn có thể sửa hoặc xóa trong Cài đặt Chat AI → Quy tắc."
                : "This will be used as context in future conversations. Edit or delete it in AI Chat Settings → Rules."}
            </p>
            <textarea
              autoFocus
              rows={4}
              maxLength={1200}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={
                isVi
                  ? "VD: Tôi thích giải thích ngắn gọn, có ví dụ thực tế..."
                  : "E.g. I prefer concise explanations with practical examples..."
              }
              className="w-full resize-y rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full px-3 py-1 text-xs cursor-pointer hover:bg-[var(--bg-secondary)]"
                style={{ color: "var(--text-secondary)" }}
              >
                {isVi ? "Hủy" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={!draft.trim() || saving || saved}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {saving ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : saved ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Brain className="h-3 w-3" />
                )}
                {saved
                  ? isVi
                    ? "Đã ghi nhớ"
                    : "Remembered"
                  : isVi
                    ? "Lưu vào bộ nhớ"
                    : "Save to memory"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
