"use client";

import { translations } from "@/lib/i18n/translations";

import React, { useEffect, useRef, useCallback, useState } from "react";
import Link from "next/link";
import { Sparkles, AlertCircle, ArrowDown } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { BookmarkItem, HighlightItem, NoteItem } from "@/contracts";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type {
  ChatStudioContext,
  PendingChatTrigger,
  WorkspaceUiAction,
} from "../schemas";
import { useChatSession } from "../hooks/useChatSession";
import {
  useWorkspaceFiles,
  type UploadableWorkspaceEntry,
} from "../hooks/useWorkspaceFiles";
import { ChatMessageBubble } from "./ChatMessageBubble";
import { ChatSessionBar } from "./ChatSessionBar";
import { ChatComposer } from "./ChatComposer";
import {
  buildArtifactRefinePrompt,
  useArtifactStudio,
  type VersionedStudioArtifact,
} from "@/features/artifacts";
import type { CanvasArtifact } from "./ArtifactPreviewCard";
import { ArtifactDrawer } from "./ArtifactDrawer";
import { VideoStudyMaterials } from "./VideoStudyMaterials";

export interface AIChatPanelProps {
  videoStudy?: boolean;
  hasTranscript?: boolean;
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
  studioContext?: ChatStudioContext;
  onConsumeTrigger?: () => void;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  onUiAction?: (action: WorkspaceUiAction) => void;
  onOpenNote?: (noteId: string) => void;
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
  videoStudy = false,
  hasTranscript = false,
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
  studioContext,
  onConsumeTrigger,
  onNavigate,
  onUiAction,
  onOpenNote,
  onCreateFlashcardFromText,
  onSaveToNote,
  onCreateBookmark,
  onFlashcardsSaved,
  onHighlightSaved,
}: AIChatPanelProps) {
  const { t, locale, theme } = useApp();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const stickToBottomRef = useRef(true);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const [pinnedArtifactColumn, setPinnedArtifactColumn] = useState(false);
  const [canPinColumn, setCanPinColumn] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1536px)");
    const sync = () => setCanPinColumn(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Global Ctrl/Cmd+L shortcut focuses chat composer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "l") {
        if (composerInputRef.current) {
          e.preventDefault();
          composerInputRef.current.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const chat = useChatSession({
    videoStudy,
    documentId,
    currentUnit,
    locale,
    newSessionLabel: t("chatNewSession"),
    pendingTrigger,
    studioContext,
    onConsumeTrigger,
    onNavigate,
    onUiAction,
    onCaptureCurrentPage,
  });

  const workspaceFiles = useWorkspaceFiles({
    sessionId: chat.activeSessionId || null,
  });

  const handleUploadWorkspaceEntries = useCallback(
    async (entries: UploadableWorkspaceEntry[]) => {
      if (entries.length === 0) return;
      const sid = chat.activeSessionId || (await chat.handleCreateSession());
      if (!sid) return;
      await workspaceFiles.uploadEntries(entries, { sessionId: sid });
    },
    [chat, workspaceFiles]
  );

  useEffect(() => {
    if (chat.isEditingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [chat.isEditingTitle]);

  const artifactStudio = useArtifactStudio({
    sessionId: chat.activeSessionId || null,
    messages: chat.messages,
    streaming: chat.streaming,
    ensureSession: chat.handleCreateSession,
    autoOpen: videoStudy && chat.streaming,
  });
  const allArtifacts = artifactStudio.artifacts;
  const artifactDrawerOpen = artifactStudio.open;
  const setArtifactDrawerOpen = artifactStudio.setOpen;
  const activeArtifactId = artifactStudio.activeArtifactId;
  const setActiveArtifactId = artifactStudio.setActiveArtifactId;

  useEffect(() => {
    if (videoStudy && pendingTrigger) setArtifactDrawerOpen(false);
  }, [pendingTrigger, videoStudy, setArtifactDrawerOpen]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNear = distanceFromBottom < 80;
    stickToBottomRef.current = isNear;
    setShowScrollBottom(!isNear && el.scrollHeight > el.clientHeight + 140);
  }, []);

  const scrollIfNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  const scrollToBottom = useCallback(() => {
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, []);

  const lastMessage = chat.messages[chat.messages.length - 1];
  const lastContentLength = lastMessage?.content.length ?? 0;
  const lastPartsSignature = lastMessage?.parts
    ? `${lastMessage.parts.length}:${lastMessage.parts.reduce(
        (sum, p) =>
          sum +
          (p.type === "reasoning" || p.type === "text" ? p.text.length : 1),
        0
      )}`
    : "";

  useEffect(() => {
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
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
  }, [chat.messages.length, lastContentLength, lastPartsSignature, chat.streaming]);

  const { handleRegenerateMessage, handleSwitchBranch, sendMessage } = chat;

  const handleRegenerateClick = useCallback(
    (messageId?: string, overrideProviderId?: string) => {
      stickToBottomRef.current = true;
      handleRegenerateMessage(messageId, overrideProviderId, scrollIfNearBottom);
    },
    [handleRegenerateMessage, scrollIfNearBottom]
  );

  const handleSwitchBranchClick = useCallback(
    (id: string) => {
      void handleSwitchBranch(id);
    },
    [handleSwitchBranch]
  );

  const handleOpenArtifact = useCallback(
    (art: CanvasArtifact) => {
      artifactStudio.openArtifactById(art.id);
    },
    [artifactStudio]
  );

  const handleAskAiFixError = useCallback(
    (art: VersionedStudioArtifact, errorMessage: string) => {
      const prompt = buildArtifactRefinePrompt({
        artifact: art,
        instruction: translations[locale].studioRuntimeFix + "\n" + errorMessage,
        latestCode: art.code,
        locale,
      });
      stickToBottomRef.current = true;
      void sendMessage(prompt, { onStreamChunk: scrollIfNearBottom });
    },
    [locale, scrollIfNearBottom, sendMessage]
  );

  const handleRefineArtifact = useCallback(
    (art: VersionedStudioArtifact, instruction: string, latestCode: string) => {
      const prompt = buildArtifactRefinePrompt({
        artifact: art,
        instruction,
        latestCode,
        locale,
      });
      stickToBottomRef.current = true;
      void sendMessage(prompt, { onStreamChunk: scrollIfNearBottom });
    },
    [locale, scrollIfNearBottom, sendMessage]
  );

  const handleSaveArtifactToNote = useCallback(
    async (art: VersionedStudioArtifact, code: string): Promise<boolean> => {
      if (!onSaveToNote) return false;
      const saved = await onSaveToNote({
        title: art.title || "AI Artifact",
        content:
          art.kind === "markdown"
            ? code
            : `\`\`\`${art.codeLang}\n${code}\n\`\`\``,
        unitIndex: currentUnit,
        sourceType: "ai_chat",
        tags: ["artifact", art.kind],
      });
      return Boolean(saved);
    },
    [currentUnit, onSaveToNote]
  );

  const flashcardLabel = t("actionFlashcard");
  const lastAssistantIdx = chat.messages.reduce(
    (acc, m, idx) => (m.role === "assistant" ? idx : acc),
    -1
  );
  const autoApproveSafeWrites = Boolean(
    chat.runtimeOptions.autoApproveSafeWrites
  );
  const showPinnedArtifact =
    !videoStudy &&
    artifactDrawerOpen &&
    pinnedArtifactColumn &&
    canPinColumn;

  return (
    <div className="relative flex h-full w-full overflow-hidden">
      <div className={videoStudy && artifactDrawerOpen ? "hidden" : "relative flex flex-1 min-w-0 h-full flex-col"}>
        <ChatSessionBar
          sessions={chat.sessions}
          activeSessionId={chat.activeSessionId}
          runningSessionIds={chat.runningSessionIds}
          artifactCount={allArtifacts.length}
          onOpenArtifacts={() => {
            if (!activeArtifactId && allArtifacts.length > 0) {
              setActiveArtifactId(allArtifacts[allArtifacts.length - 1].id);
            }
            setArtifactDrawerOpen((v) => !v);
          }}
          onSelectSession={chat.handleSelectSession}
          onTogglePinSession={(sid, pinned) =>
            void chat.handleTogglePinSession(sid, pinned)
          }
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

        <div className="relative flex-1 min-h-0">
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="h-full overflow-y-auto px-4 py-4 space-y-5"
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
                  providers={chat.providers}
                  autoApproveSafeWrites={autoApproveSafeWrites}
                  onNavigate={onNavigate}
                  onOpenNote={onOpenNote}
                  onOpenArtifact={handleOpenArtifact}
                  onOpenGeneratedFile={artifactStudio.openGeneratedFile}
                  onOpenAttachment={(att) =>
                    artifactStudio.openAttachmentFile(att.url, att.name)
                  }
                  onCreateFlashcardFromText={onCreateFlashcardFromText}
                  onSaveToNote={onSaveToNote}
                  onCreateBookmark={onCreateBookmark}
                  onFlashcardsSaved={onFlashcardsSaved}
                  onHighlightSaved={onHighlightSaved}
                  onRegenerate={handleRegenerateClick}
                  onEditMessage={chat.handleEditMessage}
                  onSwitchBranch={handleSwitchBranchClick}
                />
              );
            })}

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
          </div>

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

        <ChatComposer
          videoStudy={videoStudy}
          slashCommands={chat.slashCommands}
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
          onClearAllPinnedContexts={chat.clearAllPinnedContexts}
          messages={chat.messages}
          contextWindow={
            chat.activeProvider?.options?.contextWindow ??
            chat.activeProvider?.contextWindow ??
            null
          }
          sessionId={chat.activeSessionId || undefined}
          composerInputRef={composerInputRef}
          canCapturePage={canCapturePage}
          pageSnapshot={chat.pageSnapshot}
          pageSnapshotUnit={chat.pageSnapshotUnit}
          capturingPage={chat.capturingPage}
          onCapturePage={chat.handleCaptureCurrentPage}
          onClearPageSnapshot={() => {
            chat.setPageSnapshot(null);
            chat.setPageSnapshotUnit(null);
          }}
          includeNotes={chat.includeNotes}
          attachedSelection={chat.attachedSelection}
          attachedImage={chat.attachedImage}
          attachments={chat.attachments}
          uploadingAttachments={chat.uploadingAttachments}
          onUploadFiles={(files) => void chat.handleUploadAttachments(files)}
          onRemoveAttachment={chat.removeAttachment}
          workspaceFiles={workspaceFiles.files}
          workspaceUploading={workspaceFiles.uploading}
          workspaceNotice={workspaceFiles.notice}
          onUploadWorkspaceEntries={(entries) =>
            void handleUploadWorkspaceEntries(entries)
          }
          onOpenWorkspaceFile={(file) =>
            artifactStudio.openWorkspaceFile(file.id, file.relativePath)
          }
          onRemoveWorkspaceFile={(id) => void workspaceFiles.removeFile(id)}
          onClearWorkspaceNotice={workspaceFiles.clearNotice}
          input={chat.input}
          streaming={chat.streaming}
          capabilities={chat.activeProvider?.capabilities}
          providerDefaults={
            chat.activeProvider
              ? {
                  temperature: chat.activeProvider.temperature,
                  maxTokens: chat.activeProvider.maxTokens,
                }
              : undefined
          }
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

      {artifactDrawerOpen && (
        <ArtifactDrawer
          artifacts={allArtifacts}
          activeArtifactId={activeArtifactId}
          locale={locale}
          isDark={theme === "dark"}
          loadingFile={artifactStudio.loadingFile}
          inspectError={artifactStudio.inspectError}
          inline={videoStudy}
          startContent={videoStudy && hasTranscript && (
            <VideoStudyMaterials range={currentUnitLabel} unit={currentUnit}
              busy={chat.streaming} enabled={chat.providers.length > 0}
              generate={prompt => {
                setArtifactDrawerOpen(false);
                stickToBottomRef.current = true;
                void sendMessage(prompt, {
                  overrideScope: "unit", overrideUnit: currentUnit, overrideSelection: null,
                  overrideImage: null, preserveDraft: true, onStreamChunk: scrollIfNearBottom,
                });
              }}/>
          )}
          pinnedColumn={showPinnedArtifact}
          canPinColumn={!videoStudy && canPinColumn}
          onTogglePinColumn={() => setPinnedArtifactColumn(!showPinnedArtifact)}
          draftStore={artifactStudio.draftStore}
          onCreate={artifactStudio.createArtifact}
          onSelectArtifact={artifactStudio.openArtifactById}
          onClose={() => setArtifactDrawerOpen(false)}
          onAskAiFixError={handleAskAiFixError}
          onRefineArtifact={handleRefineArtifact}
          onSaveToNote={onSaveToNote ? handleSaveArtifactToNote : undefined}
          onSaveRevision={artifactStudio.saveUserRevision}
        />
      )}
    </div>
  );
});
