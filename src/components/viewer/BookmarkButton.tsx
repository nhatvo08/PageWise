"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bookmark, Check, Loader2, Trash2, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { BookmarkItem } from "./types";

interface BookmarkButtonProps {
  currentUnit: number;
  currentUnitLabel: string;
  currentUnitHeading: string;
  activeBookmark: BookmarkItem | null;
  shortcutTriggerNonce?: number;
  onCreate: (payload: {
    unitIndex: number;
    unitLabel: string;
    title: string;
    note?: string;
  }) => Promise<BookmarkItem | null>;
  onUpdate: (
    id: string,
    patch: { title?: string; note?: string }
  ) => Promise<BookmarkItem | null>;
  onDelete: (id: string) => Promise<void>;
}

export function BookmarkButton({
  currentUnit,
  currentUnitLabel,
  currentUnitHeading,
  activeBookmark,
  shortcutTriggerNonce = 0,
  onCreate,
  onUpdate,
  onDelete,
}: BookmarkButtonProps) {
  const { t } = useApp();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const lastTriggerRef = useRef(shortcutTriggerNonce);

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (activeBookmark) {
      setTitleDraft(activeBookmark.title);
      setNoteDraft(activeBookmark.note);
    }
  }, [activeBookmark]);

  // Close popover when switching units
  useEffect(() => {
    setOpen(false);
    setJustAdded(false);
  }, [currentUnit]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleToggleClick = async () => {
    if (busy) return;
    if (activeBookmark) {
      setTitleDraft(activeBookmark.title);
      setNoteDraft(activeBookmark.note);
      setJustAdded(false);
      setOpen((prev) => !prev);
      return;
    }

    // 1-click instant bookmark save, then show non-blocking quick-edit popover
    setBusy(true);
    try {
      const defaultTitle =
        currentUnitHeading &&
        currentUnitHeading.toLowerCase() !== currentUnitLabel.toLowerCase()
          ? `${currentUnitLabel} · ${currentUnitHeading}`
          : currentUnitLabel;
      const created = await onCreate({
        unitIndex: currentUnit,
        unitLabel: currentUnitLabel,
        title: defaultTitle.slice(0, 200),
      });
      if (created) {
        setTitleDraft(created.title);
        setNoteDraft(created.note);
        setJustAdded(true);
        setOpen(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleClickRef = useRef(handleToggleClick);
  handleToggleClickRef.current = handleToggleClick;

  // Handle keyboard shortcut trigger (B)
  useEffect(() => {
    if (shortcutTriggerNonce === lastTriggerRef.current) return;
    lastTriggerRef.current = shortcutTriggerNonce;
    void handleToggleClickRef.current();
  }, [shortcutTriggerNonce]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBookmark || busy) return;
    setBusy(true);
    try {
      await onUpdate(activeBookmark.id, {
        title: titleDraft.trim() || activeBookmark.unitLabel,
        note: noteDraft.trim(),
      });
      setSavedNotice(true);
      setJustAdded(false);
      window.setTimeout(() => {
        setSavedNotice(false);
        setOpen(false);
      }, 650);
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (!activeBookmark || busy) return;
    setBusy(true);
    try {
      await onDelete(activeBookmark.id);
      setOpen(false);
      setJustAdded(false);
    } finally {
      setBusy(false);
    }
  };

  const isBookmarked = Boolean(activeBookmark);

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => void handleToggleClick()}
        disabled={busy}
        className="flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium cursor-pointer transition-colors hover:opacity-85 disabled:opacity-60"
        style={{
          backgroundColor: isBookmarked ? "var(--accent-soft)" : "var(--bg-primary)",
          borderColor: isBookmarked ? "var(--accent)" : "var(--border-subtle)",
          color: isBookmarked ? "var(--accent)" : "var(--text-secondary)",
        }}
        title={isBookmarked ? t("bookmarkEditTip") : t("bookmarkAddTip")}
        aria-label={isBookmarked ? t("bookmarkEditTip") : t("bookmarkAddTip")}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Bookmark
            className="h-3.5 w-3.5"
            fill={isBookmarked ? "currentColor" : "none"}
          />
        )}
      </button>

      {open && activeBookmark && (
        <form
          onSubmit={handleSave}
          className="absolute right-0 top-9 z-40 w-72 rounded-xl border p-3 shadow-xl space-y-2.5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-xs font-semibold flex items-center gap-1.5"
              style={{ color: "var(--accent)" }}
            >
              <Bookmark className="h-3.5 w-3.5" fill="currentColor" />
              <span>{justAdded ? t("bookmarkAdded") : t("bookmarkEditTitle")}</span>
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-0.5 cursor-pointer opacity-70 hover:opacity-100"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-1.5">
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              placeholder={t("bookmarkTitlePlaceholder")}
              className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
            <textarea
              rows={2}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder={t("bookmarkNotePlaceholder")}
              className="w-full resize-none rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRemove()}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-85"
              style={{
                color: "var(--danger)",
                backgroundColor: "var(--danger-soft)",
              }}
            >
              <Trash2 className="h-3 w-3" />
              <span>{t("bookmarkRemove")}</span>
            </button>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {savedNotice ? (
                <Check className="h-3 w-3" />
              ) : null}
              <span>{savedNotice ? t("saved") : t("tocSave")}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
