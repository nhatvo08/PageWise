"use client";

import { translations } from "@/lib/i18n/translations";
import React, { useEffect, useRef, useCallback, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { BookmarkItem, HighlightItem, NoteItem } from "@/contracts";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type {
  ChatAttachmentItem, ChatStudioContext, PendingChatTrigger, WorkspaceUiAction,
} from "../schemas";
import { useChatSession } from "../hooks/useChatSession";
import { useWorkspaceFiles, type UploadableWorkspaceEntry } from "../hooks/useWorkspaceFiles";
import { useEventCallback } from "@/shared/useEventCallback";
import { ChatSessionBar } from "./ChatSessionBar";
import {
  buildArtifactRefinePrompt, useArtifactStudio, type VersionedStudioArtifact,
} from "@/features/artifacts";
import type { CanvasArtifact } from "./ArtifactPreviewCard";
import { ArtifactDrawer } from "./ArtifactDrawer";
import { StudyMaterials } from "./StudyMaterials";
import { ReaderConversation } from "./ReaderConversation";
import { ReaderComposer } from "./ReaderComposer";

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

  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || videoStudy || typeof ResizeObserver === "undefined") return;
    // The pinned editor occupies up to 640px. Leave space for the composer too.
    const observer = new ResizeObserver(([entry]) => setCanPinColumn(entry.contentRect.width >= 960));
    observer.observe(panel);
    return () => observer.disconnect();
  }, [videoStudy]);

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
    autoOpen: chat.streaming,
  });
  const allArtifacts = artifactStudio.artifacts;
  const artifactDrawerOpen = artifactStudio.open;
  const setArtifactDrawerOpen = artifactStudio.setOpen;
  const activeArtifactId = artifactStudio.activeArtifactId;
  const setActiveArtifactId = artifactStudio.setActiveArtifactId;

  useEffect(() => {
    if (pendingTrigger) setArtifactDrawerOpen(false);
  }, [pendingTrigger, setArtifactDrawerOpen]);

  useEffect(() => {
    let frame = 0;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "l" && panelRef.current?.getClientRects().length) {
        event.preventDefault();
        setArtifactDrawerOpen(false);
        frame = requestAnimationFrame(() => composerInputRef.current?.focus());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
    };
  }, [setArtifactDrawerOpen]);

  const showPinnedArtifact = !videoStudy && artifactDrawerOpen && pinnedArtifactColumn && canPinColumn;
  const inlineOpen = artifactDrawerOpen && !showPinnedArtifact;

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
    if (!inlineOpen && stickToBottomRef.current && scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: chat.streaming ? "auto" : "smooth",
      });
    }
  }, [chat.messages.length, lastContentLength, lastPartsSignature, chat.streaming, inlineOpen]);

  const { handleRegenerateMessage, handleSwitchBranch, sendMessage } = chat;

  const handleRegenerateClick = useEventCallback((messageId?: string, overrideProviderId?: string) => {
    stickToBottomRef.current = true;
    handleRegenerateMessage(messageId, overrideProviderId, scrollIfNearBottom);
  });
  const handleSwitchBranchClick = useEventCallback(handleSwitchBranch);
  const handleEditMessage = useEventCallback(chat.handleEditMessage);
  const handleOpenArtifact = useEventCallback((art: CanvasArtifact) => artifactStudio.openArtifactById(art.id));
  const handleOpenGeneratedFile = useEventCallback(artifactStudio.openGeneratedFile);
  const handleOpenAttachment = useEventCallback((att: ChatAttachmentItem) =>
    artifactStudio.openAttachmentFile(att.url, att.name)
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
  const autoApproveSafeWrites = Boolean(
    chat.runtimeOptions.autoApproveSafeWrites
  );

  return (
    <div ref={panelRef} className="relative flex h-full w-full overflow-hidden">
      <div className={inlineOpen ? "hidden" : "relative flex flex-1 min-w-0 h-full flex-col"}>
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

      {artifactDrawerOpen && (
        <ArtifactDrawer
          artifacts={allArtifacts}
          activeArtifactId={activeArtifactId}
          locale={locale}
          isDark={theme === "dark"}
          loadingFile={artifactStudio.loadingFile}
          inspectError={artifactStudio.inspectError}
          inline={!showPinnedArtifact}
          startContent={(!videoStudy || hasTranscript) && (
            <StudyMaterials video={videoStudy} range={currentUnitLabel} unit={currentUnit}
              busy={chat.streaming || !chat.activeSessionId} enabled={chat.providers.length > 0}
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
