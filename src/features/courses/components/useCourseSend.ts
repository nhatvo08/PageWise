"use client";

import React, { useCallback, useRef } from "react";
import type { TutorMode } from "@/contracts";
import type { ChatRuntimeOptions, WorkspaceUiAction } from "@/features/chat";
import { translations } from "@/lib/i18n/translations";
import { getCourseChatSessionApi, stopCourseChatRunsApi } from "../api";
import type {
  CourseChatMessage,
  CourseChatSessionSummary,
  CourseDetail,
} from "../schemas";
import type { TurnOptions } from "./CourseChatComposer";
import {
  consumeCourseStreamResponse,
  executeCourseSendTurn,
} from "./useCourseSendHelpers";

interface UseCourseSendArgs {
  input: string;
  streaming: boolean;
  sendingRef: React.RefObject<boolean>;
  hasDocuments: boolean;
  selectedDocIds: string[];
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  locale: "vi" | "en";
  setInput: React.Dispatch<React.SetStateAction<string>>;
  activeSessionIdRef: React.RefObject<string | null>;
  activeSessionId: string | null;
  course: CourseDetail;
  mode: TutorMode;
  selectedProviderId: string;
  runtimeOptions: ChatRuntimeOptions;
  sessionLoadSeqRef: React.RefObject<number>;
  setActiveSessionId: React.Dispatch<React.SetStateAction<string | null>>;
  setSessions: React.Dispatch<React.SetStateAction<CourseChatSessionSummary[]>>;
  messages: CourseChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  setStreaming: React.Dispatch<React.SetStateAction<boolean>>;
  abortRef: React.RefObject<AbortController | null>;
  scrollEndRef: React.RefObject<HTMLDivElement | null>;
  refreshSessions: (selectFirst?: boolean) => Promise<void>;
  onCourseUiAction?: (action: WorkspaceUiAction) => void;
}

export function useCourseSend(args: UseCourseSendArgs) {
  const courseRef = useRef(args.course);
  courseRef.current = args.course;
  const inputRef = useRef(args.input);
  inputRef.current = args.input;
  const messagesRef = useRef(args.messages);
  messagesRef.current = args.messages;
  const onCourseUiActionRef = useRef(args.onCourseUiAction);
  onCourseUiActionRef.current = args.onCourseUiAction;
  const refreshSessionsRef = useRef(args.refreshSessions);
  refreshSessionsRef.current = args.refreshSessions;

  const consumeResponseIntoMessage = useCallback(
    async (
      res: Response,
      tempAssistantId: string,
      sessionId: string,
      controller: AbortController,
      shouldRefreshStudio: boolean
    ) =>
      consumeCourseStreamResponse({
        res,
        tempAssistantId,
        sessionId,
        courseId: args.course.id,
        locale: args.locale,
        controller,
        shouldRefreshStudio,
        courseRef,
        onCourseUiActionRef,
        refreshSessionsRef,
        setErrorMsg: args.setErrorMsg,
        setMessages: args.setMessages,
        scrollEndRef: args.scrollEndRef,
      }),
    [args.course.id, args.locale, args.scrollEndRef, args.setErrorMsg, args.setMessages]
  );

  const sendMessage = useCallback(
    (
      promptText?: string,
      turnOpts?: TurnOptions & { regenerate?: boolean; editMessageId?: string }
    ) =>
      executeCourseSendTurn({
        promptText,
        turnOpts,
        inputRef,
        streaming: args.streaming,
        sendingRef: args.sendingRef,
        hasDocuments: args.hasDocuments,
        selectedDocIds: args.selectedDocIds,
        setErrorMsg: args.setErrorMsg,
        locale: args.locale,
        setInput: args.setInput,
        activeSessionIdRef: args.activeSessionIdRef,
        activeSessionId: args.activeSessionId,
        courseId: args.course.id,
        mode: args.mode,
        selectedProviderId: args.selectedProviderId,
        runtimeOptions: args.runtimeOptions,
        sessionLoadSeqRef: args.sessionLoadSeqRef,
        setActiveSessionId: args.setActiveSessionId,
        setSessions: args.setSessions,
        messagesRef,
        setMessages: args.setMessages,
        setStreaming: args.setStreaming,
        abortRef: args.abortRef,
        consumeResponseIntoMessage,
      }),
    [args, consumeResponseIntoMessage]
  );

  const stopping = useRef(false);
  const stopGeneration = useCallback(async () => {
    const sid = args.activeSessionIdRef.current;
    if (!sid || stopping.current || !args.abortRef.current) return;
    stopping.current = true;
    args.abortRef.current.abort();
    const stop = new AbortController();
    args.abortRef.current = stop;
    try {
      await stopCourseChatRunsApi(args.course.id, sid);
      const detail = await getCourseChatSessionApi(args.course.id, sid);
      if (!stop.signal.aborted && args.activeSessionIdRef.current === sid) {
        args.setMessages(detail.session.messages);
      }
    } catch {
      if (!stop.signal.aborted) args.setErrorMsg(translations[args.locale].chatStopFailed);
    } finally {
      stopping.current = false;
      if (args.abortRef.current === stop) {
        args.abortRef.current = null;
        args.sendingRef.current = false;
        args.setStreaming(false);
      }
    }
  }, [args]);

  return { sendMessage, stopGeneration, consumeResponseIntoMessage };
}
