"use client";

import React, { useEffect, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { ChatHistory, useChatScroll } from "@/features/chat";
import { getChatAccentCssVars } from "@/features/settings";
import { useInlineProviderDrawer } from "../hooks/useInlineProviderDrawer";
import { useStandaloneChat } from "../hooks/useStandaloneChat";
import { useVoiceIO } from "../hooks/useVoiceIO";
import type { ChatAssistantItem, ChatProjectItem } from "../types";
import {
  QuickChatEmptyState,
  QuickChatErrorBar,
  QuickChatHeader,
  QuickChatOverlays,
} from "./QuickChatDrawerBodyParts";
import { StandaloneComposer } from "./StandaloneComposer";
import { StandaloneMessageList } from "./StandaloneMessageList";

export function QuickChatDrawerBody({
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
    const anyModalOpen =
      settingsOpen ||
      providerDrawer.open ||
      projectModalOpen ||
      assistantModalOpen;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !anyModalOpen) onClose();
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
  const { scrollRef, stickToBottomRef, handleScroll } = useChatScroll();

  const fullStudioHref = chat.activeSessionId
    ? `/chat?session=${encodeURIComponent(chat.activeSessionId)}`
    : "/chat";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30"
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
        <QuickChatHeader
          locale={locale}
          chat={chat}
          providerDrawer={providerDrawer}
          fullStudioHref={fullStudioHref}
          onOpenSettings={() => setSettingsOpen(true)}
          onClose={onClose}
        />

        <ChatHistory
          sessionId={chat.activeSessionId}
          messages={chat.messages}
          locale={locale}
          scrollRef={scrollRef}
          stickToBottomRef={stickToBottomRef}
          onScroll={handleScroll}
        >
          {chat.messages.length === 0 ? (
            <QuickChatEmptyState locale={locale} />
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
        </ChatHistory>

        {chat.errorMsg && (
          <QuickChatErrorBar
            locale={locale}
            errorMsg={chat.errorMsg}
            retryFailedTurn={chat.retryFailedTurn}
            onDismiss={() => chat.setErrorMsg(null)}
          />
        )}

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

      <QuickChatOverlays
        locale={locale}
        chat={chat}
        providerDrawer={providerDrawer}
        settingsOpen={settingsOpen}
        setSettingsOpen={setSettingsOpen}
        projectModalOpen={projectModalOpen}
        setProjectModalOpen={setProjectModalOpen}
        editingProject={editingProject}
        setEditingProject={setEditingProject}
        assistantModalOpen={assistantModalOpen}
        setAssistantModalOpen={setAssistantModalOpen}
        editingAssistant={editingAssistant}
        setEditingAssistant={setEditingAssistant}
      />
    </div>
  );
}
