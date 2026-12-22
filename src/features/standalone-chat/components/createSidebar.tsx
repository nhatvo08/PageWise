"use client";

import React from "react";
import { useStandaloneChat } from "../hooks/useStandaloneChat";
import type { ChatProjectItem } from "../types";
import { type ChatSettingsTabId } from "./settings/ChatSettingsModal";
import { StandaloneSidebar } from "./StandaloneSidebar";

interface CreateSidebarArgs {
  chat: ReturnType<typeof useStandaloneChat>;
  locale: "vi" | "en";
  setArtifactsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setMobileSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setEditingProject: React.Dispatch<React.SetStateAction<ChatProjectItem | null>>;
  setProjectModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  openSettings: (tab: ChatSettingsTabId) => void;
}

export function createSidebar({
  chat, locale, setArtifactsOpen, setMobileSidebarOpen, setEditingProject,
  setProjectModalOpen, openSettings,
}: CreateSidebarArgs) {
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
        openSettings("rules");
        setMobileSidebarOpen(false);
      }}
      onOpenSettings={() => {
        openSettings("general");
        setMobileSidebarOpen(false);
      }}
    />
  );

  return { sidebarNode };
}
