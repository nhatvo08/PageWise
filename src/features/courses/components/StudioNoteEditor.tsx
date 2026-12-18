"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  Edit3,
  Eye,
  Maximize2,
  Pin,
  Save,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseStudioItem, CrossDocCitation } from "../schemas";
import { CourseCitationMarkdown } from "./CourseCitationMarkdown";

interface StudioNoteEditorProps {
  item: CourseStudioItem;
  onBack: () => void;
  onExpandFocus?: () => void;
  onSave: (
    itemId: string,
    updates: { title?: string; contentMarkdown?: string; isPinned?: boolean }
  ) => Promise<void>;
  onDelete: (itemId: string) => Promise<void>;
  onInspectCitation: (citation: CrossDocCitation) => void;
}

export function StudioNoteEditor({
  item,
  onBack,
  onExpandFocus,
  onSave,
  onDelete,
  onInspectCitation,
}: StudioNoteEditorProps) {
  const { locale, t } = useApp();
  const [title, setTitle] = useState(item.title);
  const [content, setContent] = useState(item.contentMarkdown);
  const [editing, setEditing] = useState(!item.contentMarkdown.trim());
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setTitle(item.title);
    setContent(item.contentMarkdown);
    setEditing(!item.contentMarkdown.trim());
    setErrorMsg(null);
  }, [item.id, item.title, item.contentMarkdown]);

  const dirty = title !== item.title || content !== item.contentMarkdown;

  const handleSave = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave(item.id, {
        title: title.trim(),
        contentMarkdown: content,
      });
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1400);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save note");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async () => {
    setErrorMsg(null);
    try {
      await onSave(item.id, { isPinned: !item.isPinned });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to update pin state"
      );
    }
  };

  const handleDelete = async () => {
    setErrorMsg(null);
    try {
      await onDelete(item.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete note");
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Toolbar */}
      <div
        className="flex items-center justify-between gap-1.5 border-b px-3 py-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-80"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Studio</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {editing ? <Eye className="h-3 w-3" /> : <Edit3 className="h-3 w-3" />}
            <span>
              {editing
                ? locale === "vi"
                  ? "Xem"
                  : "Preview"
                : locale === "vi"
                  ? "Sửa"
                  : "Edit"}
            </span>
          </button>

          {dirty && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {savedFlash ? (
                <Check className="h-3 w-3" />
              ) : (
                <Save className="h-3 w-3" />
              )}
              <span>{t("save")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleTogglePin()}
            title="Pin"
            className="rounded-lg p-1.5 cursor-pointer"
            style={{
              color: item.isPinned ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <Pin className="h-3.5 w-3.5" />
          </button>

          {onExpandFocus && (
            <button
              type="button"
              onClick={onExpandFocus}
              title={t("nbFocusView")}
              className="rounded-lg p-1.5 cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleDelete()}
            title={t("delete")}
            className="rounded-lg p-1.5 cursor-pointer"
            style={{ color: "var(--danger)" }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Editor / Viewer Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {errorMsg && (
          <div
            className="rounded-xl px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            {errorMsg}
          </div>
        )}
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full bg-transparent text-sm font-bold outline-none border-b pb-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        />

        {editing ? (
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={16}
            placeholder={
              locale === "vi"
                ? "Viết ghi chú tổng hợp của bạn (hỗ trợ Markdown & LaTeX)..."
                : "Write your study note (supports Markdown & LaTeX)..."
            }
            className="w-full min-h-[300px] rounded-xl border p-3 text-xs font-mono outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
        ) : (
          <CourseCitationMarkdown
            content={content || "_Empty note_"}
            citations={item.citations}
            onInspectCitation={onInspectCitation}
            className="reader-prose text-[13px]"
          />
        )}
      </div>
    </div>
  );
}
