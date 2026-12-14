"use client";

import React, { useState } from "react";
import {
  Loader2,
  MapPin,
  Check,
  Copy,
  RefreshCw,
  StickyNote,
  Layers,
  ArrowUpRight,
  X,
} from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import type { NoteItem } from "@/contracts";
import type { ChatCitation, ChatMessageItem } from "../schemas";

export interface ChatMessageBubbleProps {
  msg: ChatMessageItem;
  isLastAssistant: boolean;
  streaming: boolean;
  prevUserPrompt: string;
  currentUnit: number;
  flashcardLabel: string;
  saveToNoteLabel: string;
  savedToNoteLabel: string;
  regenerateLabel: string;
  copiedLabel: string;
  jumpLabel: string;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  onCreateFlashcardFromText: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  onSaveToNote?: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: "ai_chat";
  }) => Promise<NoteItem | null>;
  onRegenerate?: () => void;
}

export const ChatMessageBubble = React.memo(function ChatMessageBubble({
  msg,
  isLastAssistant,
  streaming,
  prevUserPrompt,
  currentUnit,
  flashcardLabel,
  saveToNoteLabel,
  savedToNoteLabel,
  regenerateLabel,
  copiedLabel,
  jumpLabel,
  onNavigate,
  onCreateFlashcardFromText,
  onSaveToNote,
  onRegenerate,
}: ChatMessageBubbleProps) {
  const [savedToNote, setSavedToNote] = useState(false);
  const [copied, setCopied] = useState(false);
  const [previewCitation, setPreviewCitation] = useState<ChatCitation | null>(
    null
  );

  return (
    <div
      className={`flex flex-col ${
        msg.role === "user" ? "items-end" : "items-start"
      }`}
    >
      <div
        className="max-w-[94%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed"
        style={
          msg.role === "user"
            ? {
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }
            : {
                backgroundColor: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
                color: "var(--text-primary)",
              }
        }
      >
        {msg.contextSnippet && (
          <div
            className="mb-2 rounded-lg px-2.5 py-1.5 text-[11px] italic line-clamp-3"
            style={{ backgroundColor: "rgba(255,255,255,0.14)" }}
          >
            “{msg.contextSnippet}”
          </div>
        )}

        {msg.role === "user" ? (
          <p className="whitespace-pre-wrap">{msg.content}</p>
        ) : (
          <div className="reader-prose text-[13.5px] leading-relaxed">
            {msg.content ? (
              <RichMarkdown
                content={msg.content}
                enableUnitLinks
                onNavigateUnit={onNavigate}
                enableRichBlocks
                bare
              />
            ) : (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
          </div>
        )}

        {msg.role === "assistant" && msg.content && (
          <div
            className="mt-2.5 pt-2 border-t space-y-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {msg.citations?.slice(0, 5).map((c) => {
                  const isPreviewing =
                    previewCitation?.unitIndex === c.unitIndex;
                  return (
                    <button
                      key={`${msg.id}-${c.unitIndex}`}
                      type="button"
                      onClick={() =>
                        setPreviewCitation((prev) =>
                          prev?.unitIndex === c.unitIndex ? null : c
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-85 transition-colors"
                      style={{
                        backgroundColor: isPreviewing
                          ? "var(--accent-soft)"
                          : "var(--bg-secondary)",
                        borderColor: isPreviewing
                          ? "var(--accent)"
                          : "transparent",
                        color: "var(--accent)",
                      }}
                      title={c.snippet}
                    >
                      <MapPin className="h-2.5 w-2.5" />
                      <span>{c.unitLabel}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(msg.content);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-80"
                  style={{
                    color: copied ? "var(--accent)" : "var(--text-muted)",
                  }}
                  title="Copy Markdown"
                >
                  {copied ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copied && <span>{copiedLabel}</span>}
                </button>

                {isLastAssistant && !streaming && onRegenerate && (
                  <button
                    type="button"
                    onClick={onRegenerate}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-80"
                    style={{ color: "var(--text-muted)" }}
                    title={regenerateLabel}
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                )}

                {onSaveToNote && (
                  <button
                    type="button"
                    onClick={async () => {
                      const created = await onSaveToNote({
                        title: prevUserPrompt
                          ? prevUserPrompt.slice(0, 80)
                          : "AI Note",
                        content: msg.content,
                        unitIndex: msg.citations?.[0]?.unitIndex || currentUnit,
                        sourceType: "ai_chat",
                      });
                      if (created) {
                        setSavedToNote(true);
                        setTimeout(() => setSavedToNote(false), 2200);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-80"
                    style={{
                      color: savedToNote
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                    title={saveToNoteLabel}
                  >
                    {savedToNote ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <StickyNote className="h-3 w-3" />
                    )}
                    <span>
                      {savedToNote ? savedToNoteLabel : saveToNoteLabel}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    onCreateFlashcardFromText(
                      prevUserPrompt || "Câu hỏi học tập",
                      msg.content.slice(0, 1200),
                      msg.citations?.[0]?.unitIndex || currentUnit
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-80"
                  style={{ color: "var(--text-muted)" }}
                  title={flashcardLabel}
                >
                  <Layers className="h-3 w-3" />
                  <span>{flashcardLabel}</span>
                </button>
              </div>
            </div>

            {previewCitation && (
              <div
                className="rounded-lg border p-2.5 text-[11px] space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-semibold truncate"
                    style={{ color: "var(--accent)" }}
                  >
                    {previewCitation.unitLabel}
                    {previewCitation.heading
                      ? ` · ${previewCitation.heading}`
                      : ""}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(
                          previewCitation.unitIndex,
                          previewCitation.snippet.slice(0, 80)
                        )
                      }
                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      <span>{jumpLabel}</span>
                      <ArrowUpRight className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewCitation(null)}
                      className="p-0.5 cursor-pointer opacity-70 hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <p
                  className="leading-relaxed line-clamp-4"
                  style={{ color: "var(--text-secondary)" }}
                >
                  “{previewCitation.snippet}…”
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
