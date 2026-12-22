"use client";

import { translations } from "@/lib/i18n/translations";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowDown, CheckCircle2, Sparkles, X } from "lucide-react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { useApp } from "@/components/providers/AppProvider";
import {
  useWorkspaceFiles,
  type CanvasArtifact,
  type UploadableWorkspaceEntry,
} from "@/features/chat";
import {
  buildArtifactRefinePrompt,
  useArtifactStudio,
  type VersionedStudioArtifact,
} from "@/features/artifacts";
import {
  getChatAccentCssVars,
  getChatWidthClass,
  ProviderDrawer,
} from "@/features/settings";
import { useInlineProviderDrawer } from "../hooks/useInlineProviderDrawer";
import { useStandaloneChat } from "../hooks/useStandaloneChat";
import { useVoiceIO } from "../hooks/useVoiceIO";
import type { ChatAssistantItem, ChatProjectItem } from "../types";
import { ArtifactSplitPane } from "./ArtifactSplitPane";
import { AssistantModal } from "./AssistantModal";
import { ProjectModal } from "./ProjectModal";
import {
  ChatSettingsModal,
  type ChatSettingsTabId,
} from "./settings/ChatSettingsModal";
import { StandaloneComposer } from "./StandaloneComposer";
import { StandaloneHeader } from "./StandaloneHeader";
import { StandaloneMessageList } from "./StandaloneMessageList";
import { StandaloneSidebar } from "./StandaloneSidebar";

interface StandaloneChatWorkspaceProps {
  initialSessionId?: string | null;
  startNew?: boolean;
}

export function StandaloneChatWorkspace({
  initialSessionId = null,
  startNew = false,
}: StandaloneChatWorkspaceProps) {
  const { locale, theme, t } = useApp();
  const chat = useStandaloneChat({ locale, initialSessionId, startNew });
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<ChatSettingsTabId>("general");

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

  const sidebarNode = (
    <StandaloneSidebar
      sessions={chat.sessions}
      projects={chat.projects}
      activeSessionId={chat.activeSessionId}
      runningSessionIds={chat.runningSessionIds}
      sidebarScope={chat.sidebarScope}
      activeProjectFilter={chat.activeProjectFilter}
      searchQuery={chat.searchQuery}
      locale={locale}
      onScopeChange={(scope) => chat.setSidebarScope(scope)}
      onSelectProjectFilter={(pid) => chat.setActiveProjectFilter(pid)}
      onSearchChange={chat.setSearchQuery}
      onNewChat={() => {
        chat.startNewChat();
        setArtifactsOpen(false);
        setMobileSidebarOpen(false);
      }}
      onSelectSession={(id) => {
        void chat.selectSession(id);
        setMobileSidebarOpen(false);
      }}
      onRenameSession={(id, title) => void chat.handleRenameSession(id, title)}
      onTogglePin={(id, pinned) => void chat.handleTogglePinSession(id, pinned)}
      onMoveToProject={(id, pid) =>
        void chat.handleMoveSessionToProject(id, pid)
      }
      onDeleteSession={(id) => void chat.handleDeleteSession(id)}
      onOpenNewProject={() => {
        setEditingProject(null);
        setProjectModalOpen(true);
      }}
      onEditProject={(proj) => {
        setEditingProject(proj);
        setProjectModalOpen(true);
      }}
      onOpenManageAssistants={() => {
        setSettingsTab("rules");
        setSettingsOpen(true);
        setMobileSidebarOpen(false);
      }}
      onOpenSettings={() => {
        setSettingsTab("general");
        setSettingsOpen(true);
        setMobileSidebarOpen(false);
      }}
    />
  );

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

  const composerElement = (
    <div className="w-full">
      <StandaloneComposer
        input={chat.input}
        streaming={chat.streaming}
        locale={locale}
        loadingMessages={chat.loadingMessages}
        centered={isEmptyHero}
        slashCommands={chat.effectiveSlashCommands}
        sendKey={chat.appSettings.chatSendKey}
        contentWidth={chat.appSettings.chatAppearance.contentWidth}
        capabilities={chat.activeProvider?.capabilities}
        providerDefaults={
          chat.activeProvider
            ? {
                temperature: chat.activeProvider.temperature,
                maxTokens: chat.activeProvider.maxTokens,
                reasoningEffort: chat.activeProvider.options?.reasoningEffort,
                thinkingBudget: chat.activeProvider.options?.thinkingBudget,
              }
            : undefined
        }
        runtimeOptions={chat.runtimeOptions}
        customSystemPrompt={chat.customSystemPrompt}
        workspaceRefs={chat.workspaceRefs}
        attachments={chat.attachments}
        attachedImage={chat.attachedImage}
        uploadingAttachments={chat.uploadingAttachments}
        workspaceFiles={workspaceFiles.files}
        workspaceUploading={workspaceFiles.uploading}
        workspaceNotice={workspaceFiles.notice}
        workspaceProjectId={
          chat.activeSession?.projectId ?? chat.activeProjectFilter ?? null
        }
        sttSupported={voice.sttSupported}
        listening={voice.listening}
        interimText={voice.interimText}
        onInputChange={chat.setInput}
        onSend={handleSend}
        onStop={() => void chat.handleStop()}
        onUploadFiles={(files) => void chat.handleUploadFiles(files)}
        onUploadWorkspaceEntries={(entries) =>
          void handleUploadWorkspaceEntries(entries)
        }
        onOpenWorkspaceFile={(file) =>
          artifactStudio.openWorkspaceFile(file.id, file.relativePath)
        }
        onRemoveWorkspaceFile={(id) => void workspaceFiles.removeFile(id)}
        onPinWorkspaceFileToProject={(fileId, projectId) =>
          void workspaceFiles.pinFileToProject(fileId, projectId)
        }
        onClearWorkspaceNotice={workspaceFiles.clearNotice}
        onOpenAttachment={(att) =>
          artifactStudio.openAttachmentFile(att.url, att.name)
        }
        onRemoveAttachment={(id) =>
          chat.setAttachments((prev) => prev.filter((a) => a.id !== id))
        }
        onAttachImage={chat.setAttachedImage}
        onClearImage={() => chat.setAttachedImage(null)}
        onAddWorkspaceRef={(ref) =>
          chat.setWorkspaceRefs((prev) =>
            prev.some((r) => r.kind === ref.kind && r.id === ref.id)
              ? prev
              : [...prev, ref]
          )
        }
        onRemoveWorkspaceRef={(key) =>
          chat.setWorkspaceRefs((prev) =>
            prev.filter((r) => `${r.kind}:${r.id}` !== key)
          )
        }
        onChangeRuntimeOptions={chat.handleUpdateRuntimeOptions}
        onChangeCustomSystemPrompt={chat.handleUpdateCustomSystemPrompt}
        onSaveAsDefault={() => void chat.handleSaveControlsAsDefault()}
        onToggleListening={voice.toggleListening}
      />
    </div>
  );

  const centerStage = (
    <div
      className="relative flex h-full flex-col min-w-0"
      style={{ backgroundColor: "var(--bg-primary)" }}
    >
      <StandaloneHeader
        providers={chat.providers}
        selectedProviderId={chat.selectedProviderId}
        compareMode={chat.compareMode}
        compareProviderId={chat.compareProviderId}
        assistants={chat.assistants}
        selectedAssistantId={chat.selectedAssistantId}
        artifactsCount={allArtifacts.length}
        artifactsOpen={artifactsOpen}
        hasMessages={chat.messages.length > 0}
        locale={locale}
        onToggleSidebar={() => {
          if (typeof window !== "undefined" && window.innerWidth < 1024) {
            setMobileSidebarOpen((v) => !v);
          } else {
            setSidebarOpen((v) => !v);
          }
        }}
        onSelectProvider={chat.handleSelectProvider}
        onToggleCompareMode={() => {
          const next = !chat.compareMode;
          chat.setCompareMode(next);
          if (
            next &&
            chat.compareProviderId === chat.selectedProviderId
          ) {
            const alternative = chat.providers.find(
              (p) => p.id !== chat.selectedProviderId
            );
            if (alternative) chat.setCompareProviderId(alternative.id);
          }
        }}
        onSelectCompareProvider={(id) => chat.setCompareProviderId(id)}
        onSelectAssistant={chat.handleSelectAssistant}
        onOpenNewProvider={providerDrawer.openCreate}
        onEditActiveProvider={() => {
          if (chat.activeProvider) providerDrawer.openEdit(chat.activeProvider);
        }}
        onExportMarkdown={chat.exportActiveSessionMarkdown}
        onToggleArtifacts={() => {
          if (!artifactsOpen && allArtifacts.length > 0 && !activeArtifactId) {
            setActiveArtifactId(allArtifacts[allArtifacts.length - 1].id);
          }
          setArtifactsOpen((v) => !v);
        }}
        onOpenSettings={() => {
          setSettingsTab("general");
          setSettingsOpen(true);
        }}
      />

      {/* Floating Toast */}
      {chat.statusToast && (
        <div
          className="pointer-events-none absolute left-1/2 top-14 z-30 -translate-x-1/2 flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium shadow-md"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{chat.statusToast}</span>
        </div>
      )}

      {/* Main Stage: Centered Hero on New Chat OR Scrollable Message Stream */}
      {isEmptyHero ? (
        <div className="flex-1 overflow-y-auto min-h-0 flex flex-col items-center justify-center px-4 pb-12 pt-4">
          <div
            className={`w-full ${getChatWidthClass(chat.appSettings.chatAppearance.contentWidth)} space-y-6`}
          >
            <div className="text-center space-y-2.5">
              <div
                className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Sparkles className="h-5 w-5" />
              </div>
              <h1
                className="text-2xl sm:text-[28px] font-semibold tracking-tight"
                style={{ color: "var(--text-primary)" }}
              >
                {chat.activeAssistant?.name ||
                  (locale === "vi"
                    ? "Tôi có thể giúp gì cho bạn?"
                    : "What can I help with?")}
              </h1>
              {chat.activeAssistant?.description && (
                <p
                  className="text-sm max-w-lg mx-auto leading-relaxed"
                  style={{ color: "var(--text-muted)" }}
                >
                  {chat.activeAssistant.description}
                </p>
              )}
            </div>

            {composerElement}

            {chat.activeAssistant &&
              chat.activeAssistant.starterPrompts.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {chat.activeAssistant.starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => {
                        stickToBottomRef.current = true;
                        void chat.sendMessage(prompt, {
                          onChunk: scrollIfNearBottom,
                        });
                      }}
                      className="max-w-xs truncate rounded-full border px-3.5 py-2 text-xs transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
                      style={{
                        backgroundColor: "transparent",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                      title={prompt}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

            {chat.errorMsg && (
              <div
                className="flex items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs"
                style={{
                  backgroundColor: "var(--danger-soft)",
                  color: "var(--danger)",
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span className="break-words">{chat.errorMsg}</span>
                </div>
                {chat.retryFailedTurn && (
                  <button
                    type="button"
                    onClick={retryLastTurn}
                    className="shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    {locale === "vi" ? "Thử lại" : "Retry"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => chat.setErrorMsg(null)}
                  className="cursor-pointer shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Messages Area */}
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto min-h-0"
          >
            {chat.loadingMessages && chat.messages.length === 0 ? (
              <p role="status" className="p-6 text-center text-sm text-[var(--text-muted)]">
                {t("chatLoadingHistory")}
              </p>
            ) : chat.providers.length === 0 && chat.messages.length === 0 ? (
              <div className="mx-auto max-w-lg px-4 pt-16">
                <div
                  className="rounded-3xl border p-6 text-sm space-y-4 text-center shadow-xs"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div
                    className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <p style={{ color: "var(--text-secondary)" }}>
                    {t("noProviderWarning")}
                  </p>
                  <div className="flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={providerDrawer.openCreate}
                      className="rounded-full px-5 py-2 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-foreground)",
                      }}
                    >
                      {t("addProvider")}
                    </button>
                    <Link
                      href="/settings"
                      className="rounded-full border px-4 py-2 text-xs font-medium transition-colors hover:bg-[var(--bg-secondary)]"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      {t("goToSettings")} →
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              <StandaloneMessageList
                messages={chat.messages}
                streaming={chat.streaming}
                locale={locale}
                documentId={chat.activeSession?.documentId ?? null}
                autoApproveSafeWrites={Boolean(
                  chat.runtimeOptions.autoApproveSafeWrites ??
                    chat.appSettings.chatAutoApproveSafeWrites
                )}
                density={chat.appSettings.chatMessageDensity}
                appearance={chat.appSettings.chatAppearance}
                ttsSupported={voice.ttsSupported}
                speakingId={voice.speakingId}
                onToggleSpeak={voice.toggleSpeak}
                onRegenerate={() =>
                  void chat.sendMessage("", {
                    regenerate: true,
                    onChunk: scrollIfNearBottom,
                  })
                }
                onEditMessage={(id, next) =>
                  void chat.sendMessage(next, {
                    editMessageId: id,
                    onChunk: scrollIfNearBottom,
                  })
                }
                onSwitchBranch={(id) => void chat.handleSwitchBranch(id)}
                onOpenArtifact={handleOpenArtifact}
                onOpenGeneratedFile={artifactStudio.openGeneratedFile}
                onOpenAttachment={(att) =>
                  artifactStudio.openAttachmentFile(att.url, att.name)
                }
                onSaveMemory={chat.handleSaveMemory}
              />
            )}

            {chat.errorMsg && (
              <div className="mx-auto max-w-3xl px-4 pb-4">
                <div
                  className="flex items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs"
                  style={{
                    backgroundColor: "var(--danger-soft)",
                    color: "var(--danger)",
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span className="break-words">{chat.errorMsg}</span>
                  </div>
                  {chat.retryFailedTurn && (
                    <button
                      type="button"
                      onClick={retryLastTurn}
                      className="shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      {locale === "vi" ? "Thử lại" : "Retry"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => chat.setErrorMsg(null)}
                    className="cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Floating Scroll-to-Bottom Button */}
          {showScrollBottom && chat.messages.length > 0 && (
            <div className="pointer-events-none relative h-0">
              <button
                type="button"
                onClick={scrollToBottomSmooth}
                className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-md cursor-pointer transition-transform hover:scale-105"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                title={locale === "vi" ? "Cuộn xuống cuối" : "Scroll to bottom"}
              >
                <ArrowDown className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Bottom Composer */}
          {composerElement}
        </>
      )}
    </div>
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
      <ChatSettingsModal
        open={settingsOpen}
        suspendEscape={
          providerDrawer.open || projectModalOpen || assistantModalOpen
        }
        initialTab={settingsTab}
        locale={locale}
        appSettings={chat.appSettings}
        saveStatus={chat.settingsSaveStatus}
        providers={chat.providers}
        assistants={chat.assistants}
        projects={chat.projects}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={chat.updateChatSettings}
        onAddProvider={providerDrawer.openCreate}
        onEditProvider={providerDrawer.openEdit}
        onCloneProvider={chat.handleCloneProvider}
        onDeleteProvider={chat.handleDeleteProvider}
        onSetDefaultProvider={chat.handleSetDefaultProvider}
        onCreateAssistant={() => {
          setEditingAssistant(null);
          setAssistantModalOpen(true);
        }}
        onEditAssistant={(asst) => {
          setEditingAssistant(asst);
          setAssistantModalOpen(true);
        }}
        onDuplicateAssistant={async (asst) => {
          await chat.handleSaveAssistant({
            name: `${asst.name} (${locale === "vi" ? "Bản sao" : "Copy"})`,
            description: asst.description,
            icon: asst.icon,
            systemPrompt: asst.systemPrompt,
            defaultProviderId: asst.defaultProviderId,
            defaultRuntime: asst.defaultRuntime,
            starterPrompts: asst.starterPrompts,
          });
        }}
        onDeleteAssistant={chat.handleDeleteAssistant}
        onCreateProject={() => {
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
        onEditProject={(proj) => {
          setEditingProject(proj);
          setProjectModalOpen(true);
        }}
        onDeleteProject={chat.handleDeleteProject}
        onExportAllChats={chat.handleExportAllChats}
        onBulkDeleteSessions={chat.handleBulkDeleteSessions}
        onSkillsChanged={() => void chat.refreshSkills()}
      />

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
