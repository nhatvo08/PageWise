"use client";

import { useChatScroll } from "../hooks/useChatScroll";
import React, { useEffect, useRef, useCallback, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { BookmarkItem, HighlightItem, NoteItem } from "@/contracts";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type {
  ChatAttachmentItem, ChatStudioContext, PendingChatTrigger, WorkspaceUiAction,
} from "../schemas";
import { useChatSession } from "../hooks/useChatSession";
import { useHarnessClientBridge } from "../hooks/useHarnessClientBridge";
import { useWorkspaceFiles, type UploadableWorkspaceEntry } from "../hooks/useWorkspaceFiles";
import { useEventCallback } from "@/shared/useEventCallback";
import { ChatSessionBar } from "./ChatSessionBar";
import { useArtifactStudio } from "@/features/artifacts";
import { subscribeOpenSandbox } from "@/features/sandbox";
import type { CanvasArtifact } from "./ArtifactPreviewCard";
import { ReaderConversation } from "./ReaderConversation";
import { ReaderComposer } from "./ReaderComposer";
import {
  AIChatPanelDrawers,
  useArtifactPanelActions,
  usePanelLayoutAndShortcut,
} from "./AIChatPanelParts";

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
  const { t, locale, theme, workspaceMode } = useApp();
  const { scrollRef, stickToBottomRef, showScrollBottom, handleScroll, scrollIfNearBottom, scrollToBottom } = useChatScroll();
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pinnedArtifactColumn, setPinnedArtifactColumn] = useState(false);
  const [sandboxOpen, setSandboxOpen] = useState(false);

  const chat = useChatSession({
    videoStudy,
    studyMode: workspaceMode === "study",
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

  const workspaceFiles = useWorkspaceFiles({ sessionId: chat.activeSessionId || null });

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
    autoOpen: chat.streaming,
  });
  const allArtifacts = artifactStudio.artifacts;
  const artifactDrawerOpen = artifactStudio.open;
  const setArtifactDrawerOpen = artifactStudio.setOpen;
  const activeArtifactId = artifactStudio.activeArtifactId;
  const setActiveArtifactId = artifactStudio.setActiveArtifactId;

  const canPinColumn = usePanelLayoutAndShortcut(
    panelRef,
    videoStudy,
    composerInputRef,
    setArtifactDrawerOpen
  );

  useEffect(() => {
    if (pendingTrigger) {
      setArtifactDrawerOpen(false);
      setSandboxOpen(false);
    }
  }, [pendingTrigger, setArtifactDrawerOpen]);

  useEffect(() => {
    return subscribeOpenSandbox(() => {
      setArtifactDrawerOpen(false);
      setSandboxOpen(true);
    });
  }, [setArtifactDrawerOpen]);

  const showPinnedArtifact = !videoStudy && artifactDrawerOpen && pinnedArtifactColumn && canPinColumn;
  const showPinnedSandbox = !videoStudy && sandboxOpen && pinnedArtifactColumn && canPinColumn;
  const inlineOpen = (artifactDrawerOpen && !showPinnedArtifact) || (sandboxOpen && !showPinnedSandbox);
  const { handleRegenerateMessage, handleSwitchBranch, sendMessage } = chat;

  const handleRegenerateClick = useEventCallback((messageId?: string, overrideProviderId?: string) => {
    stickToBottomRef.current = true;
    handleRegenerateMessage(messageId, overrideProviderId, scrollIfNearBottom);
  });
  const handleSwitchBranchClick = useEventCallback(handleSwitchBranch);
  const handleEditMessage = useEventCallback(chat.handleEditMessage);
  const handleOpenArtifact = useEventCallback((art: CanvasArtifact) => {
    setSandboxOpen(false);
    artifactStudio.openArtifactById(art.id);
  });
  const handleOpenGeneratedFile = useEventCallback((part: Parameters<typeof artifactStudio.openGeneratedFile>[0]) => {
    setSandboxOpen(false);
    artifactStudio.openGeneratedFile(part);
  });
  const handleOpenAttachment = useEventCallback((att: ChatAttachmentItem) => {
    setSandboxOpen(false);
    artifactStudio.openAttachmentFile(att.url, att.name);
  });

  const { handleAskAiFixError, handleRefineArtifact, handleSaveArtifactToNote } =
    useArtifactPanelActions({
      locale,
      currentUnit,
      onSaveToNote,
      sendMessage,
      stickToBottomRef,
      scrollIfNearBottom,
    });

  const flashcardLabel = t("actionFlashcard");
  const autoApproveSafeWrites = Boolean(chat.runtimeOptions.autoApproveSafeWrites);
  const handleAutoResume = useEventCallback((prompt: string) => {
    stickToBottomRef.current = true;
    void sendMessage(prompt, { preserveDraft: true, onStreamChunk: scrollIfNearBottom });
  });
  const handleStatefulResume = useEventCallback(
    (detail: Parameters<typeof chat.resumeStatefulRun>[0]) => {
      stickToBottomRef.current = true;
      void chat.resumeStatefulRun(detail, scrollIfNearBottom);
    }
  );
  useHarnessClientBridge({
    sessionId: chat.activeSessionId || null,
    streaming: chat.streaming,
    onAutoResume: handleAutoResume,
    onStatefulResume: handleStatefulResume,
  });

  return (
    <div ref={panelRef} className="relative flex h-full w-full overflow-hidden">
      <div className={inlineOpen ? "hidden" : "relative flex flex-1 min-w-0 h-full flex-col"}>
        <ChatSessionBar
          sessions={chat.sessions}
          activeSessionId={chat.activeSessionId}
          runningSessionIds={chat.runningSessionIds}
          artifactCount={allArtifacts.length}
          sandboxOpen={sandboxOpen}
          runtimeOptions={chat.runtimeOptions}
          onChangeRuntimeOptions={chat.handleUpdateRuntimeOptions}
          onOpenSandbox={() => {
            setSandboxOpen((v) => {
              const next = !v;
              if (next) setArtifactDrawerOpen(false);
              return next;
            });
          }}
          onOpenArtifacts={() => {
            if (!activeArtifactId && allArtifacts.length > 0) {
              setActiveArtifactId(allArtifacts[allArtifacts.length - 1].id);
            }
            setSandboxOpen(false);
            setArtifactDrawerOpen((v) => !v);
          }}
          onSelectSession={chat.handleSelectSession}
          onTogglePinSession={(sid, pinned) => void chat.handleTogglePinSession(sid, pinned)}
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

        <ReaderConversation {...{
          scrollRef, handleScroll, chat, t, videoStudy, hasTranscript, locale,
          stickToBottomRef, currentUnitLabel, currentUnit, scrollIfNearBottom, documentId,
          flashcardLabel, autoApproveSafeWrites, onNavigate, onOpenNote, handleOpenArtifact,
          handleOpenGeneratedFile, handleOpenAttachment, onCreateFlashcardFromText,
          onSaveToNote, onCreateBookmark, onFlashcardsSaved, onHighlightSaved,
          handleRegenerateClick, handleEditMessage, handleSwitchBranchClick, showScrollBottom,
          scrollToBottom,
        }} />

        <ReaderComposer {...{
          chat, videoStudy, currentUnit, currentUnitLabel, units, toc, notes, highlights,
          composerInputRef, canCapturePage, workspaceFiles, handleUploadWorkspaceEntries,
          artifactStudio, stickToBottomRef, scrollIfNearBottom,
        }} />
      </div>

      <AIChatPanelDrawers
        videoStudy={videoStudy}
        hasTranscript={hasTranscript}
        currentUnit={currentUnit}
        currentUnitLabel={currentUnitLabel}
        locale={locale}
        theme={theme}
        chat={chat}
        artifactStudio={artifactStudio}
        workspaceFiles={workspaceFiles}
        sandboxOpen={sandboxOpen}
        showPinnedArtifact={showPinnedArtifact}
        showPinnedSandbox={showPinnedSandbox}
        canPinColumn={canPinColumn}
        stickToBottomRef={stickToBottomRef}
        scrollIfNearBottom={scrollIfNearBottom}
        onSetPinnedArtifactColumn={setPinnedArtifactColumn}
        onCloseSandbox={() => setSandboxOpen(false)}
        onAskAiFixError={handleAskAiFixError}
        onRefineArtifact={handleRefineArtifact}
        onSaveToNote={onSaveToNote ? handleSaveArtifactToNote : undefined}
      />
    </div>
  );
});
