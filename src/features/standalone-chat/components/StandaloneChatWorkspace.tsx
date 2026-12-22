"use client";

import { translations, extensionTranslations } from "@/lib/i18n/translations";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { useApp } from "@/components/providers/AppProvider";
import { useWorkspaceFiles, type CanvasArtifact, type UploadableWorkspaceEntry } from "@/features/chat";
import {
  buildArtifactRefinePrompt, useArtifactStudio, type VersionedStudioArtifact,
} from "@/features/artifacts";
import { getChatAccentCssVars, ProviderDrawer } from "@/features/settings";
import { useInlineProviderDrawer } from "../hooks/useInlineProviderDrawer";
import { useStandaloneChat } from "../hooks/useStandaloneChat";
import { useVoiceIO } from "../hooks/useVoiceIO";
import type { ChatAssistantItem, ChatProjectItem } from "../types";
import { ArtifactSplitPane } from "./ArtifactSplitPane";
import { AssistantModal } from "./AssistantModal";
import { ProjectModal } from "./ProjectModal";
import { type ChatSettingsTabId } from "./settings/ChatSettingsModal";
import { createSidebar } from "./createSidebar";
import { renderComposer } from "./renderComposer";
import { ChatStage } from "./ChatStage";
import { WorkspaceDialogs } from "./WorkspaceDialogs";

interface StandaloneChatWorkspaceProps {
  architect?: string;
  initialSessionId?: string | null;
  startNew?: boolean;
}

export function StandaloneChatWorkspace({
  architect,
  initialSessionId = null,
  startNew = false,
}: StandaloneChatWorkspaceProps) {
  const { locale, theme, t } = useApp();
  const chat = useStandaloneChat({ locale, initialSessionId, startNew });
  const architectOpened = useRef(false);
  useEffect(() => {
    if (architect && !architectOpened.current) {
      architectOpened.current = true;
      chat.setInput(extensionTranslations[locale].architectDraft + architect + ". ");
      chat.handleUpdateRuntimeOptions({ workspaceTools: true });
    }
  }, [architect, chat, locale]);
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
  const [showScrollBottom, setShowScrollBottom] = useState(false);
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

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 90;
    setShowScrollBottom(distanceFromBottom > 180);
  }, []);

  const scrollToBottomSmooth = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, []);

  const scrollIfNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  const lastMessage = chat.messages[chat.messages.length - 1];
  const lastContentLength = lastMessage?.content.length ?? 0;
  useEffect(() => {
    if (stickToBottomRef.current && scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: chat.streaming ? "auto" : "smooth",
      });
    }
  }, [chat.messages.length, lastContentLength, chat.streaming]);

  useEffect(() => {
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chat.activeSessionId]);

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
  const showArtifactPane = artifactsOpen;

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
  }, [showArtifactPane]);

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

  const handleOpenArtifact = useCallback(
    (art: CanvasArtifact) => {
      artifactStudio.openArtifactById(art.id);
    },
    [artifactStudio]
  );

  const handleAskAiFixArtifactError = useCallback(
    (art: VersionedStudioArtifact, errorMessage: string) => {
      const prompt = buildArtifactRefinePrompt({
        artifact: art,
        instruction: translations[locale].studioRuntimeFix + "\n" + errorMessage,
        latestCode: art.code,
        locale,
      });
      stickToBottomRef.current = true;
      void chat.sendMessage(prompt, { onChunk: scrollIfNearBottom });
    },
    [chat, locale, scrollIfNearBottom]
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
      void chat.sendMessage(prompt, { onChunk: scrollIfNearBottom });
    },
    [chat, locale, scrollIfNearBottom]
  );

  const handleSend = useCallback(() => {
    stickToBottomRef.current = true;
    void chat.sendMessage(chat.input, { onChunk: scrollIfNearBottom });
  }, [chat, scrollIfNearBottom]);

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

  const centerStage = (
    <ChatStage {...{
      chat, allArtifacts, artifactsOpen, locale, setMobileSidebarOpen, setSidebarOpen,
      providerDrawer, activeArtifactId, setActiveArtifactId, setArtifactsOpen, openSettings, isEmptyHero, composerElement, stickToBottomRef, scrollIfNearBottom,
      retryLastTurn, scrollRef, handleScroll, t, voice, handleOpenArtifact, artifactStudio,
      showScrollBottom, scrollToBottomSmooth,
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

      {/* Center + Right Resizable Artifacts Split-Pane */}
      <div className="flex-1 min-w-0 h-full">
        {showArtifactPane ? (
          <PanelGroup direction="horizontal" className="h-full">
            <Panel defaultSize={42} minSize={26}>
              {centerStage}
            </Panel>
            <PanelResizeHandle
              className="w-1.5 transition-colors hover:bg-[var(--accent)]"
              style={{ backgroundColor: "var(--border-subtle)" }}
            />
            <Panel defaultSize={58} minSize={35}>
              <div className="h-full max-md:fixed max-md:inset-0 max-md:z-50">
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
              </div>
            </Panel>
          </PanelGroup>
        ) : (
          centerStage
        )}
      </div>

      {/* Antigravity-Style Chat Settings Modal */}
      <WorkspaceDialogs {...{
        settingsRef, providerDrawer, projectModalOpen, assistantModalOpen,
        locale, chat, setEditingAssistant, setAssistantModalOpen,
        setEditingProject, setProjectModalOpen,
      }} />

      {/* Synced Provider Drawer (exact same component as /settings) */}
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

      {/* Project Modal */}
      <ProjectModal
        open={projectModalOpen}
        editing={editingProject}
        providers={chat.providers}
        locale={locale}
        onClose={() => setProjectModalOpen(false)}
        onSave={chat.handleSaveProject}
        onDelete={chat.handleDeleteProject}
      />

      {/* Custom Assistant Modal */}
      <AssistantModal
        open={assistantModalOpen}
        editing={editingAssistant}
        providers={chat.providers}
        locale={locale}
        onClose={() => setAssistantModalOpen(false)}
        onSave={chat.handleSaveAssistant}
        onDelete={chat.handleDeleteAssistant}
      />
    </div>
  );
}
