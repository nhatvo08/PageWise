"use client";

import React, { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { LibraryDoc } from "../types";

interface QuickEditDocModalProps {
  doc: LibraryDoc | null;
  saving: boolean;
  onClose: () => void;
  onSave: (
    docId: string,
    patch: { title: string; author: string; folder: string; tags: string[] }
  ) => Promise<void>;
}

export function QuickEditDocModal({
  doc,
  saving,
  onClose,
  onSave,
}: QuickEditDocModalProps) {
  const { t } = useApp();
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [folder, setFolder] = useState("");
  const [tagsRaw, setTagsRaw] = useState("");

  useEffect(() => {
    if (!doc) return;
    setTitle(doc.title);
    setAuthor(doc.author || "");
    setFolder(doc.folder || "");
    setTagsRaw(doc.tags.join(", "));
  }, [doc]);

  if (!doc) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    const tags = tagsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
    await onSave(doc.id, {
      title: title.trim(),
      author: author.trim(),
      folder: folder.trim(),
      tags,
    });
  };

  const inputCls =
    "w-full rounded-lg border border-border-strong bg-bg-primary px-3 py-2 text-sm outline-none focus:border-accent";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("webEditMetadata")}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-border-subtle bg-bg-elevated p-5 shadow-xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{t("webEditMetadata")}</h2>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-text-muted hover:bg-bg-secondary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">Title</label>
            <input
              required
              maxLength={300}
              value={title}
              disabled={saving}
              onChange={(e) => setTitle(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">Author</label>
            <input
              maxLength={200}
              value={author}
              disabled={saving}
              onChange={(e) => setAuthor(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              {t("folderLabel")}
            </label>
            <input
              maxLength={100}
              value={folder}
              disabled={saving}
              onChange={(e) => setFolder(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">
              {t("tagsLabel")}
            </label>
            <input
              value={tagsRaw}
              disabled={saving}
              onChange={(e) => setTagsRaw(e.target.value)}
              className={inputCls}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-border-subtle bg-bg-secondary px-4 py-2 text-xs font-medium"
            >
              {t("cancel")}
            </button>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t("save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
