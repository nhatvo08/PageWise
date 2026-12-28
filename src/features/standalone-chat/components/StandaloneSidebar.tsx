"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pin } from "lucide-react";
import {
  formatDraftPreview,
  sessionDraftKey,
  standaloneNewDraftKey,
  useChatDraftMap,
} from "@/features/chat";
import { useEventCallback } from "@/shared/useEventCallback";
import type { ChatProjectItem, StandaloneSessionItem } from "../types";
import { renderSessionRow } from "./renderSessionRow";
import {
  groupUnpinnedSessions,
  SidebarFooterSection,
  SidebarProjectsSection,
  SidebarTopSection,
} from "./StandaloneSidebarParts";

interface StandaloneSidebarProps {
  sessions: StandaloneSessionItem[];
  projects: ChatProjectItem[];
  activeSessionId: string | null;
  runningSessionIds?: string[];
  sidebarScope: "standalone" | "document";
  activeProjectFilter: string | null;
  searchQuery: string;
  locale: "vi" | "en";
  onScopeChange: (scope: "standalone" | "document") => void;
  onSelectProjectFilter: (projectId: string | null) => void;
  onSearchChange: (q: string) => void;
  onNewChat: () => void;
  onSelectSession: (sessionId: string) => void;
  onRenameSession: (sessionId: string, title: string) => void;
  onTogglePin: (sessionId: string, pinned: boolean) => void;
  onMoveToProject: (sessionId: string, projectId: string | null) => void;
  onDeleteSession: (sessionId: string) => void;
  onOpenNewProject: () => void;
  onEditProject: (proj: ChatProjectItem) => void;
  onOpenManageAssistants: () => void;
  onOpenSettings: () => void;
}

export function StandaloneSidebar(props: StandaloneSidebarProps) {
  const onScopeChange = useEventCallback(props.onScopeChange);
  const onSelectProjectFilter = useEventCallback(props.onSelectProjectFilter);
  const onSearchChange = useEventCallback(props.onSearchChange);
  const onNewChat = useEventCallback(props.onNewChat);
  const onSelectSession = useEventCallback(props.onSelectSession);
  const onRenameSession = useEventCallback(props.onRenameSession);
  const onTogglePin = useEventCallback(props.onTogglePin);
  const onMoveToProject = useEventCallback(props.onMoveToProject);
  const onDeleteSession = useEventCallback(props.onDeleteSession);
  const onOpenNewProject = useEventCallback(props.onOpenNewProject);
  const onEditProject = useEventCallback(props.onEditProject);
  const onOpenManageAssistants = useEventCallback(props.onOpenManageAssistants);
  const onOpenSettings = useEventCallback(props.onOpenSettings);

  return (
    <StandaloneSidebarInner
      {...props}
      onScopeChange={onScopeChange}
      onSelectProjectFilter={onSelectProjectFilter}
      onSearchChange={onSearchChange}
      onNewChat={onNewChat}
      onSelectSession={onSelectSession}
      onRenameSession={onRenameSession}
      onTogglePin={onTogglePin}
      onMoveToProject={onMoveToProject}
      onDeleteSession={onDeleteSession}
      onOpenNewProject={onOpenNewProject}
      onEditProject={onEditProject}
      onOpenManageAssistants={onOpenManageAssistants}
      onOpenSettings={onOpenSettings}
    />
  );
}

const StandaloneSidebarInner = React.memo(function StandaloneSidebarInner({
  sessions,
  projects,
  activeSessionId,
  runningSessionIds = [],
  sidebarScope,
  activeProjectFilter,
  searchQuery,
  locale,
  onScopeChange,
  onSelectProjectFilter,
  onSearchChange,
  onNewChat,
  onSelectSession,
  onRenameSession,
  onTogglePin,
  onMoveToProject,
  onDeleteSession,
  onOpenNewProject,
  onEditProject,
  onOpenManageAssistants,
  onOpenSettings,
}: StandaloneSidebarProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [menuSessionId, setMenuSessionId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const draftMap = useChatDraftMap();
  const newChatDraft = activeSessionId
    ? draftMap[standaloneNewDraftKey(true)]
    : undefined;
  const newChatDraftPreview = newChatDraft
    ? formatDraftPreview(newChatDraft)
    : undefined;

  useEffect(() => {
    if (!menuSessionId) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuSessionId(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuSessionId(null);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuSessionId]);

  const pinnedSessions = useMemo(
    () => sessions.filter((s) => s.isPinned),
    [sessions]
  );
  const groupedSessions = useMemo(
    () => groupUnpinnedSessions(sessions, locale),
    [locale, sessions]
  );

  const sessionRow = (s: StandaloneSessionItem) => {
    const active = s.id === activeSessionId;
    const savedDraft = active ? undefined : draftMap[sessionDraftKey(s.id)];
    const draftPreview = savedDraft ? formatDraftPreview(savedDraft) : undefined;
    return renderSessionRow({
      s,
      active,
      draftPreview,
      isRenaming: renamingId === s.id,
      onSelectSession,
      renameDraft,
      setRenameDraft,
      onRenameSession,
      setRenamingId,
      isRunning: runningSessionIds.includes(s.id),
      locale,
      menuOpen: menuSessionId === s.id,
      menuRef,
      setMenuSessionId,
      onTogglePin,
      projects,
      onMoveToProject,
      onDeleteSession,
    });
  };

  return (
    <aside
      className="flex h-full flex-col border-r"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <SidebarTopSection
        locale={locale}
        searchQuery={searchQuery}
        sidebarScope={sidebarScope}
        newChatDraftPreview={newChatDraftPreview}
        onNewChat={onNewChat}
        onSearchChange={onSearchChange}
        onScopeChange={onScopeChange}
      />

      <div className="flex-1 overflow-y-auto pw-chat-scroll px-2 pb-3 space-y-4">
        {sidebarScope === "standalone" && (
          <SidebarProjectsSection
            locale={locale}
            projects={projects}
            activeProjectFilter={activeProjectFilter}
            onOpenNewProject={onOpenNewProject}
            onSelectProjectFilter={onSelectProjectFilter}
            onEditProject={onEditProject}
          />
        )}

        {pinnedSessions.length > 0 && (
          <div className="space-y-0.5">
            <div
              className="px-2.5 pb-0.5 text-[10.5px] font-semibold uppercase tracking-wider flex items-center gap-1"
              style={{ color: "var(--text-muted)" }}
            >
              <Pin className="h-2.5 w-2.5" />
              <span>{locale === "vi" ? "Đã ghim" : "Pinned"}</span>
            </div>
            {pinnedSessions.map(sessionRow)}
          </div>
        )}

        {groupedSessions.map((g) => (
          <div key={g.key} className="space-y-0.5">
            <div
              className="px-2.5 pb-0.5 text-[10.5px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {g.label}
            </div>
            {g.items.map(sessionRow)}
          </div>
        ))}

        {sessions.length === 0 && (
          <p
            className="px-2 py-8 text-center text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            {locale === "vi"
              ? "Chưa có cuộc trò chuyện nào."
              : "No conversations yet."}
          </p>
        )}
      </div>

      <SidebarFooterSection
        locale={locale}
        onOpenManageAssistants={onOpenManageAssistants}
        onOpenSettings={onOpenSettings}
      />
    </aside>
  );
});
