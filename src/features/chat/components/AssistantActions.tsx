"use client";

import React from "react";
import { translations } from "@/lib/i18n/translations";
import {
  MapPin, Check, Copy, RefreshCw, Layers, ArrowUpRight, X, ChevronLeft, ChevronRight,
  ChevronDown,
} from "lucide-react";
import type { NoteItem } from "@/contracts";
import type {
  ChatActionCardPart, ChatCitation, ChatCodeExecutionPart, ChatMessageItem,
  ChatProviderOption,
} from "../schemas";
import { SaveReplyButton } from "./SaveReplyButton";
import type { ChatMessageMeta } from "../types";

interface AssistantActionsProps {
  msg: ChatMessageItem;
  actionCardParts: ChatActionCardPart[];
  codeExecParts: ChatCodeExecutionPart[];
  isActivelyStreamingThis: boolean;
  siblings: string[];
  onSwitchBranch: ((targetMessageId: string) => void) | undefined;
  currentSiblingPos: number;
  streaming: boolean;
  locale: 'vi' | 'en';
  previewCitation: ChatCitation | null;
  setPreviewCitation: React.Dispatch<React.SetStateAction<ChatCitation | null>>;
  setCopied: React.Dispatch<React.SetStateAction<boolean>>;
  copied: boolean;
  copiedLabel: string;
  canRegenerateThis: boolean;
  retryMenuRef: React.RefObject<HTMLDivElement | null>;
  onRegenerate: ((messageId?: string, overrideProviderId?: string) => void) | undefined;
  regenerateLabel: string;
  providers: ChatProviderOption[];
  setRetryMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  retryMenuOpen: boolean;
  onSaveToNote: ((payload: { title: string; content: string; unitIndex: number | null; sourceType: 'ai_chat'; tags?: string[]; }) => Promise<NoteItem | null>) | undefined;
  prevUserPrompt: string;
  documentId: string;
  currentUnit: number;
  saveToNoteLabel: string;
  savedToNoteLabel: string;
  onOpenNote: ((noteId: string) => void) | undefined;
  onCreateFlashcardFromText: (front: string, back: string, unitIndex: number) => void;
  flashcardLabel: string;
  hasUsageMeta: string | true | undefined;
  meta: ChatMessageMeta | undefined;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  jumpLabel: string;
}

export function AssistantActions({
  msg, actionCardParts, codeExecParts, isActivelyStreamingThis, siblings, onSwitchBranch,
  currentSiblingPos, streaming, locale, previewCitation, setPreviewCitation, setCopied,
  copied, copiedLabel, canRegenerateThis, retryMenuRef, onRegenerate, regenerateLabel,
  providers, setRetryMenuOpen, retryMenuOpen, onSaveToNote, prevUserPrompt, documentId,
  currentUnit, saveToNoteLabel, savedToNoteLabel, onOpenNote, onCreateFlashcardFromText,
  flashcardLabel, hasUsageMeta, meta, onNavigate, jumpLabel,
}: AssistantActionsProps) {
  return (
    <>
      {(msg.content || actionCardParts.length > 0 || codeExecParts.length > 0) &&
        !isActivelyStreamingThis && (
          <div
            className="mt-2.5 pt-2 border-t space-y-2 not-prose"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {siblings.length > 1 && onSwitchBranch && currentSiblingPos >= 0 && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[10.5px] pr-1 font-medium"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <button
                      type="button"
                      disabled={currentSiblingPos <= 0 || streaming}
                      onClick={() =>
                        onSwitchBranch(siblings[currentSiblingPos - 1])
                      }
                      className="p-0.5 cursor-pointer disabled:opacity-30"
                      title={locale === "vi" ? "Phản hồi trước" : "Previous response"}
                    >
                      <ChevronLeft className="h-3 w-3" />
                    </button>
                    <span>{currentSiblingPos + 1}/{siblings.length}</span>
                    <button
                      type="button"
                      disabled={
                        currentSiblingPos >= siblings.length - 1 || streaming
                      }
                      onClick={() =>
                        onSwitchBranch(siblings[currentSiblingPos + 1])
                      }
                      className="p-0.5 cursor-pointer disabled:opacity-30"
                      title={locale === "vi" ? "Phản hồi tiếp theo" : "Next response"}
                    >
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </span>
                )}

                {(msg.meta?.retrievedChunks ?? msg.citations)?.slice().sort((a, b) =>
                  Number(!!msg.meta?.citedChunks?.some(c => c.unitIndex === b.unitIndex)) -
                  Number(!!msg.meta?.citedChunks?.some(c => c.unitIndex === a.unitIndex))
                ).slice(0, 5).map((hit, cIdx) => {
                  const cited = msg.meta?.citedChunks?.find(c => c.unitIndex === hit.unitIndex);
                  const c = cited ?? hit;
                  const isPreviewing =
                    previewCitation?.unitIndex === c.unitIndex;
                  return (
                    <button
                      key={`${msg.id}-${c.unitIndex}-${cIdx}`}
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
                      <span>{cited ? translations[locale].chunkCited : translations[locale].chunkRelated} · {c.unitLabel}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(msg.content).catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer hover:opacity-80"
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

                {canRegenerateThis && (
                  <div ref={retryMenuRef} className="relative inline-flex items-center">
                    <button
                      type="button"
                      onClick={() => onRegenerate?.(msg.id)}
                      className="inline-flex items-center gap-0.5 rounded-l-md px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer hover:opacity-80"
                      style={{ color: "var(--text-muted)" }}
                      title={regenerateLabel}
                    >
                      <RefreshCw className="h-3 w-3" />
                    </button>
                    {providers.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setRetryMenuOpen((v) => !v)}
                          className="inline-flex items-center rounded-r-md px-0.5 py-0.5 cursor-pointer hover:opacity-80"
                          style={{ color: "var(--text-muted)" }}
                          title={
                            locale === "vi"
                              ? "Thử lại bằng model khác"
                              : "Retry with another model"
                          }
                        >
                          <ChevronDown className="h-2.5 w-2.5" />
                        </button>
                        {retryMenuOpen && (
                          <div
                            className="absolute bottom-full right-0 mb-1.5 z-30 min-w-[180px] rounded-xl border p-1 shadow-xl text-xs"
                            style={{
                              backgroundColor: "var(--bg-elevated)",
                              borderColor: "var(--border-strong)",
                            }}
                          >
                            <div
                              className="px-2 py-1 text-[10px] font-semibold uppercase"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {locale === "vi"
                                ? "Thử lại bằng model"
                                : "Retry with model"}
                            </div>
                            {providers.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => {
                                  setRetryMenuOpen(false);
                                  onRegenerate?.(msg.id, p.id);
                                }}
                                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] cursor-pointer hover:opacity-85"
                                style={{ color: "var(--text-primary)" }}
                              >
                                <span className="truncate font-medium">{p.name}</span>
                                <span
                                  className="truncate max-w-[85px] font-mono text-[9.5px]"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {p.model}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {onSaveToNote &&
                  !actionCardParts.some((p) => p.data.kind === "create_note") && (
                    <SaveReplyButton
                      locale={locale}
                      title={prevUserPrompt.slice(0, 80) || "AI Note"}
                      messageId={msg.id}
                      savedNoteId={msg.meta?.savedNoteId}
                      documentId={documentId || null}
                      content={msg.content}
                      unitIndex={msg.citations?.[0]?.unitIndex || currentUnit}
                      label={saveToNoteLabel}
                      savedLabel={savedToNoteLabel}
                      onSave={onSaveToNote}
                      onOpenNote={onOpenNote}
                    />
                  )}

                <button
                  type="button"
                  onClick={() =>
                    onCreateFlashcardFromText(
                      prevUserPrompt ||
                        (locale === "vi" ? "Câu hỏi học tập" : "Study Question"),
                      msg.content.slice(0, 1200),
                      msg.citations?.[0]?.unitIndex || currentUnit
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer hover:opacity-80"
                  style={{ color: "var(--text-muted)" }}
                  title={flashcardLabel}
                >
                  <Layers className="h-3 w-3" />
                  <span>{flashcardLabel}</span>
                </button>
              </div>
            </div>

            {hasUsageMeta && meta && (
              <div
                className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono opacity-70"
                style={{ color: "var(--text-muted)" }}
              >
                {(meta.inputTokens !== undefined ||
                  meta.outputTokens !== undefined) && (
                  <span>
                    {meta.inputTokens ?? 0} in / {meta.outputTokens ?? 0} out
                    {meta.reasoningTokens
                      ? ` (${meta.reasoningTokens} think)`
                      : ""}
                  </span>
                )}
                {typeof meta.durationMs === "number" && meta.durationMs > 0 && (
                  <span>{(meta.durationMs / 1000).toFixed(1)}s</span>
                )}
              </div>
            )}

            {previewCitation && (
              <div
                className="rounded-lg border p-2.5 text-[11px] space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-elevated)",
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
    </>
  );
}
