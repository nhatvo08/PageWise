"use client";

import { chatSettingsActions } from "./chatSettingsActions";
import React from "react";
import dynamic from "next/dynamic";
import { useInlineProviderDrawer } from "../hooks/useInlineProviderDrawer";
import { useStandaloneChat } from "../hooks/useStandaloneChat";
import type { ChatAssistantItem, ChatProjectItem } from "../types";
import type { ChatSettingsTabId } from "./settings/ChatSettingsModal";

const ChatSettingsModal = dynamic(
  () => import("./settings/ChatSettingsModal").then((m) => m.ChatSettingsModal),
  { ssr: false }
);

interface WorkspaceDialogsProps {
  settingsRef: React.Ref<(tab: ChatSettingsTabId) => void>;
  providerDrawer: ReturnType<typeof useInlineProviderDrawer>;
  projectModalOpen: boolean;
  assistantModalOpen: boolean;
  locale: "vi" | "en";
  chat: ReturnType<typeof useStandaloneChat>;
  setEditingAssistant: React.Dispatch<React.SetStateAction<ChatAssistantItem | null>>;
  setAssistantModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setEditingProject: React.Dispatch<React.SetStateAction<ChatProjectItem | null>>;
  setProjectModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export function WorkspaceDialogs({
  settingsRef, providerDrawer, projectModalOpen, assistantModalOpen, locale,
  chat, setEditingAssistant, setAssistantModalOpen, setEditingProject,
  setProjectModalOpen, onSettingsTabChange,
}: WorkspaceDialogsProps & { onSettingsTabChange?: (tab: ChatSettingsTabId) => void }) {
  const [tab, setTab] = React.useState<ChatSettingsTabId | null>(null);
  React.useImperativeHandle(settingsRef, () => (nextTab: ChatSettingsTabId) => {
    onSettingsTabChange?.(nextTab);
    setTab(nextTab);
  }, [onSettingsTabChange]);
  if (!tab) return null;

  return (
    <ChatSettingsModal
      open
      suspendEscape={
        providerDrawer.open || projectModalOpen || assistantModalOpen
      }
      initialTab={tab}
      onTabChange={onSettingsTabChange}
      locale={locale}
      appSettings={chat.appSettings}
      saveStatus={chat.settingsSaveStatus}
      providers={chat.providers}
      assistants={chat.assistants}
      projects={chat.projects}
      activeSessionId={chat.activeSessionId || null}
      activeSessionTitle={chat.activeSession?.title ?? null}
      activeProjectId={chat.activeSession?.projectId ?? null}
      activeAssistantId={chat.selectedAssistantId}
      activeProvider={chat.activeProvider}
      runtimeOptions={chat.runtimeOptions}
      customSystemPrompt={chat.customSystemPrompt}
      onChangeRuntimeOptions={chat.handleUpdateRuntimeOptions}
      onChangeCustomSystemPrompt={chat.handleUpdateCustomSystemPrompt}
      onSaveControlsAsDefault={chat.handleSaveControlsAsDefault}
      onSelectAssistant={chat.handleSelectAssistant}
      onClose={() => setTab(null)}
      {...chatSettingsActions({
        chat, providerDrawer, locale, setEditingAssistant, setAssistantModalOpen,
        setEditingProject, setProjectModalOpen,
      })}
      onExportAllChats={chat.handleExportAllChats}
      onBulkDeleteSessions={chat.handleBulkDeleteSessions}
      onSkillsChanged={() => void chat.refreshSkills()}
    />
  );
}
