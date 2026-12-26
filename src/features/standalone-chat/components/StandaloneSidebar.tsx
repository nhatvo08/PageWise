"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Folder, FolderPlus, Pencil, Pin, Search, Settings, SquarePen } from "lucide-react";
import { useEventCallback } from "@/shared/useEventCallback";
import type { ChatProjectItem, StandaloneSessionItem } from "../types";
import { renderSessionRow } from "./renderSessionRow";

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

function getDateBucket(
  ts: number,
  locale: "vi" | "en"
): { key: string; label: string } {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const dayMs = 86_400_000;
  if (ts >= startOfToday) {
    return { key: "today", label: locale === "vi" ? "Hôm nay" : "Today" };
  }
  if (ts >= startOfToday - dayMs) {
    return {
      key: "yesterday",
      label: locale === "vi" ? "Hôm qua" : "Yesterday",
    };
  }
  if (ts >= startOfToday - 7 * dayMs) {
    return {
      key: "week",
      label: locale === "vi" ? "7 ngày qua" : "Previous 7 Days",
    };
  }
  return { key: "older", label: locale === "vi" ? "Cũ hơn" : "Older" };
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
  const groupedSessions = useMemo(() => {
    const unpinned = sessions.filter((s) => !s.isPinned);
    const groups: Array<{
      key: string;
      label: string;
      items: StandaloneSessionItem[];
    }> = [];
    const map = new Map<string, StandaloneSessionItem[]>();
    for (const s of unpinned) {
      const bucket = getDateBucket(s.updatedAt, locale);
      if (!map.has(bucket.key)) {
        map.set(bucket.key, []);
        groups.push({
          key: bucket.key,
          label: bucket.label,
          items: map.get(bucket.key)!,
        });
      }
      map.get(bucket.key)!.push(s);
    }
    return groups;
  }, [locale, sessions]);

  const sessionRow = (s: StandaloneSessionItem) => {
    const active = s.id === activeSessionId;
    const isRunning = runningSessionIds.includes(s.id);
    const isRenaming = renamingId === s.id;
    const menuOpen = menuSessionId === s.id;

    return (
      renderSessionRow({
        s, active, isRenaming, onSelectSession, renameDraft, setRenameDraft, onRenameSession,
        setRenamingId, isRunning, locale, menuOpen, menuRef, setMenuSessionId, onTogglePin,
        projects, onMoveToProject, onDeleteSession,
      })
    );
  };

  return (
    <aside
      className="flex h-full flex-col border-r"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Top: New Chat + Search + Scope */}
      <div className="p-3 space-y-2.5 shrink-0">
        <button
          type="button"
          onClick={onNewChat}
          className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <SquarePen className="h-4 w-4" />
          <span>{locale === "vi" ? "Cuộc trò chuyện mới" : "New Chat"}</span>
        </button>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={locale === "vi" ? "Tìm kiếm..." : "Search chats..."}
            className="w-full rounded-xl pl-8 pr-3 py-1.5 text-xs outline-none transition-colors"
            style={{
              backgroundColor: "var(--bg-primary)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <div
          className="grid grid-cols-2 gap-1 rounded-xl p-0.5 text-[11px]"
          style={{ backgroundColor: "var(--bg-primary)" }}
        >
          <button
            type="button"
            onClick={() => onScopeChange("standalone")}
            className="rounded-lg py-1 font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor:
                sidebarScope === "standalone"
                  ? "var(--bg-elevated)"
                  : "transparent",
              color:
                sidebarScope === "standalone"
                  ? "var(--text-primary)"
                  : "var(--text-muted)",
            }}
          >
            {locale === "vi" ? "Chat AI" : "AI Chats"}
          </button>
          <button
            type="button"
            onClick={() => onScopeChange("document")}
            className="rounded-lg py-1 font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor:
                sidebarScope === "document"
                  ? "var(--bg-elevated)"
                  : "transparent",
              color:
                sidebarScope === "document"
                  ? "var(--text-primary)"
                  : "var(--text-muted)",
            }}
          >
            {locale === "vi" ? "Từ tài liệu" : "From Docs"}
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto pw-chat-scroll px-2 pb-3 space-y-4">
        {sidebarScope === "standalone" && (
          <div className="space-y-1">
            <div className="flex items-center justify-between px-2.5">
              <span
                className="text-[10.5px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {locale === "vi" ? "Dự án" : "Projects"}
              </span>
              <button
                type="button"
                onClick={onOpenNewProject}
                className="p-1 rounded-lg hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
                style={{ color: "var(--text-muted)" }}
                title={locale === "vi" ? "Tạo dự án mới" : "New Project"}
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </div>

            {projects.length > 0 && (
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => onSelectProjectFilter(null)}
                  className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
                  style={{
                    backgroundColor:
                      activeProjectFilter === null
                        ? "var(--bg-elevated)"
                        : undefined,
                    color:
                      activeProjectFilter === null
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                  }}
                >
                  <span className="truncate font-medium">
                    {locale === "vi" ? "Tất cả hội thoại" : "All Chats"}
                  </span>
                </button>
                {projects.map((p) => {
                  const active = activeProjectFilter === p.id;
                  return (
                    <div
                      key={p.id}
                      onClick={() =>
                        onSelectProjectFilter(active ? null : p.id)
                      }
                      className="group flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : undefined,
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Folder
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: p.color || "var(--accent)" }}
                        />
                        <span className="truncate font-medium">{p.name}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10.5px] opacity-60">
                          {p.sessionCount ?? 0}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditProject(p);
                          }}
                          className="hidden group-hover:inline-flex p-0.5 cursor-pointer opacity-70 hover:opacity-100"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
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

      {/* Minimal Footer Actions */}
      <div
        className="border-t p-2 flex items-center gap-1 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={onOpenManageAssistants}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <Bot className="h-3.5 w-3.5" />
          <span>{locale === "vi" ? "Trợ lý AI" : "Assistants"}</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
          style={{ color: "var(--text-secondary)" }}
          title={locale === "vi" ? "Cài đặt Chat AI" : "AI Chat Settings"}
        >
          <Settings className="h-3.5 w-3.5" />
          <span>{locale === "vi" ? "Cài đặt" : "Settings"}</span>
        </button>
      </div>
    </aside>
  );
});
