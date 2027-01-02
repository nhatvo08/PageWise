"use client";

import { translations } from "@/lib/i18n/translations";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { useApp } from "@/components/providers/AppProvider";
import { useChatScroll, useHarnessClientBridge, useWorkspaceFiles, type CanvasArtifact, type UploadableWorkspaceEntry } from "@/features/chat";
import {
  buildArtifactRefinePrompt, useArtifactStudio, type VersionedStudioArtifact,
} from "@/features/artifacts";
import { getChatAccentCssVars } from "@/features/settings";
import { useInlineProviderDrawer } from "../hooks/useInlineProviderDrawer";
import { useStandaloneChat } from "../hooks/useStandaloneChat";
import { useTurnCheckpoints } from "../hooks/useTurnCheckpoints";
import { useVoiceIO } from "../hooks/useVoiceIO";
import type { ChatAssistantItem, ChatProjectItem } from "../types";
import { isValidChatSettingsTabId, type ChatSettingsTabId } from "./settings/ChatSettingsModal";
import { createSidebar } from "./createSidebar";
import { renderComposer } from "./renderComposer";
import { ChatStage } from "./ChatStage";
import { TurnRewindDialog } from "./TurnRewindDialog";
import { WorkspaceDialogs } from "./WorkspaceDialogs";
import {
  StandaloneRightMissionPane,
  StandaloneWorkspaceModals,
  useMissionPaneState,
  useWorkspaceAutoEffects,
} from "./StandaloneWorkspaceParts";

interface StandaloneChatWorkspaceProps {
  architect?: string;
  initialSessionId?: string | null;
  startNew?: boolean;
}

function useStandaloneWorkspaceCallbacks(params: {
  locale: "vi" | "en";
  chat: ReturnType<typeof useStandaloneChat>;
  workspaceFiles: ReturnType<typeof useWorkspaceFiles>;
  artifactStudio: ReturnType<typeof useArtifactStudio>;
  turnCheckpoints: ReturnType<typeof useTurnCheckpoints>;
  stickToBottomRef: React.MutableRefObject<boolean>;
  scrollIfNearBottom: () => void;
  setSandboxOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setRewindCheckpointId: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const {
    locale,
    chat,
    workspaceFiles,
    artifactStudio,
    turnCheckpoints,
    stickToBottomRef,
    scrollIfNearBottom,
    setSandboxOpen,
    setRewindCheckpointId,
  } = params;

  const handleOpenArtifact = useCallback(
    (art: CanvasArtifact) => {
      setSandboxOpen(false);
      artifactStudio.openArtifactById(art.id);
    },
    [artifactStudio, setSandboxOpen]
  );

  const handleAskAiFixArtifactError = useCallback(
    (art: VersionedStudioArtifact, errorMessage: string) => {
      stickToBottomRef.current = true;
      void chat.sendMessage(
        buildArtifactRefinePrompt({
          artifact: art,
          instruction: translations[locale].studioRuntimeFix + "\n" + errorMessage,
          latestCode: art.code,
          locale,
        }),
        { preserveDraft: true, onChunk: scrollIfNearBottom }
      );
    },
    [chat, locale, scrollIfNearBottom, stickToBottomRef]
  );

  const handleRefineArtifact = useCallback(
    (art: VersionedStudioArtifact, instruction: string, latestCode: string) => {
      stickToBottomRef.current = true;
      void chat.sendMessage(
        buildArtifactRefinePrompt({ artifact: art, instruction, latestCode, locale }),
        { preserveDraft: true, onChunk: scrollIfNearBottom }
      );
    },
    [chat, locale, scrollIfNearBottom, stickToBottomRef]
  );

  const handleSend = useCallback(() => {
    stickToBottomRef.current = true;
    void chat.sendMessage(chat.input, { onChunk: scrollIfNearBottom });
  }, [chat, scrollIfNearBottom, stickToBottomRef]);

  const handleUploadWorkspaceEntries = useCallback(
    async (entries: UploadableWorkspaceEntry[]) => {
      if (entries.length === 0) return;
      try {
        const sid = chat.activeSessionId || (await chat.ensureSession());
        await workspaceFiles.uploadEntries(entries, { sessionId: sid });
      } catch (err) {
        if ((err as Error).name !== "AbortError") chat.setErrorMsg(String(err));
      }
    },
    [chat, workspaceFiles]
  );

  const handleAskSandboxAi = useCallback(
    (prompt: string) => {
      stickToBottomRef.current = true;
      void chat.sendMessage(prompt, { preserveDraft: true, onChunk: scrollIfNearBottom });
    },
    [chat, scrollIfNearBottom, stickToBottomRef]
  );

  const handleStatefulResume = useCallback(
    (detail: Parameters<typeof chat.resumeStatefulRun>[0]) => {
      stickToBottomRef.current = true;
      void chat.resumeStatefulRun(detail, scrollIfNearBottom);
    },
    [chat, scrollIfNearBottom, stickToBottomRef]
  );

  useHarnessClientBridge({
    sessionId: chat.activeSessionId || null,
    streaming: chat.streaming,
    onAutoResume: handleAskSandboxAi,
    onStatefulResume: handleStatefulResume,
    onTurnRewound: ({ restoredPrompt }) => {
      if (chat.activeSessionId) void chat.selectSession(chat.activeSessionId);
      void workspaceFiles.refresh();
      void turnCheckpoints.refresh();
      if (restoredPrompt) chat.setInput(restoredPrompt);
    },
  });

  const rewindableUserMessageIds = useMemo(
    () => new Set(turnCheckpoints.checkpoints.map((c) => c.userMessageId)),
    [turnCheckpoints.checkpoints]
  );

  const handleRequestRewind = useCallback(
    (userMessageId: string) => {
      const matched = turnCheckpoints.checkpoints.find((c) => c.userMessageId === userMessageId);
      if (matched) setRewindCheckpointId(matched.id);
    },
    [setRewindCheckpointId, turnCheckpoints.checkpoints]
  );

  return {
    handleOpenArtifact,
    handleAskAiFixArtifactError,
    handleRefineArtifact,
    handleSend,
    handleUploadWorkspaceEntries,
    handleAskSandboxAi,
    rewindableUserMessageIds,
    handleRequestRewind,
  };
}

export function StandaloneChatWorkspace({
  architect,
  initialSessionId = null,
  startNew = false,
}: StandaloneChatWorkspaceProps) {
  const { locale, theme, t } = useApp();
  // The same workspace can receive several new-chat links without remounting.
  const params = useSearchParams();
  const chat = useStandaloneChat({ locale, initialSessionId, startNew: params.get("new") === "1" });
  const workspaceFiles = useWorkspaceFiles({
    sessionId: chat.activeSessionId || null,
    projectId: chat.activeSession?.projectId || null,
  });
  const providerDrawer = useInlineProviderDrawer({
    locale,
    providersCount: chat.providers.length,
    onSaved: chat.refreshConfig,
  });

  const voice = useVoiceIO({
    locale,
    ttsRate: chat.appSettings.chatTtsRate,
    onTranscript: (chunk) => {
      chat.setInput((prev) => (prev ? `${prev} ${chunk}` : chunk));
    },
  });

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  // Keep dialog visibility local so toggling settings doesn't render the conversation.
  const settingsRef = useRef<((tab: ChatSettingsTabId) => void) | null>(null);
  const lastSettingsTabRef = useRef<ChatSettingsTabId>("session");
  const openSettings = useCallback((tab?: ChatSettingsTabId) => {
    const target = tab ?? lastSettingsTabRef.current;
    lastSettingsTabRef.current = target;
    settingsRef.current?.(target);
  }, []);
  const handleSettingsTabChange = useCallback((tab: ChatSettingsTabId) => {
    lastSettingsTabRef.current = tab;
  }, []);
  const initialOpenSettingsParam = params.get("openSettings");
  const appliedOpenSettingsRef = useRef(false);
  useEffect(() => {
    if (appliedOpenSettingsRef.current) return;
    if (isValidChatSettingsTabId(initialOpenSettingsParam)) {
      appliedOpenSettingsRef.current = true;
      openSettings(initialOpenSettingsParam);
    }
  }, [initialOpenSettingsParam, openSettings]);

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ChatProjectItem | null>(
    null
  );
  const [assistantModalOpen, setAssistantModalOpen] = useState(false);
  const [editingAssistant, setEditingAssistant] =
    useState<ChatAssistantItem | null>(null);
  const [rewindCheckpointId, setRewindCheckpointId] = useState<string | null>(null);
  const turnCheckpoints = useTurnCheckpoints(chat.activeSessionId || null);

  const { scrollRef, stickToBottomRef, handleScroll, scrollIfNearBottom, showScrollBottom, scrollToBottom } = useChatScroll();

  const artifactStudio = useArtifactStudio({
    sessionId: chat.activeSessionId || null,
    messages: chat.messages,
    streaming: chat.streaming,
    ensureSession: chat.ensureSession,
    autoOpen: chat.appSettings.chatAutoOpenArtifacts,
  });
  const allArtifacts = artifactStudio.artifacts;
  const artifactsOpen = artifactStudio.open;
  const setArtifactsOpen = artifactStudio.setOpen;
  const activeArtifactId = artifactStudio.activeArtifactId;
  const setActiveArtifactId = artifactStudio.setActiveArtifactId;
  const {
    sandboxOpen,
    sandboxRequest,
    setSandboxOpen,
    showRightPane,
    effectiveMissionTab,
    handleOpenMissionControl,
    handleSelectMissionTab,
    handleCloseRightPane,
    handleToggleSandbox,
    handleSetArtifactsOpen,
  } = useMissionPaneState(chat.activeSessionId || null, artifactsOpen, setArtifactsOpen);

  useWorkspaceAutoEffects({
    startNew,
    architect,
    locale,
    chat,
    showArtifactPane: showRightPane,
    setSidebarOpen,
    voice,
  });

  const {
    handleOpenArtifact,
    handleAskAiFixArtifactError,
    handleRefineArtifact,
    handleSend,
    handleUploadWorkspaceEntries,
    handleAskSandboxAi,
    rewindableUserMessageIds,
    handleRequestRewind,
  } = useStandaloneWorkspaceCallbacks({
    locale,
    chat,
    workspaceFiles,
    artifactStudio,
    turnCheckpoints,
    stickToBottomRef,
    scrollIfNearBottom,
    setSandboxOpen,
    setRewindCheckpointId,
  });

  const { sidebarNode } = createSidebar({
    chat, locale, setArtifactsOpen, setMobileSidebarOpen, setEditingProject,
    setProjectModalOpen,
  });

  const scopedAccentVars = useMemo(
    () =>
      getChatAccentCssVars(
        chat.appSettings.chatAppearance.accentPreset,
        theme
      ),
    [chat.appSettings.chatAppearance.accentPreset, theme]
  );

  const isEmptyHero = !chat.loadingMessages && chat.messages.length === 0 && chat.providers.length > 0;
  const retryLastTurn = () => {
    stickToBottomRef.current = true;
    void chat.retryFailedTurn?.(scrollIfNearBottom);
  };

  const { composerElement } = renderComposer({
    chat, locale, isEmptyHero, workspaceFiles, voice, handleSend,
    handleUploadWorkspaceEntries, artifactStudio,
  });

  const centerStage = (
    <ChatStage {...{
      chat, allArtifacts, artifactsOpen, sandboxOpen,
      sandboxFileCount: workspaceFiles.files.length,
      locale, setMobileSidebarOpen, setSidebarOpen,
      providerDrawer, activeArtifactId, setActiveArtifactId,
      setArtifactsOpen: handleSetArtifactsOpen,
      onToggleSandbox: handleToggleSandbox,
      openSettings, isEmptyHero, composerElement, stickToBottomRef, scrollIfNearBottom,
      retryLastTurn, scrollRef, handleScroll, t, voice, handleOpenArtifact, artifactStudio,
      showScrollBottom, scrollToBottom, rewindableUserMessageIds, onRequestRewind: handleRequestRewind,
      checkpointCount: turnCheckpoints.checkpoints.length,
      missionOpen: showRightPane,
      onOpenMissionControl: handleOpenMissionControl,
    }} />
  );

  return (
    <div
      className="relative flex-1 min-h-0 flex overflow-hidden"
      style={scopedAccentVars as React.CSSProperties | undefined}
    >
      {/* Desktop Sidebar */}
      {sidebarOpen && (
        <div className="hidden lg:block w-[270px] shrink-0 h-full">
          {sidebarNode}
        </div>
      )}

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden bg-black/40"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <div
            className="w-[280px] max-w-[85vw] h-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarNode}
          </div>
        </div>
      )}

      {/* Center + Right Resizable Artifacts / Sandbox Split-Pane */}
      <div className="flex-1 min-w-0 h-full">
        <PanelGroup direction="horizontal" className="h-full">
          <Panel id="standalone-chat-stage" order={1} minSize={26}>
            {centerStage}
          </Panel>
          {showRightPane && (
            <>
              <PanelResizeHandle
                className="w-1.5 transition-colors hover:bg-[var(--accent)]"
                style={{ backgroundColor: "var(--border-subtle)" }}
              />
              <Panel id="standalone-chat-right-pane" order={2} defaultSize={58} minSize={35}>
                <StandaloneRightMissionPane
                  effectiveMissionTab={effectiveMissionTab}
                  sandboxRequest={sandboxRequest}
                  onSelectTab={handleSelectMissionTab}
                  onClose={handleCloseRightPane}
                  chat={chat}
                  locale={locale}
                  theme={theme}
                  checkpoints={turnCheckpoints.checkpoints}
                  onRequestRewind={(cpId) => setRewindCheckpointId(cpId)}
                  artifactStudio={artifactStudio}
                  sandboxFileCount={workspaceFiles.files.length}
                  onFilesMutated={workspaceFiles.refresh}
                  onAskSandboxAi={handleAskSandboxAi}
                  onAskAiFixArtifactError={handleAskAiFixArtifactError}
                  onRefineArtifact={handleRefineArtifact}
                />
              </Panel>
            </>
          )}
        </PanelGroup>
      </div>

      {/* Antigravity-Style Chat Settings Modal */}
      <WorkspaceDialogs {...{
        settingsRef, providerDrawer, projectModalOpen, assistantModalOpen,
        locale, chat, setEditingAssistant, setAssistantModalOpen,
        setEditingProject, setProjectModalOpen,
        onSettingsTabChange: handleSettingsTabChange,
      }} />

      {/* Synced Provider Drawer (exact same component as /settings) */}
      <StandaloneWorkspaceModals
        providerDrawer={providerDrawer}
        projectModalOpen={projectModalOpen}
        setProjectModalOpen={setProjectModalOpen}
        editingProject={editingProject}
        assistantModalOpen={assistantModalOpen}
        setAssistantModalOpen={setAssistantModalOpen}
        editingAssistant={editingAssistant}
        chat={chat}
        locale={locale}
      />

      {chat.activeSessionId && (
        <TurnRewindDialog
          open={Boolean(rewindCheckpointId)}
          sessionId={chat.activeSessionId}
          projectId={chat.activeSession?.projectId ?? null}
          checkpoint={
            turnCheckpoints.checkpoints.find((c) => c.id === rewindCheckpointId) ??
            turnCheckpoints.checkpoints[0] ??
            null
          }
          locale={locale}
          onClose={() => setRewindCheckpointId(null)}
        />
      )}
    </div>
  );
}
