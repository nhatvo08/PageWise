"use client";

import { useRef } from "react";
import {
  Sparkles,
  Loader2,
  Brain,
  Wand2,
  ListCollapse,
  Layers,
  ChevronDown,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteAiAction } from "../schemas";
import { AnchoredMenu } from "./AnchoredMenu";

interface NoteAiMenuProps {
  open: boolean;
  loadingAction: string | null;
  hasDocument?: boolean;
  hasContent?: boolean;
  onToggle: () => void;
  onClose?: () => void;
  onRunAction: (action: NoteAiAction) => void;
  className?: string;
}

export function NoteAiMenu({
  open,
  loadingAction,
  hasDocument = true,
  hasContent = true,
  onToggle,
  onClose,
  onRunAction,
  className = "relative ml-auto",
}: NoteAiMenuProps) {
  const { t, locale } = useApp();
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const handleClose = () => {
    if (onClose) {
      onClose();
    } else if (open) {
      onToggle();
    }
  };

  const docRequiredTip =
    locale === "vi"
      ? "Cần gắn ghi chú với một tài liệu trong Properties để dùng tính năng này"
      : "Link this note to a document in Properties to use this action";
  const contentRequiredTip =
    locale === "vi"
      ? "Hãy viết nội dung ghi chú trước khi chạy hành động này"
      : "Write some note content before running this action";

  return (
    <div className={className}>
      <button
        ref={triggerRef}
        type="button"
        disabled={Boolean(loadingAction)}
        onClick={onToggle}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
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
        <ChevronDown
          className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      <AnchoredMenu
        open={open}
        anchorRef={triggerRef}
        onClose={handleClose}
        align="right"
        width={260}
      >
        <button
          type="button"
          role="menuitem"
          disabled={!hasDocument}
          title={!hasDocument ? docRequiredTip : undefined}
          onClick={() => hasDocument && onRunAction("draft_from_unit")}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-transparent"
        >
          <Sparkles
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <span className="flex-1">{t("aiDraftNoteFromUnit")}</span>
        </button>
        <button
          type="button"
          role="menuitem"
          disabled={!hasContent}
          title={!hasContent ? contentRequiredTip : undefined}
          onClick={() => hasContent && onRunAction("feynman_check")}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-transparent"
        >
          <Brain
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <span className="flex-1">{t("aiFeynmanCheck")}</span>
        </button>
        <button
          type="button"
          role="menuitem"
          disabled={!hasContent}
          title={!hasContent ? contentRequiredTip : undefined}
          onClick={() => hasContent && onRunAction("refine")}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-transparent"
        >
          <Wand2 className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{t("aiRefineNote")}</span>
        </button>
        <button
          type="button"
          role="menuitem"
          disabled={!hasContent}
          title={!hasContent ? contentRequiredTip : undefined}
          onClick={() => hasContent && onRunAction("summarize")}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-transparent"
        >
          <ListCollapse className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{t("aiSummarizeNote")}</span>
        </button>
        <div
          className="my-1 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        />
        <button
          type="button"
          role="menuitem"
          disabled={!hasDocument || !hasContent}
          title={
            !hasDocument
              ? docRequiredTip
              : !hasContent
                ? contentRequiredTip
                : undefined
          }
          onClick={() =>
            hasDocument && hasContent && onRunAction("generate_flashcards")
          }
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-transparent"
        >
          <Layers className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{t("aiGenerateFlashcardsFromNote")}</span>
        </button>
      </AnchoredMenu>
    </div>
  );
}
