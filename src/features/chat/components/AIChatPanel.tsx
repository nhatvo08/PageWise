"use client";

import React, { useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { Sparkles, AlertCircle } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { BookmarkItem, HighlightItem, NoteItem } from "@/contracts";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type { PendingChatTrigger } from "../schemas";
import { useChatSession } from "../hooks/useChatSession";
import { ChatMessageBubble } from "./ChatMessageBubble";
import { ChatSessionBar } from "./ChatSessionBar";
import { ChatComposer } from "./ChatComposer";

export interface AIChatPanelProps {
  documentId: string;
  currentUnit: number;
  currentUnitLabel?: string;
  units?: UnitOption[];
  toc?: TocItem[];
  notes?: NoteItem[];
  highlights?: HighlightItem[];
  canCapturePage?: boolean;
  onCaptureCurrentPage?: () => Promise<string | null>;
  pendingTrigger: PendingChatTrigger | null;
  onConsumeTrigger?: () => void;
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
    tags?: string[];
  }) => Promise<NoteItem | null>;
  onCreateBookmark?: (payload: {
    unitIndex: number;
    unitLabel: string;
    title: string;
    note?: string;
  }) => Promise<BookmarkItem | null>;
  onFlashcardsSaved?: () => void;
  onHighlightSaved?: () => void;
}

export const AIChatPanel = React.memo(function AIChatPanel({
  documentId,
  currentUnit,
  currentUnitLabel,
  units = [],
  toc = [],
  notes = [],
  highlights = [],
  canCapturePage = false,
  onCaptureCurrentPage,
  pendingTrigger,
  onConsumeTrigger,
  onNavigate,
  onCreateFlashcardFromText,
  onSaveToNote,
  onCreateBookmark,
  onFlashcardsSaved,
  onHighlightSaved,
}: AIChatPanelProps) {
  const { t, locale } = useApp();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const stickToBottomRef = useRef(true);

  const chat = useChatSession({
    documentId,
    currentUnit,
    locale,
    newSessionLabel: t("chatNewSession"),
    pendingTrigger,
    onConsumeTrigger,
    onNavigate,
    onCaptureCurrentPage,
  });

  useEffect(() => {
    if (chat.isEditingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [chat.isEditingTitle]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 80;
  }, []);

  const scrollIfNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  const lastMessage = chat.messages[chat.messages.length - 1];
  const lastContentLength = lastMessage?.content.length ?? 0;
  useEffect(() => {
    // Switching conversations starts at the latest message instead of inheriting
    // the previous conversation's scroll offset.
    stickToBottomRef.current = true;
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chat.activeSessionId]);

  useEffect(() => {
    if (stickToBottomRef.current && scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: chat.streaming ? "auto" : "smooth",
      });
    }
  }, [chat.messages.length, lastContentLength, chat.streaming]);

  const flashcardLabel = t("actionFlashcard");
  const lastAssistantIdx = chat.messages.reduce(
    (acc, m, idx) => (m.role === "assistant" ? idx : acc),
    -1
  );

  return (
    <div className="flex h-full flex-col">
      <ChatSessionBar
        sessions={chat.sessions}
        activeSessionId={chat.activeSessionId}
        onSelectSession={chat.handleSelectSession}
        providers={chat.providers}
        selectedProviderId={chat.selectedProviderId}
        onSelectProvider={chat.setSelectedProviderId}
        tutorMode={chat.tutorMode}
        onSelectTutorMode={chat.handleSelectTutorMode}
        isEditingTitle={chat.isEditingTitle}
        editingTitle={chat.editingTitle}
        savingTitle={chat.savingTitle}
        titleInputRef={titleInputRef}
        onEditingTitleChange={chat.setEditingTitle}
        onStartRename={() => {
          if (!chat.activeSession) return;
          chat.setEditingTitle(chat.activeSession.title);
          chat.setIsEditingTitle(true);
        }}
        onCancelRename={() => {
          chat.setIsEditingTitle(false);
          chat.setEditingTitle("");
        }}
        onSaveRename={() => void chat.handleSaveRename()}
        onCreateSession={() => void chat.handleCreateSession()}
        onDeleteSession={() => void chat.handleDeleteSession()}
      />

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4"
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
              {locale === "vi"
                ? "Chọn chế độ Gia sư phù hợp rồi đặt câu hỏi về cuốn sách, hoặc bôi đen một đoạn bên trái để mở thẻ AI tức thì."
                : "Choose a Tutor mode and ask anything about this document, or highlight a passage on the left for instant inline AI."}
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {(locale === "vi"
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
              ).map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    stickToBottomRef.current = true;
                    void chat.sendMessage(prompt, {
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

        {chat.messages.map((msg, idx) => {
          const prevUser =
            msg.role === "assistant"
              ? chat.messages
                  .slice(0, idx)
                  .reverse()
                  .find((m) => m.role === "user")?.content || ""
              : "";
          return (
            <ChatMessageBubble
              key={msg.id}
              msg={msg}
              documentId={documentId}
              locale={locale}
              isLastAssistant={idx === lastAssistantIdx}
              streaming={chat.streaming}
              prevUserPrompt={prevUser}
              currentUnit={currentUnit}
              flashcardLabel={flashcardLabel}
              saveToNoteLabel={t("saveToNote")}
              savedToNoteLabel={t("savedToNote")}
              regenerateLabel={t("regenerateResponse")}
              copiedLabel={t("copied")}
              jumpLabel={t("jumpToSource")}
              onNavigate={onNavigate}
              onCreateFlashcardFromText={onCreateFlashcardFromText}
              onSaveToNote={onSaveToNote}
              onCreateBookmark={onCreateBookmark}
              onFlashcardsSaved={onFlashcardsSaved}
              onHighlightSaved={onHighlightSaved}
              onRegenerate={chat.handleRegenerateLast}
              onEditMessage={chat.handleEditMessage}
              onSwitchBranch={(id) => void chat.handleSwitchBranch(id)}
            />
          );
        })}

        {!chat.streaming && chat.followups.length > 0 && (
          <div className="space-y-1.5 pt-1">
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
            <span className="min-w-0 flex-1 break-words">{chat.errorMsg}</span>
            {chat.messages.some((m) => m.role === "user") &&
              !chat.streaming && (
                <button
                  type="button"
                  onClick={() =>
                    chat.handleRegenerateLast(scrollIfNearBottom)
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
      </div>

      <ChatComposer
        scope={chat.scope}
        currentUnit={currentUnit}
        currentUnitLabel={currentUnitLabel}
        units={units}
        toc={toc}
        notes={notes}
        highlights={highlights}
        pinnedContexts={chat.pinnedContexts}
        onAddPinnedContext={chat.addPinnedContext}
        onRemovePinnedContext={chat.removePinnedContext}
        canCapturePage={canCapturePage}
        pageSnapshot={chat.pageSnapshot}
        capturingPage={chat.capturingPage}
        onCapturePage={chat.handleCaptureCurrentPage}
        onClearPageSnapshot={() => chat.setPageSnapshot(null)}
        includeNotes={chat.includeNotes}
        attachedSelection={chat.attachedSelection}
        attachedImage={chat.attachedImage}
        attachments={chat.attachments}
        uploadingAttachments={chat.uploadingAttachments}
        onUploadFiles={(files) => void chat.handleUploadAttachments(files)}
        onRemoveAttachment={chat.removeAttachment}
        input={chat.input}
        streaming={chat.streaming}
        capabilities={chat.activeProvider?.capabilities}
        runtimeOptions={chat.runtimeOptions}
        customSystemPrompt={chat.customSystemPrompt}
        onChangeRuntimeOptions={chat.handleUpdateRuntimeOptions}
        onChangeCustomSystemPrompt={chat.handleUpdateCustomSystemPrompt}
        onScopeChange={chat.handleScopeChange}
        onToggleIncludeNotes={() => chat.setIncludeNotes((v) => !v)}
        onClearSelection={chat.handleClearSelection}
        onAttachImage={chat.setAttachedImage}
        onClearImage={() => chat.setAttachedImage(null)}
        onInputChange={chat.setInput}
        onSend={() => {
          stickToBottomRef.current = true;
          void chat.sendMessage(chat.input, {
            onStreamChunk: scrollIfNearBottom,
          });
        }}
        onStop={chat.handleStopStreaming}
      />
    </div>
  );
});
