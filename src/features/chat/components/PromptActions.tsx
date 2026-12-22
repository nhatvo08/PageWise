"use client";

import { useContext, useEffect, useState } from "react";
import { Bookmark, Check, ChevronLeft, ChevronRight, Copy, Pencil } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import type { ChatMessageItem } from "../schemas";
import { PromptMarks } from "./ChatHistory";

interface Props {
  msg: ChatMessageItem;
  locale: Locale;
  streaming: boolean;
  onEdit?: () => void;
  onSwitchBranch?: (id: string) => void;
}

const button = "inline-flex size-7 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-[var(--accent)] disabled:pointer-events-none disabled:opacity-35 pointer-coarse:size-9";

export function PromptActions({ msg, locale, streaming, onEdit, onSwitchBranch }: Props) {
  const t = translations[locale];
  const marks = useContext(PromptMarks);
  const marked = marks?.ids.has(msg.id) ?? false;
  const markLabel = marked ? t.chatPromptUnmark : t.chatPromptMark;
  const temporary = /^(tmp|temp)-/.test(msg.id);
  const siblings = msg.siblingIds ?? [];
  const pos = siblings.indexOf(msg.id);
  const [copy, setCopy] = useState<"idle" | "done" | "error">("idle");

  useEffect(() => {
    if (copy === "idle") return;
    const timer = window.setTimeout(() => setCopy("idle"), 1800);
    return () => window.clearTimeout(timer);
  }, [copy]);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopy("done");
    } catch {
      setCopy("error");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-0.5 text-[11px] text-[var(--text-muted)]">
      {onSwitchBranch && siblings.length > 1 && pos >= 0 && (
        <div className="mr-1 inline-flex items-center">
          <button type="button" className={button} aria-label={t.chatPromptPrevious} title={t.chatPromptPrevious}
            disabled={streaming || pos === 0} onClick={() => onSwitchBranch(siblings[pos - 1])}>
            <ChevronLeft className="size-3.5" />
          </button>
          <span className="tabular-nums">{pos + 1}/{siblings.length}</span>
          <button type="button" className={button} aria-label={t.chatPromptNext} title={t.chatPromptNext}
            disabled={streaming || pos === siblings.length - 1} onClick={() => onSwitchBranch(siblings[pos + 1])}>
            <ChevronRight className="size-3.5" />
          </button>
        </div>
      )}
      <span role="status" className={copy === "error" ? "text-[var(--danger)]" : "sr-only"}>
        {copy === "error" ? t.chatPromptCopyFailed : copy === "done" ? t.copied : ""}
      </span>
      {msg.content && (
        <button type="button" className={button} title={copy === "done" ? t.copied : t.chatPromptCopy}
          aria-label={t.chatPromptCopy} onClick={copyPrompt}>
          {copy === "done" ? <Check className="size-3.5 text-[var(--success)]" /> : <Copy className="size-3.5" />}
        </button>
      )}
      {onEdit && (
        <button type="button" className={button} title={t.chatPromptEdit} aria-label={t.chatPromptEdit}
          disabled={streaming || temporary} onClick={onEdit}>
          <Pencil className="size-3.5" />
        </button>
      )}
      {marks && (
        <button type="button" className={button + " aria-pressed:text-[var(--accent)]"}
          title={markLabel} aria-label={markLabel} aria-pressed={marked}
          disabled={temporary} onClick={() => marks.toggle(msg.id)}>
          <Bookmark className="size-3.5" fill={marked ? "currentColor" : "none"} />
        </button>
      )}
    </div>
  );
}
