"use client";

import { useCallback } from "react";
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
  fetchStandaloneChatDataApi,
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

export function useStandaloneCrudActions(args: {
  locale: "vi" | "en";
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
}) {
  const {
    locale,
    activeSessionId,
    activeSession,
    activeProjectFilter,
    selectedAssistantId,
    messages,
    setActiveProjectFilter,
    setSelectedAssistantId,
    setSelectedProviderId,
    refreshConfig,
    refreshSessions,
    startNewChat,
    showToast,
  } = args;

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
      await Promise.all([refreshSessions(), refreshConfig()]);
      showToast(
        locale === "vi"
          ? `Đã xóa ${res.deletedCount} cuộc trò chuyện`
          : `Deleted ${res.deletedCount} conversation(s)`
      );
      return res;
    },
    [activeSession, locale, refreshConfig, refreshSessions, showToast, startNewChat]
  );

  const handleExportAllChats = useCallback(
    async (format: "json" | "md") => {
      const data = await fetchStandaloneChatDataApi(true);
      const list = data.sessions ?? [];
      const stamp = new Date().toISOString().slice(0, 10);
      if (format === "json") {
        downloadTextBlob(
          JSON.stringify(data, null, 2),
          "application/json;charset=utf-8",
          `pagewise-chats-${stamp}.json`
        );
      } else {
        const md = list
          .map((s) => {
            const header = `# ${s.title}\n\n_${new Date(s.updatedAt).toLocaleString()}_\n`;
            const body = s.messages
              .map(
                (m) =>
                  `### ${m.role === "user" ? "User" : "Assistant"}\n\n${m.content}`
              )
              .join("\n\n");
            return `${header}\n${body}`;
          })
          .join("\n\n---\n\n");
        downloadTextBlob(
          md || "# PageWise Chats\n",
          "text/markdown;charset=utf-8",
          `pagewise-chats-${stamp}.md`
        );
      }
      showToast(
        locale === "vi"
          ? `Đã xuất ${list.length} hội thoại (.${format})`
          : `Exported ${list.length} chat(s) (.${format})`
      );
    },
    [locale, showToast]
  );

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
    handleDeleteProvider,
    handleCloneProvider,
    handleSetDefaultProvider,
    handleBulkDeleteSessions,
    handleExportAllChats,
  };
}
