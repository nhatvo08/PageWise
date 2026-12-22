"use client";

import React, { useEffect, useRef } from "react";
import { AlertCircle, Check, Loader2, Plus, Send } from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { useApp } from "@/components/providers/AppProvider";
import type { QuickCardAction } from "./SelectionQuickCard";

export interface GeneratedQuickCard {
  front: string;
  back: string;
  cardType: "qa" | "cloze";
}

export interface QuickAskTurn {
  role: "user" | "assistant";
  content: string;
}

interface QuickAiCardBodyProps {
  effectiveAction: QuickCardAction;
  content: string;
  cards: GeneratedQuickCard[];
  savedCardIndices: Set<number>;
  savingCardIdx: number | null;
  askHistory: QuickAskTurn[];
  askInput: string;
  loading: boolean;
  errorMsg: string | null;
  fontSize: number;
  onSaveCard: (card: GeneratedQuickCard, idx: number) => void;
  onAskInputChange: (val: string) => void;
  onSubmitAsk: () => void;
}

export function QuickAiCardBody({
  effectiveAction,
  content,
  cards,
  savedCardIndices,
  savingCardIdx,
  askHistory,
  askInput,
  loading,
  errorMsg,
  fontSize,
  onSaveCard,
  onAskInputChange,
  onSubmitAsk,
}: QuickAiCardBodyProps) {
  const { t, locale } = useApp();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const askInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (effectiveAction === "ask" && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [effectiveAction, askHistory.length, content, loading]);

  useEffect(() => {
    if (effectiveAction === "ask") {
      askInputRef.current?.focus();
    }
  }, [effectiveAction]);

  return (
    <div
      ref={scrollRef}
      className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 leading-relaxed"
      style={{ fontSize: `${fontSize}px` }}
    >
      {errorMsg && (
        <div
          className="mb-2.5 flex items-start gap-2 rounded-lg p-2.5 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {effectiveAction === "flashcard" ? (
        loading ? (
          <div
            className="flex items-center justify-center gap-2 py-8 text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            <Loader2
              className="h-4 w-4 animate-spin"
              style={{ color: "var(--accent)" }}
            />
            <span>{t("quickCardGenerating")}</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {cards.map((card, idx) => {
              const isSaved = savedCardIndices.has(idx);
              return (
                <div
                  key={idx}
                  className="rounded-xl border p-2.5 space-y-1.5"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: isSaved
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      {card.cardType === "cloze" ? "Cloze" : "Q&A"}
                    </span>
                    <button
                      type="button"
                      disabled={isSaved || savingCardIdx === idx}
                      onClick={() => onSaveCard(card, idx)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer disabled:opacity-70"
                      style={{
                        backgroundColor: isSaved
                          ? "var(--accent-soft)"
                          : "var(--accent)",
                        color: isSaved
                          ? "var(--accent)"
                          : "var(--accent-foreground)",
                      }}
                    >
                      {savingCardIdx === idx ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : isSaved ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Plus className="h-3 w-3" />
                      )}
                      <span>{isSaved ? t("saved") : t("save")}</span>
                    </button>
                  </div>
                  <div className="text-xs font-semibold">
                    <RichMarkdown content={card.front} enableRichBlocks={false} bare />
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <RichMarkdown content={card.back} enableRichBlocks={false} bare />
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : effectiveAction === "ask" ? (
        <div className="flex h-full flex-col gap-2.5">
          {askHistory.length === 0 && !loading && (
            <p
              className="text-xs py-2"
              style={{ color: "var(--text-muted)" }}
            >
              {locale === "vi"
                ? "Nhập câu hỏi bất kỳ về đoạn đang bôi đen để trao đổi ngay tại đây."
                : "Ask anything about the highlighted passage right here."}
            </p>
          )}
          <div className="flex-1 space-y-2.5">
            {askHistory.map((turn, i) => (
              <div
                key={i}
                className={
                  turn.role === "user"
                    ? "ml-6 rounded-xl px-3 py-2 text-xs font-medium"
                    : "rounded-xl border px-3 py-2 reader-prose"
                }
                style={
                  turn.role === "user"
                    ? {
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--text-primary)",
                      }
                    : {
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-subtle)",
                      }
                }
              >
                {turn.role === "user" ? (
                  <p className="whitespace-pre-wrap">{turn.content}</p>
                ) : (
                  <RichMarkdown
                    content={turn.content}
                    enableRichBlocks={false}
                    bare
                  />
                )}
              </div>
            ))}
            {loading && (
              <div
                className="flex items-center gap-2 py-1 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  style={{ color: "var(--accent)" }}
                />
                <span>{t("quickCardGenerating")}</span>
              </div>
            )}
          </div>
          <div className="sticky bottom-0 pt-1">
            <div
              className="flex items-end gap-1.5 rounded-xl border p-1.5"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <textarea
                ref={askInputRef}
                value={askInput}
                onChange={(e) => onAskInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    onSubmitAsk();
                  }
                }}
                rows={2}
                placeholder={
                  locale === "vi"
                    ? "Hỏi về đoạn này... (Enter gửi)"
                    : "Ask about this passage... (Enter to send)"
                }
                className="flex-1 resize-none bg-transparent px-1.5 py-1 text-xs outline-none"
                style={{ color: "var(--text-primary)" }}
              />
              <button
                type="button"
                disabled={loading || !askInput.trim()}
                onClick={onSubmitAsk}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
                title={locale === "vi" ? "Gửi câu hỏi" : "Send question"}
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="reader-prose leading-relaxed">
          {content ? (
            <RichMarkdown content={content} enableRichBlocks={false} bare />
          ) : loading ? (
            <div
              className="flex items-center gap-2 py-6 text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              <Loader2
                className="h-4 w-4 animate-spin"
                style={{ color: "var(--accent)" }}
              />
              <span>{t("quickCardGenerating")}</span>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
