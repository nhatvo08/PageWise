"use client";

import { useMemo } from "react";
import { useEventCallback } from "@/shared/useEventCallback";
import type { TutorMode } from "@/contracts";
import type { ChatRuntimeOptions } from "@/features/chat";
import { updateCourseChatSessionApi } from "../api";
import { switchSessionBranch } from "./CourseChatPanelHelpers";
import type { CourseChatMessage, CrossDocCitation } from "../schemas";
import type { TurnOptions } from "./CourseChatComposer";

export function useCourseChatTurnActions(params: {
  courseId: string;
  courseTitle: string;
  activeSessionId: string | null;
  streaming: boolean;
  runtimeOptions: ChatRuntimeOptions;
  messages: CourseChatMessage[];
  setMode: React.Dispatch<React.SetStateAction<TutorMode>>;
  setSelectedProviderId: React.Dispatch<React.SetStateAction<string>>;
  setRuntimeOptions: React.Dispatch<React.SetStateAction<ChatRuntimeOptions>>;
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  setPinnedIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  onPinToStudio: (payload: {
    title: string;
    contentMarkdown: string;
    citations: CrossDocCitation[];
  }) => Promise<void>;
  sendMessage: (
    override?: string,
    options?: TurnOptions & { regenerate?: boolean; editMessageId?: string }
  ) => Promise<void>;
}) {
  const {
    courseId, courseTitle, activeSessionId, streaming, runtimeOptions, messages,
    setMode, setSelectedProviderId, setRuntimeOptions, setMessages, setErrorMsg,
    setPinnedIds, onPinToStudio, sendMessage,
  } = params;

  const handleModeChange = (nextMode: TutorMode) => {
    setMode(nextMode);
    if (activeSessionId) void updateCourseChatSessionApi(courseId, activeSessionId, { mode: nextMode }).catch(() => {});
  };

  const handleChangeProvider = (providerId: string) => {
    setSelectedProviderId(providerId);
    if (activeSessionId) void updateCourseChatSessionApi(courseId, activeSessionId, { providerId: providerId || null }).catch(() => {});
  };

  const handleChangeRuntime = (patch: Partial<ChatRuntimeOptions>) => {
    setRuntimeOptions((prev) => {
      const next = { ...prev, ...patch };
      if (activeSessionId) void updateCourseChatSessionApi(courseId, activeSessionId, { settings: next }).catch(() => {});
      return next;
    });
  };

  const handleSwitchBranch = useEventCallback((targetMessageId: string) => {
    if (!activeSessionId || streaming) return;
    void switchSessionBranch({ courseId, sessionId: activeSessionId, targetMessageId, setMessages, setErrorMsg });
  });

  const handlePinMessage = useEventCallback(async (msg: CourseChatMessage, msgIdx: number) => {
    const prevUser = msgIdx > 0 && messages[msgIdx - 1]?.role === "user" ? messages[msgIdx - 1].content : "";
    try {
      await onPinToStudio({ title: prevUser ? prevUser.slice(0, 72) : `${courseTitle} Note`, contentMarkdown: msg.content, citations: msg.citations ?? [] });
      setPinnedIds((prev) => new Set(prev).add(msg.id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to pin note to Studio");
    }
  });

  const handleRegenerate = useEventCallback(() => {
    void sendMessage(undefined, { deep: false, web: Boolean(runtimeOptions.webSearch), save: false, regenerate: true });
  });

  const handleEditMessage = useEventCallback((messageId: string, newContent: string) => {
    void sendMessage(newContent, { deep: false, web: Boolean(runtimeOptions.webSearch), save: false, editMessageId: messageId });
  });

  const handleSwitchBranchStable = useEventCallback((id: string) => {
    void handleSwitchBranch(id);
  });

  const latestContextBudget = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const b = messages[i].meta?.contextBudget;
      if (b) return b;
    }
    return undefined;
  }, [messages]);

  return {
    handleModeChange,
    handleChangeProvider,
    handleChangeRuntime,
    handlePinMessage,
    handleRegenerate,
    handleEditMessage,
    handleSwitchBranchStable,
    latestContextBudget,
  };
}
