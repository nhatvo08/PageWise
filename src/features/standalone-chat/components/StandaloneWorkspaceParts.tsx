"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useEventCallback } from "@/shared/useEventCallback";
import { extensionTranslations } from "@/lib/i18n/translations";
import type { MissionControlTabId, TurnCheckpointSummary } from "@/core";
import type { useArtifactStudio, VersionedStudioArtifact } from "@/features/artifacts";
import { subscribeOpenSandbox, type OpenSandboxDetail } from "@/features/sandbox";
import { useInlineProviderDrawer } from "../hooks/useInlineProviderDrawer";
import { useStandaloneChat } from "../hooks/useStandaloneChat";
import { useVoiceIO } from "../hooks/useVoiceIO";
import type { ChatAssistantItem, ChatProjectItem } from "../types";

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

export function useWorkspaceAutoEffects({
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

export function useMissionPaneState(
  sessionId: string | null,
  artifactsOpen: boolean,
  setArtifactsOpen: React.Dispatch<React.SetStateAction<boolean>>
) {
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [missionOpen, setMissionOpen] = useState(false);
  const [missionTab, setMissionTab] = useState<MissionControlTabId>("plan");

  const [sandboxRequest, setSandboxRequest] = useState<OpenSandboxDetail>();

  const handleSelectMissionTab = useCallback((tab: MissionControlTabId) => {
    setMissionOpen(true);
    setMissionTab(tab);
    setSandboxOpen(tab === "sandbox");
    setArtifactsOpen(tab === "artifacts");
  }, [setArtifactsOpen]);

  const handleOpenMissionControl = useCallback((tab?: MissionControlTabId) => {
    handleSelectMissionTab(tab ?? missionTab);
  }, [handleSelectMissionTab, missionTab]);

  const handleCloseRightPane = useCallback(() => {
    setMissionOpen(false);
    setSandboxOpen(false);
    setArtifactsOpen(false);
    setSandboxRequest(undefined);
  }, [setArtifactsOpen]);

  const handleToggleSandbox = useCallback(() => {
    if (sandboxOpen) handleCloseRightPane();
    else handleSelectMissionTab("sandbox");
  }, [sandboxOpen, handleCloseRightPane, handleSelectMissionTab]);

  const handleSetArtifactsOpen: React.Dispatch<React.SetStateAction<boolean>> = useCallback(
    (updater) => {
      const next = typeof updater === "function" ? updater(artifactsOpen) : updater;
      if (next) handleSelectMissionTab("artifacts");
      else if (artifactsOpen) handleCloseRightPane();
    },
    [artifactsOpen, handleCloseRightPane, handleSelectMissionTab]
  );

  useEffect(() => subscribeOpenSandbox((request) => {
    if (request.sessionId && request.sessionId !== sessionId) return;
    setSandboxRequest({ ...request, sessionId });
    handleSelectMissionTab("sandbox");
  }), [handleSelectMissionTab, sessionId]);

  const prevArtifactsOpenRef = useRef(artifactsOpen);
  useEffect(() => {
    if (artifactsOpen && !prevArtifactsOpenRef.current) {
      setSandboxOpen(false);
    }
    prevArtifactsOpenRef.current = artifactsOpen;
  }, [artifactsOpen]);

  const showRightPane = missionOpen || artifactsOpen || sandboxOpen;
  const effectiveMissionTab: MissionControlTabId = sandboxOpen
    ? "sandbox"
    : artifactsOpen
      ? "artifacts"
      : missionTab;

  return {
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
  };
}

export function StandaloneWorkspaceModals({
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

export function StandaloneRightMissionPane({
  effectiveMissionTab,
  sandboxRequest,
  onSelectTab,
  onClose,
  chat,
  locale,
  theme,
  checkpoints,
  onRequestRewind,
  artifactStudio,
  sandboxFileCount,
  onFilesMutated,
  onAskSandboxAi,
  onAskAiFixArtifactError,
  onRefineArtifact,
}: {
  effectiveMissionTab: MissionControlTabId;
  sandboxRequest?: OpenSandboxDetail;
  onSelectTab: (tab: MissionControlTabId) => void;
  onClose: () => void;
  chat: ReturnType<typeof useStandaloneChat>;
  locale: "vi" | "en";
  theme: string;
  checkpoints: TurnCheckpointSummary[];
  onRequestRewind: (cpId: string) => void;
  artifactStudio: ReturnType<typeof useArtifactStudio>;
  sandboxFileCount: number;
  onFilesMutated: () => void;
  onAskSandboxAi: (prompt: string) => void;
  onAskAiFixArtifactError: (art: VersionedStudioArtifact, errorMessage: string) => void;
  onRefineArtifact: (
    art: VersionedStudioArtifact,
    instruction: string,
    latestCode: string
  ) => void;
}) {
  const askSandboxAi = useEventCallback(onAskSandboxAi);
  const ensureSession = useEventCallback(chat.ensureSession);
  return (
    <div className="h-full max-md:fixed max-md:inset-0 max-md:z-50">
      <MissionControlWorkbench
        activeTab={effectiveMissionTab}
        streaming={chat.streaming}
        onSelectTab={onSelectTab}
        onClose={onClose}
        sessionId={chat.activeSessionId || null}
        projectId={chat.activeSession?.projectId || null}
        contextWindow={
          chat.providers.find((p) => p.id === chat.selectedProviderId)?.options
            ?.contextWindow ?? null
        }
        locale={locale}
        messages={chat.messages}
        checkpoints={checkpoints}
        onRequestRewind={onRequestRewind}
        artifactsCount={artifactStudio.artifacts.length}
        sandboxFileCount={sandboxFileCount}
        sandboxPaneNode={
          <SandboxWorkbench
            visible={effectiveMissionTab === "sandbox"}
            openRequest={sandboxRequest}
            sessionId={chat.activeSessionId || null}
            projectId={chat.activeSession?.projectId || null}
            locale={locale}
            isDark={theme === "dark"}
            ensureSession={ensureSession}
            onFilesMutated={onFilesMutated}
            onAskAiPrompt={askSandboxAi}
            onClose={onClose}
          />
        }
        artifactsPaneNode={
          <ArtifactSplitPane
            artifacts={artifactStudio.artifacts}
            activeArtifactId={artifactStudio.activeArtifactId}
            locale={locale}
            isDark={theme === "dark"}
            loadingFile={artifactStudio.loadingFile}
            inspectError={artifactStudio.inspectError}
            draftStore={artifactStudio.draftStore}
            onCreate={artifactStudio.createArtifact}
            onSelectArtifact={artifactStudio.openArtifactById}
            onClose={onClose}
            onAskAiFixError={onAskAiFixArtifactError}
            onRefineArtifact={onRefineArtifact}
            onSaveRevision={artifactStudio.saveUserRevision}
          />
        }
      />
    </div>
  );
}
