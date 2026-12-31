"use client";

import { translations, extensionTranslations } from "@/lib/i18n/translations";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { useApp } from "@/components/providers/AppProvider";
import type { MissionControlTabId } from "@/core";
import { useChatScroll, useHarnessClientBridge, useWorkspaceFiles, type CanvasArtifact, type UploadableWorkspaceEntry } from "@/features/chat";
import {
  buildArtifactRefinePrompt, useArtifactStudio, type VersionedStudioArtifact,
} from "@/features/artifacts";
import { subscribeOpenSandbox } from "@/features/sandbox";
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

const ArtifactSplitPane = dynamic(
  () => import("./ArtifactSplitPane").then((m) => m.ArtifactSplitPane),
  { ssr: false }
);
const SandboxWorkbench = dynamic(
  () => import("@/features/sandbox").then((m) => m.SandboxWorkbench),
  { ssr: false }
);
const MissionControlWorkbench = dynamic(
  () => import("./MissionControlWorkbench").then((m) => m.MissionControlWorkbench),
  { ssr: false }
);
const ProviderDrawer = dynamic(
  () => import("@/features/settings").then((m) => m.ProviderDrawer),
  { ssr: false }
);
const ProjectModal = dynamic(
  () => import("./ProjectModal").then((m) => m.ProjectModal),
  { ssr: false }
);
const AssistantModal = dynamic(
  () => import("./AssistantModal").then((m) => m.AssistantModal),
  { ssr: false }
);

interface StandaloneChatWorkspaceProps {
  architect?: string;
  initialSessionId?: string | null;
  startNew?: boolean;
}

function useWorkspaceAutoEffects({
  startNew,
  architect,
  locale,
  chat,
  showArtifactPane,
  setSidebarOpen,
  voice,
}: {
  startNew: boolean;
  architect?: string;
  locale: "vi" | "en";
  chat: ReturnType<typeof useStandaloneChat>;
  showArtifactPane: boolean;
  setSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  voice: ReturnType<typeof useVoiceIO>;
}) {
  const architectOpened = useRef(false);
  useEffect(() => {
    if (startNew && architect && !architectOpened.current) {
      architectOpened.current = true;
      chat.setInput(extensionTranslations[locale].architectDraft + architect + ". ");
      chat.handleUpdateRuntimeOptions({ workspaceTools: true });
    }
  }, [startNew, architect, chat, locale]);

  // Run one-shot catch-up tick for due scheduled briefings on mount
  const tickRanRef = useRef(false);
  useEffect(() => {
    if (tickRanRef.current) return;
    tickRanRef.current = true;
    void fetch("/api/chat/schedules/tick", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ran?: unknown[] } | null) => {
        if (data?.ran?.length) void chat.refreshSessions();
      })
      .catch(() => {});
  }, [chat]);

  // Clear unread briefing indicator when user opens a briefing session
  useEffect(() => {
    if (chat.activeSession?.settings?.hasUnreadBriefing) {
      chat.handleUpdateRuntimeOptions({ hasUnreadBriefing: false });
    }
  }, [chat]);

  // Auto-collapse left conversation sidebar on < 1440px when Artifact Studio opens
  // so Chat + Artifact Studio get spacious Claude-style width
  const prevShowArtifactRef = useRef(false);
  useEffect(() => {
    if (
      showArtifactPane &&
      !prevShowArtifactRef.current &&
      typeof window !== "undefined" &&
      window.innerWidth < 1440
    ) {
      setSidebarOpen(false);
    }
    prevShowArtifactRef.current = showArtifactPane;
  }, [setSidebarOpen, showArtifactPane]);

  const wasStreamingRef = useRef(false);
  useEffect(() => {
    if (
      wasStreamingRef.current &&
      !chat.streaming &&
      chat.appSettings.chatAutoReadReplies &&
      voice.ttsSupported
    ) {
      const last = [...chat.messages]
        .reverse()
        .find((m) => m.role === "assistant" && m.content.trim());
      if (last) {
        voice.toggleSpeak(last.id, last.content);
      }
    }
    wasStreamingRef.current = chat.streaming;
  }, [
    chat.appSettings.chatAutoReadReplies,
    chat.messages,
    chat.streaming,
    voice,
  ]);
}

function StandaloneWorkspaceModals({
  providerDrawer,
  projectModalOpen,
  setProjectModalOpen,
  editingProject,
  assistantModalOpen,
  setAssistantModalOpen,
  editingAssistant,
  chat,
  locale,
}: {
  providerDrawer: ReturnType<typeof useInlineProviderDrawer>;
  projectModalOpen: boolean;
  setProjectModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  editingProject: ChatProjectItem | null;
  assistantModalOpen: boolean;
  setAssistantModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  editingAssistant: ChatAssistantItem | null;
  chat: ReturnType<typeof useStandaloneChat>;
  locale: "vi" | "en";
}) {
  return (
    <>
      {providerDrawer.open && (
        <ProviderDrawer
          open={providerDrawer.open}
          form={providerDrawer.form}
          saving={providerDrawer.saving}
          testingKey={providerDrawer.testingKey}
          testResult={providerDrawer.testResult}
          discoveringModels={providerDrawer.discoveringModels}
          discoveredModels={providerDrawer.discoveredModels}
          discoverError={providerDrawer.discoverError}
          onChange={providerDrawer.setForm}
          onApplyPreset={providerDrawer.applyPreset}
          onDiscoverModels={() => void providerDrawer.handleDiscover()}
          onTestChat={() => void providerDrawer.handleTest(false)}
          onTestEmbedding={() => void providerDrawer.handleTest(true)}
          onClose={providerDrawer.close}
          onSubmit={providerDrawer.handleSubmit}
        />
      )}

      {projectModalOpen && (
        <ProjectModal
          open={projectModalOpen}
          editing={editingProject}
          providers={chat.providers}
          locale={locale}
          onClose={() => setProjectModalOpen(false)}
          onSave={chat.handleSaveProject}
          onDelete={chat.handleDeleteProject}
        />
      )}

      {assistantModalOpen && (
        <AssistantModal
          open={assistantModalOpen}
          editing={editingAssistant}
          providers={chat.providers}
          locale={locale}
          onClose={() => setAssistantModalOpen(false)}
          onSave={chat.handleSaveAssistant}
          onDelete={chat.handleDeleteAssistant}
        />
      )}
    </>
  );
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
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [missionOpen, setMissionOpen] = useState(false);
  const [missionTab, setMissionTab] = useState<MissionControlTabId>("plan");

  const handleOpenMissionControl = useCallback((tab?: MissionControlTabId) => {
    setMissionOpen(true);
    if (tab) setMissionTab(tab);
  }, []);
  const handleSelectMissionTab = useCallback(
    (tab: MissionControlTabId) => {
      setMissionTab(tab);
      setSandboxOpen(tab === "sandbox");
      setArtifactsOpen(tab === "artifacts");
    },
    [setArtifactsOpen]
  );
  const handleCloseRightPane = useCallback(() => {
    setMissionOpen(false);
    setSandboxOpen(false);
    setArtifactsOpen(false);
  }, [setArtifactsOpen]);

  const handleToggleSandbox = useCallback(() => {
    setSandboxOpen((prev) => {
      const next = !prev;
      if (next) {
        setArtifactsOpen(false);
        setMissionOpen(true);
        setMissionTab("sandbox");
      } else if (missionTab === "sandbox") {
        setMissionOpen(false);
      }
      return next;
    });
  }, [missionTab, setArtifactsOpen]);
  const handleSetArtifactsOpen: React.Dispatch<React.SetStateAction<boolean>> = useCallback(
    (updater) => setArtifactsOpen((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      if (next) {
        setSandboxOpen(false);
        setMissionOpen(true);
        setMissionTab("artifacts");
      } else if (missionTab === "artifacts") {
        setMissionOpen(false);
      }
      return next;
    }),
    [missionTab, setArtifactsOpen]
  );
  useEffect(
    () =>
      subscribeOpenSandbox(() => {
        setArtifactsOpen(false);
        setSandboxOpen(true);
        setMissionOpen(true);
        setMissionTab("sandbox");
      }),
    [setArtifactsOpen]
  );
  const showRightPane = missionOpen || artifactsOpen || sandboxOpen;
  const effectiveMissionTab: MissionControlTabId = sandboxOpen
    ? "sandbox"
    : artifactsOpen
      ? "artifacts"
      : missionTab;

  useWorkspaceAutoEffects({
    startNew,
    architect,
    locale,
    chat,
    showArtifactPane: showRightPane,
    setSidebarOpen,
    voice,
  });

  const prevArtifactsOpenRef = useRef(artifactsOpen);
  useEffect(() => {
    if (artifactsOpen && !prevArtifactsOpenRef.current) {
      setSandboxOpen(false);
    }
    prevArtifactsOpenRef.current = artifactsOpen;
  }, [artifactsOpen]);

  const handleOpenArtifact = useCallback(
    (art: CanvasArtifact) => {
      setSandboxOpen(false);
      artifactStudio.openArtifactById(art.id);
    },
    [artifactStudio]
  );

  const handleAskAiFixArtifactError = useCallback(
    (art: VersionedStudioArtifact, errorMessage: string) => {
      stickToBottomRef.current = true;
      void chat.sendMessage(buildArtifactRefinePrompt({ artifact: art, instruction: translations[locale].studioRuntimeFix + "\n" + errorMessage, latestCode: art.code, locale }), { onChunk: scrollIfNearBottom });
    },
    [chat, locale, scrollIfNearBottom, stickToBottomRef]
  );
  const handleRefineArtifact = useCallback(
    (art: VersionedStudioArtifact, instruction: string, latestCode: string) => {
      stickToBottomRef.current = true;
      void chat.sendMessage(buildArtifactRefinePrompt({ artifact: art, instruction, latestCode, locale }), { onChunk: scrollIfNearBottom });
    },
    [chat, locale, scrollIfNearBottom, stickToBottomRef]
  );

  const handleSend = useCallback(() => {
    stickToBottomRef.current = true;
    void chat.sendMessage(chat.input, { onChunk: scrollIfNearBottom });
  }, [chat, scrollIfNearBottom, stickToBottomRef]);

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

  const { composerElement } = renderComposer({
    chat, locale, isEmptyHero, workspaceFiles, voice, handleSend,
    handleUploadWorkspaceEntries, artifactStudio,
  });

  const handleAskSandboxAi = useCallback(
    (prompt: string) => {
      stickToBottomRef.current = true;
      void chat.sendMessage(prompt, { onChunk: scrollIfNearBottom });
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
      const matched = turnCheckpoints.checkpoints.find(
        (c) => c.userMessageId === userMessageId
      );
      if (matched) setRewindCheckpointId(matched.id);
    },
    [turnCheckpoints.checkpoints]
  );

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
                <div className="h-full max-md:fixed max-md:inset-0 max-md:z-50">
                  <MissionControlWorkbench
                    activeTab={effectiveMissionTab}
                    onSelectTab={handleSelectMissionTab}
                    onClose={handleCloseRightPane}
                    sessionId={chat.activeSessionId || null}
                    projectId={chat.activeSession?.projectId || null}
                    contextWindow={
                      chat.providers.find((p) => p.id === chat.selectedProviderId)?.options
                        ?.contextWindow ?? null
                    }
                    locale={locale}
                    messages={chat.messages}
                    checkpoints={turnCheckpoints.checkpoints}
                    onRequestRewind={(cpId) => setRewindCheckpointId(cpId)}
                    artifactsCount={allArtifacts.length}
                    sandboxFileCount={workspaceFiles.files.length}
                    sandboxPaneNode={
                      <SandboxWorkbench
                        sessionId={chat.activeSessionId || null}
                        projectId={chat.activeSession?.projectId || null}
                        locale={locale}
                        isDark={theme === "dark"}
                        ensureSession={chat.ensureSession}
                        onFilesMutated={() => void workspaceFiles.refresh()}
                        onAskAiPrompt={handleAskSandboxAi}
                        onClose={handleCloseRightPane}
                      />
                    }
                    artifactsPaneNode={
                      <ArtifactSplitPane
                        artifacts={allArtifacts}
                        activeArtifactId={activeArtifactId}
                        locale={locale}
                        isDark={theme === "dark"}
                        loadingFile={artifactStudio.loadingFile}
                        inspectError={artifactStudio.inspectError}
                        draftStore={artifactStudio.draftStore}
                        onCreate={artifactStudio.createArtifact}
                        onSelectArtifact={artifactStudio.openArtifactById}
                        onClose={handleCloseRightPane}
                        onAskAiFixError={handleAskAiFixArtifactError}
                        onRefineArtifact={handleRefineArtifact}
                        onSaveRevision={artifactStudio.saveUserRevision}
                      />
                    }
                  />
                </div>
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
