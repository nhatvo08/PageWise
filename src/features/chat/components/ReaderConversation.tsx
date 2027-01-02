"use client";

import React from "react";
import Link from "next/link";
import { Sparkles, AlertCircle, ArrowDown } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { BookmarkItem, NoteItem } from "@/contracts";
import type { ChatAttachmentItem } from "../schemas";
import { useChatSession } from "../hooks/useChatSession";
import { ReaderMessageList } from "./ReaderMessageList";
import { ChatHistory } from "./ChatHistory";
import type { CanvasArtifact } from "./ArtifactPreviewCard";

interface ReaderConversationProps {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  handleScroll: () => void;
  chat: ReturnType<typeof useChatSession>;
  t: ReturnType<typeof useApp>["t"];
  videoStudy: boolean;
  hasTranscript: boolean;
  locale: "vi" | "en";
  stickToBottomRef: React.RefObject<boolean>;
  currentUnitLabel: string | undefined;
  currentUnit: number;
  scrollIfNearBottom: () => void;
  documentId: string;
  flashcardLabel: string;
  autoApproveSafeWrites: boolean;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  onOpenNote: ((noteId: string) => void) | undefined;
  handleOpenArtifact: (art: CanvasArtifact) => void;
  handleOpenGeneratedFile: (part: { id: string; fileName: string; storedFileName?: string; url?: string; previewContent?: string; }) => void;
  handleOpenAttachment: (att: ChatAttachmentItem) => void;
  onCreateFlashcardFromText: (front: string, back: string, unitIndex: number) => void;
  onSaveToNote: ((payload: { title: string; content: string; unitIndex: number | null; sourceType: 'ai_chat'; tags?: string[]; }) => Promise<NoteItem | null>) | undefined;
  onCreateBookmark: ((payload: { unitIndex: number; unitLabel: string; title: string; note?: string; }) => Promise<BookmarkItem | null>) | undefined;
  onFlashcardsSaved: (() => void) | undefined;
  onHighlightSaved: (() => void) | undefined;
  handleRegenerateClick: (messageId?: string | undefined, overrideProviderId?: string | undefined) => void;
  handleEditMessage: (messageId: string, nextContent: string) => void;
  handleSwitchBranchClick: (targetMessageId: string) => Promise<void>;
  showScrollBottom: boolean;
  scrollToBottom: () => void;
}

export function ReaderConversation({
  scrollRef, handleScroll, chat, t, videoStudy, hasTranscript, locale, stickToBottomRef,
  currentUnitLabel, currentUnit, scrollIfNearBottom, documentId, flashcardLabel,
  autoApproveSafeWrites, onNavigate, onOpenNote, handleOpenArtifact, handleOpenGeneratedFile,
  handleOpenAttachment, onCreateFlashcardFromText, onSaveToNote, onCreateBookmark,
  onFlashcardsSaved, onHighlightSaved, handleRegenerateClick, handleEditMessage,
  handleSwitchBranchClick, showScrollBottom, scrollToBottom,
}: ReaderConversationProps) {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <ChatHistory
        sessionId={chat.activeSessionId} messages={chat.messages} locale={locale}
        scrollRef={scrollRef} stickToBottomRef={stickToBottomRef} onScroll={handleScroll}
        contentClassName="px-4 py-4 space-y-5"
      >
        {chat.providers.length === 0 && (
          <div
            className="rounded-xl border p-3.5 text-xs space-y-2"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-strong)",
            }}
          >
            <p style={{ color: "var(--text-secondary)" }}>
              {t("noProviderWarning")}
            </p>
            <Link
              href="/settings"
              className="inline-flex items-center gap-1 font-semibold underline"
              style={{ color: "var(--accent)" }}
            >
              {t("goToSettings")} →
            </Link>
          </div>
        )}

        {chat.messages.length === 0 && (
          <div className="py-10 text-center space-y-3">
            <Sparkles
              className="mx-auto h-7 w-7"
              style={{ color: "var(--accent)" }}
            />
            <p
              className="text-xs max-w-xs mx-auto"
              style={{ color: "var(--text-secondary)" }}
            >
              {videoStudy && hasTranscript ? t("videoChatIntro") : locale === "vi"
                ? "Chọn chế độ Gia sư phù hợp rồi đặt câu hỏi về cuốn sách, hoặc bôi đen một đoạn bên trái để mở thẻ AI tức thì."
                : "Choose a Tutor mode and ask anything about this document, or highlight a passage on the left for instant inline AI."}
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {(videoStudy && hasTranscript
                ? [t("videoChatExplain"), t("videoChatExample"), t("videoChatRecall")]
                : locale === "vi"
                ? [
                    "Tóm tắt các luận điểm chính của tài liệu này",
                    "Những khái niệm cốt lõi nào dễ gây hiểu nhầm?",
                    "Cho ví dụ ứng dụng thực tế từ mục hiện tại",
                  ]
                : [
                    "Summarize the main arguments of this document",
                    "Which core concepts are easiest to misunderstand?",
                    "Give a practical real-world example from this section",
                  ]
              ).map((prompt, index) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    stickToBottomRef.current = true;
                    if (videoStudy && hasTranscript) {
                      const task = [t("videoExplainPrompt"), t("videoAiChallengePrompt"), t("videoRecallPrompt")][index];
                      void chat.sendMessage("[" + (currentUnitLabel || currentUnit) + "] " + task, {
                        overrideScope: "unit", overrideUnit: currentUnit, preserveDraft: true,
                        overrideSelection: null, overrideImage: null, onStreamChunk: scrollIfNearBottom,
                      });
                      return;
                    }
                    void chat.sendMessage(prompt, {
                      preserveDraft: true,
                      onStreamChunk: scrollIfNearBottom,
                    });
                  }}
                  className="rounded-lg border px-2.5 py-1.5 text-[11px] text-left transition-colors hover:opacity-80 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        <ReaderMessageList
          messages={chat.messages}
          documentId={documentId}
          locale={locale}
          streaming={chat.streaming}
          currentUnit={currentUnit}
          flashcardLabel={flashcardLabel}
          saveToNoteLabel={t("saveToNote")}
          savedToNoteLabel={t("savedToNote")}
          regenerateLabel={t("regenerateResponse")}
          copiedLabel={t("copied")}
          jumpLabel={t("jumpToSource")}
          providers={chat.providers}
          autoApproveSafeWrites={autoApproveSafeWrites}
          onNavigate={onNavigate}
          onOpenNote={onOpenNote}
          onOpenArtifact={handleOpenArtifact}
          onOpenGeneratedFile={handleOpenGeneratedFile}
          onOpenAttachment={handleOpenAttachment}
          onCreateFlashcardFromText={onCreateFlashcardFromText}
          onSaveToNote={onSaveToNote}
          onCreateBookmark={onCreateBookmark}
          onFlashcardsSaved={onFlashcardsSaved}
          onHighlightSaved={onHighlightSaved}
          onRegenerate={handleRegenerateClick}
          onEditMessage={handleEditMessage}
          onSwitchBranch={handleSwitchBranchClick}
        />

        {!chat.streaming && chat.followups.length > 0 && (
          <div className="space-y-1.5 pt-1 pl-7">
            <div
              className="text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1"
              style={{ color: "var(--text-muted)" }}
            >
              <Sparkles
                className="h-3 w-3"
                style={{ color: "var(--accent)" }}
              />
              <span>{t("followUpTitle")}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {chat.followups.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    stickToBottomRef.current = true;
                    void chat.sendMessage(q, {
                      preserveDraft: true,
                      onStreamChunk: scrollIfNearBottom,
                    });
                  }}
                  className="rounded-xl border px-2.5 py-1.5 text-[11px] text-left cursor-pointer transition-colors hover:opacity-85"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {chat.errorMsg && (
          <div
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 break-words">
              {chat.errorMsg}
            </span>
            {chat.retryLoad && (
              <button type="button" className="shrink-0 cursor-pointer underline" onClick={chat.retryLoad}>
                {t("errorBoundaryRetry")}
              </button>
            )}
            {chat.retryFailedTurn && (
                <button
                  type="button"
                  onClick={() =>
                    void chat.retryFailedTurn?.(scrollIfNearBottom)
                  }
                  className="shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                  style={{
                    borderColor: "var(--danger)",
                    color: "var(--danger)",
                  }}
                >
                  {locale === "vi" ? "Thử lại" : "Retry"}
                </button>
              )}
          </div>
        )}
      </ChatHistory>

      {showScrollBottom && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="absolute bottom-3 right-4 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-md cursor-pointer transition-transform hover:scale-105"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
          }}
          title={locale === "vi" ? "Cuộn xuống cuối" : "Scroll to bottom"}
        >
          <ArrowDown className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
