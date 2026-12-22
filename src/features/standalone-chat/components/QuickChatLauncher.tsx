"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  Maximize2,
  MessageSquarePlus,
  MessageSquareText,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getChatAccentCssVars, ProviderDrawer, usePreferences, getEffectiveKeybindings, matchesShortcut } from "@/features/settings";
import { useInlineProviderDrawer } from "../hooks/useInlineProviderDrawer";
import { useStandaloneChat } from "../hooks/useStandaloneChat";
import { useVoiceIO } from "../hooks/useVoiceIO";
import type { ChatAssistantItem, ChatProjectItem } from "../types";
import { AssistantModal } from "./AssistantModal";
import { ProjectModal } from "./ProjectModal";
import { ChatSettingsModal } from "./settings/ChatSettingsModal";
import { StandaloneComposer } from "./StandaloneComposer";
import { StandaloneMessageList } from "./StandaloneMessageList";

export function QuickChatLauncher() {
  const pathname = usePathname();
  const { locale } = useApp();
  const [open, setOpen] = useState(false);

  const { showQuickChat, quickChatSide, keybindingsMap } = usePreferences();
  const shortcut = getEffectiveKeybindings(keybindingsMap).toggleQuickChat;
  const caption = (locale === "vi" ? "Mở nhanh AI Chat" : "Quick AI Chat") + " (" + shortcut + ")";
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (matchesShortcut(e, shortcut)) {
        if (pathname?.startsWith("/chat")) return;
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pathname, shortcut]);

  // Never show floating launcher on /chat itself
  if (pathname?.startsWith("/chat")) return null;
  const hideButtonOnReader = pathname?.startsWith("/reader/");

  return (
    <>
      {showQuickChat && !open && !hideButtonOnReader && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={caption}
          className={`fixed bottom-4 ${quickChatSide === "left" ? "left-4" : "right-4"} z-40 inline-flex h-10 w-10 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-lg ring-1 ring-black/5 transition-all duration-150 hover:scale-105 hover:bg-accent-hover cursor-pointer`}
          title={caption}
        >
          <MessageSquareText className="h-4.5 w-4.5" />
        </button>
      )}

      {open && (
        <QuickChatDrawerBody
          locale={locale}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function QuickChatDrawerBody({
  locale,
  onClose,
}: {
  locale: "vi" | "en";
  onClose: () => void;
}) {
  const { theme } = useApp();
  const chat = useStandaloneChat({
    locale,
    startNew: true,
    syncLocation: false,
  });
  const scopedAccentVars = getChatAccentCssVars(
    chat.appSettings.chatAppearance.accentPreset,
    theme
  );
  const providerDrawer = useInlineProviderDrawer({
    locale,
    providersCount: chat.providers.length,
    onSaved: chat.refreshConfig,
  });
  const voice = useVoiceIO({
    locale,
    ttsRate: chat.appSettings.chatTtsRate,
    onTranscript: (chunk) =>
      chat.setInput((prev) => (prev ? `${prev} ${chunk}` : chunk)),
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ChatProjectItem | null>(
    null
  );
  const [assistantModalOpen, setAssistantModalOpen] = useState(false);
  const [editingAssistant, setEditingAssistant] =
    useState<ChatAssistantItem | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (
        settingsOpen ||
        providerDrawer.open ||
        projectModalOpen ||
        assistantModalOpen
      ) {
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    assistantModalOpen,
    onClose,
    projectModalOpen,
    providerDrawer.open,
    settingsOpen,
  ]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const lastMessage = chat.messages[chat.messages.length - 1];
  const lastContentLength = lastMessage?.content.length ?? 0;

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distance < 90;
  }, []);

  useEffect(() => {
    if (stickToBottomRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chat.messages.length, lastContentLength, chat.streaming]);

  useEffect(() => {
    stickToBottomRef.current = true;
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chat.activeSessionId]);

  const fullStudioHref = chat.activeSessionId
    ? `/chat?session=${encodeURIComponent(chat.activeSessionId)}`
    : "/chat";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col border-l shadow-2xl"
        style={{
          ...(scopedAccentVars as React.CSSProperties | undefined),
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-strong)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div
          className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5 shrink-0"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            {chat.providers.length > 0 ? (
              <select
                value={chat.selectedProviderId}
                onChange={(e) => chat.handleSelectProvider(e.target.value)}
                className="max-w-[200px] rounded-lg border px-2 py-1 text-xs font-semibold outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {chat.providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.model}
                  </option>
                ))}
              </select>
            ) : (
              <button
                type="button"
                onClick={providerDrawer.openCreate}
                className="rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                }}
              >
                {locale === "vi" ? "+ Thêm AI Provider" : "+ Add AI Provider"}
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => chat.startNewChat()}
              className="rounded-lg p-1.5 cursor-pointer hover:opacity-80"
              style={{ color: "var(--text-secondary)" }}
              title={locale === "vi" ? "Cuộc trò chuyện mới" : "New chat"}
            >
              <MessageSquarePlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="rounded-lg p-1.5 cursor-pointer hover:opacity-80"
              style={{ color: "var(--text-secondary)" }}
              title={locale === "vi" ? "Tùy chỉnh Chat AI" : "AI Chat Preferences"}
              aria-label={
                locale === "vi" ? "Tùy chỉnh Chat AI" : "AI Chat Preferences"
              }
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
            <Link
              href={fullStudioHref}
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
              title={
                locale === "vi"
                  ? "Mở toàn màn hình (/chat)"
                  : "Open full studio (/chat)"
              }
            >
              <Maximize2 className="h-3 w-3" />
              <span>Studio</span>
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 cursor-pointer hover:opacity-80"
              style={{ color: "var(--text-secondary)" }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto min-h-0"
        >
          {chat.messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center space-y-2">
              <Sparkles
                className="h-6 w-6"
                style={{ color: "var(--accent)" }}
              />
              <p className="text-sm font-semibold">
                {locale === "vi" ? "Hỏi nhanh AI bất kỳ lúc nào" : "Quick AI Chat"}
              </p>
              <p
                className="text-xs max-w-xs"
                style={{ color: "var(--text-muted)" }}
              >
                {locale === "vi"
                  ? "Hội thoại được lưu tự động và có thể mở rộng sang trang /chat toàn màn hình bất cứ lúc nào."
                  : "Conversations are saved automatically and can be expanded to the full /chat studio anytime."}
              </p>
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
                void chat.sendMessage("", { regenerate: true })
              }
              onEditMessage={(id, next) =>
                void chat.sendMessage(next, { editMessageId: id })
              }
              onSwitchBranch={(id) => void chat.handleSwitchBranch(id)}
              onOpenArtifact={() => {
                window.open(fullStudioHref, "_blank", "noopener,noreferrer");
              }}
              onSaveMemory={chat.handleSaveMemory}
            />
          )}
        </div>

        {chat.errorMsg && (
          <div
            className="flex items-center gap-2 border-t px-3.5 py-2 text-xs shrink-0"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 flex-1 break-words">{chat.errorMsg}</span>
            {chat.retryFailedTurn && (
              <button
                type="button"
                onClick={() => void chat.retryFailedTurn?.()}
                className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                style={{ borderColor: "var(--danger)" }}
              >
                {locale === "vi" ? "Thử lại" : "Retry"}
              </button>
            )}
            <button
              type="button"
              onClick={() => chat.setErrorMsg(null)}
              className="shrink-0 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Composer */}
        <StandaloneComposer
          input={chat.input}
          loadingMessages={chat.loadingMessages}
          streaming={chat.streaming}
          locale={locale}
          slashCommands={chat.effectiveSlashCommands}
          sendKey={chat.appSettings.chatSendKey}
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
          sttSupported={voice.sttSupported}
          listening={voice.listening}
          interimText={voice.interimText}
          onInputChange={chat.setInput}
          onSend={() => void chat.sendMessage(chat.input)}
          onStop={chat.handleStop}
          onUploadFiles={(files) => void chat.handleUploadFiles(files)}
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

      <ChatSettingsModal
        open={settingsOpen}
        suspendEscape={
          providerDrawer.open || projectModalOpen || assistantModalOpen
        }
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
      />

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

      <ProjectModal
        open={projectModalOpen}
        editing={editingProject}
        providers={chat.providers}
        locale={locale}
        onClose={() => setProjectModalOpen(false)}
        onSave={chat.handleSaveProject}
        onDelete={chat.handleDeleteProject}
      />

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
