"use client";

import React, { useState } from "react";
import { CheckSquare, FolderInput, Loader2, Tag, Trash2, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface LibraryBulkBarProps {
  selectedCount: number;
  totalFilteredCount: number;
  busy: boolean;
  onSelectAll: () => void;
  onClear: () => void;
  onMoveFolder: (folder: string) => Promise<void>;
  onAddTags: (tags: string[]) => Promise<void>;
  onRequestDelete: () => void;
}

export function LibraryBulkBar({
  selectedCount,
  totalFilteredCount,
  busy,
  onSelectAll,
  onClear,
  onMoveFolder,
  onAddTags,
  onRequestDelete,
}: LibraryBulkBarProps) {
  const { t } = useApp();
  const [mode, setMode] = useState<"none" | "folder" | "tags">("none");
  const [draft, setDraft] = useState("");

  if (selectedCount === 0) return null;

  const submitDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (mode === "folder") {
      await onMoveFolder(draft.trim());
    } else if (mode === "tags") {
      const parsed = draft.split(",").map((s) => s.trim()).filter(Boolean);
      if (parsed.length > 0) await onAddTags(parsed);
    }
    setDraft("");
    setMode("none");
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-accent bg-accent-soft/40 px-4 py-2.5 text-xs">
      <div className="flex items-center gap-3">
        <span className="font-semibold text-accent">
          {selectedCount} {t("webBulkSelected")}
        </span>
        {selectedCount < totalFilteredCount && (
          <button
            type="button"
            disabled={busy}
            onClick={onSelectAll}
            className="inline-flex cursor-pointer items-center gap-1 text-text-secondary hover:text-text-primary hover:underline"
          >
            <CheckSquare className="h-3.5 w-3.5" />
            {t("webBulkSelectAll")} ({totalFilteredCount})
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onClear}
          className="inline-flex cursor-pointer items-center gap-1 text-text-secondary hover:text-text-primary hover:underline"
        >
          <X className="h-3.5 w-3.5" />
          {t("webBulkClear")}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {mode !== "none" ? (
          <form onSubmit={(e) => void submitDraft(e)} className="flex items-center gap-1.5">
            <input
              autoFocus
              value={draft}
              disabled={busy}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={mode === "folder" ? t("folderLabel") : t("tagsLabel")}
              className="w-44 rounded-lg border border-border-strong bg-bg-primary px-2.5 py-1 text-xs outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={busy}
              className="cursor-pointer rounded-lg bg-accent px-2.5 py-1 font-medium text-accent-foreground disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t("save")}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("none");
                setDraft("");
              }}
              className="cursor-pointer rounded-lg border border-border-subtle bg-bg-elevated px-2 py-1"
            >
              {t("cancel")}
            </button>
          </form>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setMode("folder");
                setDraft("");
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 font-medium hover:border-accent hover:text-accent"
            >
              <FolderInput className="h-3.5 w-3.5" />
              {t("webBulkMoveFolder")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setMode("tags");
                setDraft("");
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 font-medium hover:border-accent hover:text-accent"
            >
              <Tag className="h-3.5 w-3.5" />
              {t("webBulkAddTags")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onRequestDelete}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-danger-soft px-2.5 py-1.5 font-medium text-danger hover:opacity-90"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("webBulkDelete")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
