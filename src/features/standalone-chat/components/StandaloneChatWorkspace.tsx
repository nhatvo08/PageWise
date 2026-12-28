"use client";

import { translations, extensionTranslations } from "@/lib/i18n/translations";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { useApp } from "@/components/providers/AppProvider";
import { useChatScroll, useHarnessClientBridge, useWorkspaceFiles, type CanvasArtifact, type UploadableWorkspaceEntry } from "@/features/chat";
import {
  buildArtifactRefinePrompt, useArtifactStudio, type VersionedStudioArtifact,
} from "@/features/artifacts";
import { subscribeOpenSandbox } from "@/features/sandbox";
import { getChatAccentCssVars } from "@/features/settings";
import { useInlineProviderDrawer } from "../hooks/useInlineProviderDrawer";
import { useStandaloneChat } from "../hooks/useStandaloneChat";
import { useVoiceIO } from "../hooks/useVoiceIO";
import type { ChatAssistantItem, ChatProjectItem } from "../types";
import { type ChatSettingsTabId } from "./settings/ChatSettingsModal";
import { createSidebar } from "./createSidebar";
import { renderComposer } from "./renderComposer";
import { ChatStage } from "./ChatStage";
import { WorkspaceDialogs } from "./WorkspaceDialogs";

const ArtifactSplitPane = dynamic(
  () => import("./ArtifactSplitPane").then((m) => m.ArtifactSplitPane),
  { ssr: false }
);
const SandboxWorkbench = dynamic(
  () => import("@/features/sandbox").then((m) => m.SandboxWorkbench),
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
  const openSettings = useCallback((tab: ChatSettingsTabId) => settingsRef.current?.(tab), []);

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ChatProjectItem | null>(
    null
  );
  const [assistantModalOpen, setAssistantModalOpen] = useState(false);
  const [editingAssistant, setEditingAssistant] =
    useState<ChatAssistantItem | null>(null);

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

  const handleToggleSandbox = useCallback(() => {
    setSandboxOpen((prev) => {
      const next = !prev;
      if (next) setArtifactsOpen(false);
      return next;
    });
  }, [setArtifactsOpen]);
  const handleSetArtifactsOpen: React.Dispatch<React.SetStateAction<boolean>> = useCallback(
    (updater) => setArtifactsOpen((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      if (next) setSandboxOpen(false);
      return next;
    }),
    [setArtifactsOpen]
  );
  useEffect(() => subscribeOpenSandbox(() => { setArtifactsOpen(false); setSandboxOpen(true); }), [setArtifactsOpen]);
  const showRightPane = artifactsOpen || sandboxOpen;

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
    setProjectModalOpen, openSettings,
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
  useHarnessClientBridge({ sessionId: chat.activeSessionId || null, streaming: chat.streaming, onAutoResume: handleAskSandboxAi });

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
      showScrollBottom, scrollToBottom,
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
                  {sandboxOpen ? (
                    <SandboxWorkbench
                      sessionId={chat.activeSessionId || null}
                      projectId={chat.activeSession?.projectId || null}
                      locale={locale}
                      isDark={theme === "dark"}
                      ensureSession={chat.ensureSession}
                      onFilesMutated={() => void workspaceFiles.refresh()}
                      onAskAiPrompt={handleAskSandboxAi}
                      onClose={() => setSandboxOpen(false)}
                    />
                  ) : (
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
                      onClose={() => setArtifactsOpen(false)}
                      onAskAiFixError={handleAskAiFixArtifactError}
                      onRefineArtifact={handleRefineArtifact}
                      onSaveRevision={artifactStudio.saveUserRevision}
                    />
                  )}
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
    </div>
  );
}
