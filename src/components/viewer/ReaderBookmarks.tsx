"use client";

import React from "react";
import { Bookmark, Check, Pencil, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { BookmarkItem } from "./types";

interface ReaderBookmarksProps {
  bookmarks: BookmarkItem[];
  t: ReturnType<typeof useApp>["t"];
  currentUnit: number;
  editingBmId: string | null;
  bmTitleDraft: string;
  setBmTitleDraft: React.Dispatch<React.SetStateAction<string>>;
  bmNoteDraft: string;
  setBmNoteDraft: React.Dispatch<React.SetStateAction<string>>;
  setEditingBmId: React.Dispatch<React.SetStateAction<string | null>>;
  saveEditBookmark: (bm: BookmarkItem) => Promise<void>;
  onNavigate: (unitIndex: number, snippet?: string, opts?: { highlightId?: string; }) => void;
  startEditBookmark: (bm: BookmarkItem) => void;
  onDeleteBookmark: (id: string) => Promise<void>;
}

export function ReaderBookmarks({
  bookmarks, t, currentUnit, editingBmId, bmTitleDraft, setBmTitleDraft, bmNoteDraft,
  setBmNoteDraft, setEditingBmId, saveEditBookmark, onNavigate, startEditBookmark,
  onDeleteBookmark,
}: ReaderBookmarksProps) {
  return (
    <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
      {bookmarks.length === 0 ? (
        <div className="py-10 px-3 text-center space-y-2">
          <Bookmark
            className="mx-auto h-7 w-7 opacity-35"
            style={{ color: "var(--text-muted)" }}
          />
          <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
            {t("bookmarkEmptyTitle")}
          </p>
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {t("bookmarkEmptyHint")}
          </p>
        </div>
      ) : (
        bookmarks.map((bm) => {
          const isCurrent = bm.unitIndex === currentUnit;
          const isEditing = editingBmId === bm.id;

          return (
            <div
              key={bm.id}
              className="group rounded-xl border p-2.5 transition-colors space-y-1.5"
              style={{
                backgroundColor: isCurrent
                  ? "var(--accent-soft)"
                  : "var(--bg-elevated)",
                borderColor: isCurrent
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              }}
            >
              {isEditing ? (
                <div className="space-y-1.5">
                  <input
                    value={bmTitleDraft}
                    onChange={(e) => setBmTitleDraft(e.target.value)}
                    className="w-full rounded-md border px-2 py-1 text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-strong)",
                    }}
                  />
                  <textarea
                    rows={2}
                    value={bmNoteDraft}
                    onChange={(e) => setBmNoteDraft(e.target.value)}
                    placeholder={t("bookmarkNotePlaceholder")}
                    className="w-full resize-none rounded-md border px-2 py-1 text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingBmId(null)}
                      className="rounded px-2 py-0.5 text-[11px] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {t("tocCancel")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void saveEditBookmark(bm)}
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-foreground)",
                      }}
                    >
                      <Check className="h-3 w-3" />
                      <span>{t("tocSave")}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => onNavigate(bm.unitIndex)}
                      className="flex-1 min-w-0 text-left space-y-0.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <Bookmark
                          className="h-3 w-3 shrink-0"
                          fill="currentColor"
                          style={{ color: "var(--accent)" }}
                        />
                        <span className="text-xs font-semibold truncate">
                          {bm.title}
                        </span>
                      </div>
                      <span
                        className="inline-block text-[10px] font-mono"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {bm.unitLabel}
                      </span>
                    </button>

                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditBookmark(bm)}
                        className="rounded p-1 cursor-pointer hover:bg-[var(--bg-hover)]"
                        style={{ color: "var(--text-secondary)" }}
                        title={t("tocEdit")}
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteBookmark(bm.id)}
                        className="rounded p-1 cursor-pointer hover:bg-[var(--danger-soft)]"
                        style={{ color: "var(--danger)" }}
                        title={t("bookmarkRemove")}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {bm.note && (
                    <p
                      className="text-[11px] leading-relaxed line-clamp-3 pl-4"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {bm.note}
                    </p>
                  )}
                </>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
