"use client";

import { useState } from "react";
import { Check, MessageSquare, Plus, Trash2, X } from "lucide-react";
import type { WordComment } from "../word-source";
import { fieldStyle } from "./ArtifactControls";

interface WordCommentsSidebarProps {
  comments: WordComment[];
  locale: "vi" | "en";
  selectedQuote?: string;
  onAdd: (text: string, quote?: string) => void;
  onToggleResolve: (id: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function WordCommentsSidebar({
  comments,
  locale,
  selectedQuote,
  onAdd,
  onToggleResolve,
  onDelete,
  onClose,
}: WordCommentsSidebarProps) {
  const vi = locale === "vi";
  const [draft, setDraft] = useState("");

  function submit() {
    if (!draft.trim()) return;
    onAdd(draft.trim(), selectedQuote?.trim() || undefined);
    setDraft("");
  }

  return (
    <aside className="flex w-64 shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-xs">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2">
        <span className="flex items-center gap-1.5 font-semibold text-[#2B579A]">
          <MessageSquare className="size-3.5" />
          {vi ? `Ghi chú (${comments.length})` : `Comments (${comments.length})`}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
          aria-label="Close"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="border-b border-[var(--border-subtle)] p-2.5">
        {selectedQuote && (
          <p className="mb-1.5 truncate rounded bg-[#2B579A]/10 px-2 py-1 text-[11px] italic text-[#2B579A]">
            “{selectedQuote}”
          </p>
        )}
        <textarea
          rows={2}
          className={fieldStyle + " w-full resize-none"}
          placeholder={vi ? "Thêm ghi chú nhận xét..." : "Add a review comment..."}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
        />
        <button
          type="button"
          disabled={!draft.trim()}
          onClick={submit}
          className="mt-1.5 inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-md bg-[#2B579A] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#22467c] disabled:opacity-40"
        >
          <Plus className="size-3.5" />
          {vi ? "Thêm ghi chú" : "Add Comment"}
        </button>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
        {comments.length === 0 ? (
          <p className="py-6 text-center text-[11px] text-[var(--text-muted)]">
            {vi ? "Chưa có ghi chú nào." : "No comments yet."}
          </p>
        ) : (
          comments.map(c => (
            <div
              key={c.id}
              className={`rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-2.5 ${
                c.resolved ? "opacity-60" : ""
              }`}
            >
              <div className="mb-1 flex items-center justify-between gap-1">
                <span className="font-semibold text-[var(--text-primary)]">{c.author}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onToggleResolve(c.id)}
                    title={c.resolved ? (vi ? "Mở lại" : "Reopen") : (vi ? "Đánh dấu đã xử lý" : "Resolve")}
                    className={`inline-flex size-5 cursor-pointer items-center justify-center rounded hover:bg-[var(--bg-elevated)] ${
                      c.resolved ? "text-emerald-600" : "text-[var(--text-muted)]"
                    }`}
                  >
                    <Check className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(c.id)}
                    title={vi ? "Xóa" : "Delete"}
                    className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-red-500"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
              {c.quote && (
                <p className="mb-1 truncate border-l-2 border-[#2B579A] pl-1.5 text-[11px] italic text-[var(--text-muted)]">
                  “{c.quote}”
                </p>
              )}
              <p className="whitespace-pre-wrap text-xs text-[var(--text-secondary)]">{c.text}</p>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
