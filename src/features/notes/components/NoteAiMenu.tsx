"use client";

import {
  Sparkles,
  Loader2,
  Brain,
  Wand2,
  ListCollapse,
  Layers,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteAiAction } from "../schemas";

interface NoteAiMenuProps {
  open: boolean;
  loadingAction: string | null;
  onToggle: () => void;
  onRunAction: (action: NoteAiAction) => void;
}

export function NoteAiMenu({
  open,
  loadingAction,
  onToggle,
  onRunAction,
}: NoteAiMenuProps) {
  const { t } = useApp();

  return (
    <div className="relative ml-auto">
      <button
        type="button"
        disabled={Boolean(loadingAction)}
        onClick={onToggle}
        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
        style={{
          backgroundColor: "var(--accent-soft)",
          borderColor: "var(--accent)",
          color: "var(--accent)",
        }}
      >
        {loadingAction ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Sparkles className="h-3 w-3" />
        )}
        <span>{t("aiAssist")}</span>
      </button>

      {open && (
        <div
          className="absolute right-0 top-full z-30 mt-1 w-60 rounded-xl border p-1.5 shadow-lg space-y-0.5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => onRunAction("draft_from_unit")}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            <Sparkles
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span>{t("aiDraftNoteFromUnit")}</span>
          </button>
          <button
            type="button"
            onClick={() => onRunAction("feynman_check")}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            <Brain
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span>{t("aiFeynmanCheck")}</span>
          </button>
          <button
            type="button"
            onClick={() => onRunAction("refine")}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0" />
            <span>{t("aiRefineNote")}</span>
          </button>
          <button
            type="button"
            onClick={() => onRunAction("summarize")}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            <ListCollapse className="h-3.5 w-3.5 shrink-0" />
            <span>{t("aiSummarizeNote")}</span>
          </button>
          <div
            className="my-1 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <button
            type="button"
            onClick={() => onRunAction("generate_flashcards")}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span>{t("aiGenerateFlashcardsFromNote")}</span>
          </button>
        </div>
      )}
    </div>
  );
}
