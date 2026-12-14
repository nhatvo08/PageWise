"use client";

import { BookOpen, Send, Square, StickyNote, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TextSelectionInfo } from "@/contracts";

interface ChatComposerProps {
  scope: "selection" | "unit" | "book";
  currentUnit: number;
  currentUnitLabel?: string;
  includeNotes: boolean;
  attachedSelection: TextSelectionInfo | null;
  input: string;
  streaming: boolean;
  onScopeChange: (scope: "unit" | "book") => void;
  onToggleIncludeNotes: () => void;
  onClearSelection: () => void;
  onInputChange: (val: string) => void;
  onSend: () => void;
  onStop: () => void;
}

export function ChatComposer({
  scope,
  currentUnit,
  currentUnitLabel,
  includeNotes,
  attachedSelection,
  input,
  streaming,
  onScopeChange,
  onToggleIncludeNotes,
  onClearSelection,
  onInputChange,
  onSend,
  onStop,
}: ChatComposerProps) {
  const { t } = useApp();

  return (
    <div
      className="border-t p-3 space-y-2 shrink-0"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        {(
          [
            { key: "book", label: t("chatScopeBook") },
            {
              key: "unit",
              label: currentUnitLabel
                ? `${currentUnitLabel.slice(0, 32)}${currentUnitLabel.length > 32 ? "…" : ""}`
                : `${t("chatScopeUnit")} (${currentUnit})`,
            },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onScopeChange(item.key)}
            className="rounded-md border px-2 py-0.5 font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor:
                !attachedSelection && scope === item.key
                  ? "var(--accent-soft)"
                  : "var(--bg-primary)",
              borderColor:
                !attachedSelection && scope === item.key
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color:
                !attachedSelection && scope === item.key
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            {item.label}
          </button>
        ))}

        <button
          type="button"
          onClick={onToggleIncludeNotes}
          className="ml-auto inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium cursor-pointer transition-colors"
          style={{
            backgroundColor: includeNotes
              ? "var(--accent-soft)"
              : "var(--bg-primary)",
            borderColor: includeNotes
              ? "var(--accent)"
              : "var(--border-subtle)",
            color: includeNotes ? "var(--accent)" : "var(--text-secondary)",
          }}
          title={t("includeNotesInChatHint")}
        >
          <StickyNote className="h-3 w-3" />
          <span>{t("includeNotesInChat")}</span>
        </button>
      </div>

      {attachedSelection && (
        <div
          className="flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
          }}
        >
          <div className="min-w-0">
            <div
              className="text-[10px] font-semibold flex items-center gap-1"
              style={{ color: "var(--accent)" }}
            >
              <BookOpen className="h-3 w-3" />
              <span>
                {t("chatScopeSelection")} · {attachedSelection.unitLabel}
              </span>
            </div>
            <p className="line-clamp-2 text-[11px] mt-0.5">
              “{attachedSelection.text}”
            </p>
          </div>
          <button
            type="button"
            onClick={onClearSelection}
            className="p-0.5 cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
        className="flex items-end gap-2"
      >
        <textarea
          rows={2}
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder={t("chatPlaceholder")}
          className="flex-1 resize-none rounded-xl border px-3 py-2 text-sm outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
        {streaming ? (
          <button
            type="button"
            onClick={onStop}
            className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
            title={t("stopGenerating")}
          >
            <Square className="h-4 w-4 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0 cursor-pointer disabled:opacity-45"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
            title={t("chatSend")}
          >
            <Send className="h-4 w-4" />
          </button>
        )}
      </form>
    </div>
  );
}
