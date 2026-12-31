"use client";

import { translations } from "@/lib/i18n/translations";
import { useChatScroll } from "../hooks/useChatScroll";
import React, { useEffect, useRef, useCallback, useState } from "react";
import dynamic from "next/dynamic";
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
import {
  buildArtifactRefinePrompt, useArtifactStudio, type VersionedStudioArtifact,
} from "@/features/artifacts";
import { subscribeOpenSandbox } from "@/features/sandbox";
import type { CanvasArtifact } from "./ArtifactPreviewCard";
import { StudyMaterials } from "./StudyMaterials";
import { ReaderConversation } from "./ReaderConversation";
import { ReaderComposer } from "./ReaderComposer";

const ArtifactDrawer = dynamic(
  () => import("./ArtifactDrawer").then((m) => m.ArtifactDrawer),
  { ssr: false }
);
const SandboxDrawer = dynamic(
  () => import("@/features/sandbox").then((m) => m.SandboxDrawer),
  { ssr: false }
);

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

function usePanelLayoutAndShortcut(
  panelRef: React.RefObject<HTMLDivElement | null>,
  videoStudy: boolean,
  composerInputRef: React.RefObject<HTMLTextAreaElement | null>,
  setArtifactDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>
) {
  const [canPinColumn, setCanPinColumn] = useState(false);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || videoStudy || typeof ResizeObserver === "undefined") return;
    // The pinned editor occupies up to 640px. Leave space for the composer too.
    const observer = new ResizeObserver(([entry]) => setCanPinColumn(entry.contentRect.width >= 960));
    observer.observe(panel);
    return () => observer.disconnect();
  }, [panelRef, videoStudy]);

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
  }, [composerInputRef, panelRef, setArtifactDrawerOpen]);

  return canPinColumn;
}

function useArtifactPanelActions({
  locale,
  currentUnit,
  onSaveToNote,
  sendMessage,
  stickToBottomRef,
  scrollIfNearBottom,
}: {
  locale: "vi" | "en";
  currentUnit: number;
  onSaveToNote: AIChatPanelProps["onSaveToNote"];
  sendMessage: ReturnType<typeof useChatSession>["sendMessage"];
  stickToBottomRef: React.RefObject<boolean>;
  scrollIfNearBottom: () => void;
}) {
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
    [locale, scrollIfNearBottom, sendMessage, stickToBottomRef]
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
    [locale, scrollIfNearBottom, sendMessage, stickToBottomRef]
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

  return { handleAskAiFixError, handleRefineArtifact, handleSaveArtifactToNote };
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
    void sendMessage(prompt, { onStreamChunk: scrollIfNearBottom });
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
            <StudyMaterials
              video={videoStudy}
              range={currentUnitLabel}
              unit={currentUnit}
              busy={chat.streaming || !chat.activeSessionId}
              enabled={chat.providers.length > 0}
              generate={(prompt) => {
                setArtifactDrawerOpen(false);
                stickToBottomRef.current = true;
                void sendMessage(prompt, {
                  overrideScope: "unit",
                  overrideUnit: currentUnit,
                  overrideSelection: null,
                  overrideImage: null,
                  preserveDraft: true,
                  onStreamChunk: scrollIfNearBottom,
                });
              }}
            />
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

      {sandboxOpen && !artifactDrawerOpen && (
        <SandboxDrawer
          sessionId={chat.activeSessionId || null}
          locale={locale}
          isDark={theme === "dark"}
          mode={showPinnedSandbox ? "pinned" : "inline"}
          ensureSession={chat.handleCreateSession}
          onFilesMutated={() => void workspaceFiles.refresh()}
          onAskAiPrompt={(prompt) => {
            setSandboxOpen(false);
            stickToBottomRef.current = true;
            void sendMessage(prompt, { onStreamChunk: scrollIfNearBottom });
          }}
          onClose={() => setSandboxOpen(false)}
        />
      )}
    </div>
  );
});
