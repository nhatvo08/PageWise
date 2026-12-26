"use client";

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
  setProjectModalOpen,
}: WorkspaceDialogsProps) {
  const [tab, setTab] = React.useState<ChatSettingsTabId | null>(null);
  React.useImperativeHandle(settingsRef, () => setTab, []);
  if (!tab) return null;

  return (
    <ChatSettingsModal
      open
      suspendEscape={
        providerDrawer.open || projectModalOpen || assistantModalOpen
      }
      initialTab={tab}
      locale={locale}
      appSettings={chat.appSettings}
      saveStatus={chat.settingsSaveStatus}
      providers={chat.providers}
      assistants={chat.assistants}
      projects={chat.projects}
      onClose={() => setTab(null)}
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
  );
}
