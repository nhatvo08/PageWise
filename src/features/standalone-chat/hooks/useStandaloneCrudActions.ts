"use client";

import { exportAllChats } from "../export-chats";
import { useCallback } from "react";
import {
  clearAllSessionDrafts,
  clearChatDraft,
  clearChatDraftsForSessions,
  sessionDraftKey,
} from "@/features/chat";
import {
  cloneProviderApi,
  deleteProviderApi,
  emitAiSettingsUpdated,
  patchProviderRoleApi,
} from "@/features/settings";
import {
  bulkDeleteStandaloneSessionsApi,
  deleteAssistantApi,
  deleteProjectApi,
  deleteStandaloneSessionApi,
  patchStandaloneSessionApi,
  saveAssistantApi,
  saveProjectApi,
} from "../api";
import type {
  ChatAssistantItem,
  ChatProjectItem,
  StandaloneMessageItem,
  StandaloneSessionItem,
} from "../types";
import { downloadTextBlob } from "./standalone-chat-utils";

interface CrudActionsArgs {
  locale: "vi" | "en";
  sessions: StandaloneSessionItem[];
  activeSessionId: string | null;
  activeSession: StandaloneSessionItem | null;
  activeProjectFilter: string | null;
  selectedAssistantId: string;
  messages: StandaloneMessageItem[];
  setActiveProjectFilter: (id: string | null) => void;
  setSelectedAssistantId: (id: string) => void;
  setSelectedProviderId: (id: string) => void;
  refreshConfig: () => Promise<unknown>;
  refreshSessions: () => Promise<unknown>;
  startNewChat: () => void;
  showToast: (msg: string) => void;
}

function useSessionAndOrgActions({
  activeSessionId,
  activeSession,
  activeProjectFilter,
  selectedAssistantId,
  messages,
  setActiveProjectFilter,
  setSelectedAssistantId,
  refreshConfig,
  refreshSessions,
  startNewChat,
}: CrudActionsArgs) {
  const handleRenameSession = useCallback(
    async (sessionId: string, title: string) => {
      if (!title.trim()) return;
      await patchStandaloneSessionApi({ sessionId, title: title.trim() });
      await refreshSessions();
    },
    [refreshSessions]
  );

  const handleTogglePinSession = useCallback(
    async (sessionId: string, isPinned: boolean) => {
      await patchStandaloneSessionApi({ sessionId, isPinned });
      await refreshSessions();
    },
    [refreshSessions]
  );

  const handleMoveSessionToProject = useCallback(
    async (sessionId: string, projectId: string | null) => {
      await patchStandaloneSessionApi({ sessionId, projectId });
      await Promise.all([refreshSessions(), refreshConfig()]);
    },
    [refreshConfig, refreshSessions]
  );

  const handleDeleteSession = useCallback(
    async (sessionId: string) => {
      await deleteStandaloneSessionApi(sessionId);
      if (activeSessionId === sessionId) {
        startNewChat();
      }
      clearChatDraft(sessionDraftKey(sessionId));
      await Promise.all([refreshSessions(), refreshConfig()]);
    },
    [activeSessionId, refreshConfig, refreshSessions, startNewChat]
  );

  const handleSaveProject = useCallback(
    async (payload: Partial<ChatProjectItem> & { name: string }) => {
      await saveProjectApi(payload);
      await refreshConfig();
    },
    [refreshConfig]
  );

  const handleDeleteProject = useCallback(
    async (id: string) => {
      await deleteProjectApi(id);
      if (activeProjectFilter === id) setActiveProjectFilter(null);
      await Promise.all([refreshConfig(), refreshSessions()]);
    },
    [activeProjectFilter, refreshConfig, refreshSessions, setActiveProjectFilter]
  );

  const handleSaveAssistant = useCallback(
    async (payload: Partial<ChatAssistantItem> & { name: string }) => {
      const saved = await saveAssistantApi(payload);
      await refreshConfig();
      setSelectedAssistantId(saved.id);
    },
    [refreshConfig, setSelectedAssistantId]
  );

  const handleDeleteAssistant = useCallback(
    async (id: string) => {
      await deleteAssistantApi(id);
      if (selectedAssistantId === id) setSelectedAssistantId("general");
      await refreshConfig();
    },
    [refreshConfig, selectedAssistantId, setSelectedAssistantId]
  );

  const exportActiveSessionMarkdown = useCallback(() => {
    if (messages.length === 0) return;
    const title = activeSession?.title || "PageWise Chat";
    const lines = [
      `# ${title}`,
      "",
      ...messages.flatMap((m) => [
        `## ${m.role === "user" ? "User" : `Assistant${m.meta?.model ? ` (${m.meta.model})` : ""}`}`,
        "",
        m.content,
        "",
      ]),
    ];
    const slug =
      title
        .replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF_-]+/g, "-")
        .slice(0, 60) || "chat";
    downloadTextBlob(
      lines.join("\n"),
      "text/markdown;charset=utf-8",
      `${slug}.md`
    );
  }, [activeSession?.title, messages]);

  return {
    handleRenameSession,
    handleTogglePinSession,
    handleMoveSessionToProject,
    handleDeleteSession,
    handleSaveProject,
    handleDeleteProject,
    handleSaveAssistant,
    handleDeleteAssistant,
    exportActiveSessionMarkdown,
  };
}

function useProviderAndBulkActions({
  locale,
  sessions,
  activeSession,
  setSelectedProviderId,
  refreshConfig,
  refreshSessions,
  startNewChat,
  showToast,
}: CrudActionsArgs) {
  const handleDeleteProvider = useCallback(
    async (id: string) => {
      await deleteProviderApi(id);
      emitAiSettingsUpdated();
      await refreshConfig();
    },
    [refreshConfig]
  );

  const handleCloneProvider = useCallback(
    async (id: string) => {
      await cloneProviderApi(id);
      emitAiSettingsUpdated();
      await refreshConfig();
    },
    [refreshConfig]
  );

  const handleSetDefaultProvider = useCallback(
    async (id: string) => {
      await patchProviderRoleApi(id, { isDefaultChat: true });
      emitAiSettingsUpdated();
      await refreshConfig();
      setSelectedProviderId(id);
    },
    [refreshConfig, setSelectedProviderId]
  );

  const handleBulkDeleteSessions = useCallback(
    async (scope: "unpinned" | "all") => {
      const res = await bulkDeleteStandaloneSessionsApi(scope);
      if (scope === "all" || (activeSession && !activeSession.isPinned)) {
        startNewChat();
      }
      if (scope === "all") {
        clearAllSessionDrafts();
      } else {
        clearChatDraftsForSessions(
          sessions.filter((s) => !s.isPinned).map((s) => s.id)
        );
      }
      await Promise.all([refreshSessions(), refreshConfig()]);
      showToast(
        locale === "vi"
          ? `Đã xóa ${res.deletedCount} cuộc trò chuyện`
          : `Deleted ${res.deletedCount} conversation(s)`
      );
      return res;
    },
    [activeSession, locale, refreshConfig, refreshSessions, sessions, showToast, startNewChat]
  );

  const handleExportAllChats = useCallback(
    async (format: "json" | "md") => {
      const count = await exportAllChats(format);
      showToast(
        locale === "vi"
          ? `Đã xuất ${count} hội thoại (.${format})`
          : `Exported ${count} chat(s) (.${format})`
      );
    },
    [locale, showToast]
  );

  return {
    handleDeleteProvider,
    handleCloneProvider,
    handleSetDefaultProvider,
    handleBulkDeleteSessions,
    handleExportAllChats,
  };
}

export function useStandaloneCrudActions(args: CrudActionsArgs) {
  const sessionAndOrg = useSessionAndOrgActions(args);
  const providerAndBulk = useProviderAndBulkActions(args);

  return {
    ...sessionAndOrg,
    ...providerAndBulk,
  };
}
