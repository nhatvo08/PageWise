"use client";

import React, { useCallback, useRef } from "react";
import type { TutorMode } from "@/contracts";
import {
  applyStreamEvent,
  buildAccumulatorParts,
  consumeChatEventStream,
  createStreamAccumulator,
  type ChatCitation,
  type ChatRuntimeOptions,
  type WorkspaceUiAction,
} from "@/features/chat";
import {
  createCourseChatSessionApi,
  getCourseChatSessionApi,
  stopCourseChatRunsApi,
} from "../api";
import { followups } from "../course-commands";
import type {
  CourseChatMessage,
  CourseChatSessionSummary,
  CourseDetail,
  CrossDocCitation,
} from "../schemas";
import type { TurnOptions } from "./CourseChatComposer";

function toCrossDocCitations(list: ChatCitation[], course: CourseDetail): CrossDocCitation[] {
  const titleMap = new Map(course.documents.map((d) => [d.id, d.title]));
  return list
    .filter((c) => Boolean(c.documentId))
    .map((c, idx) => ({
      index: c.index ?? idx + 1,
      documentId: c.documentId!,
      documentTitle: c.documentTitle || titleMap.get(c.documentId!) || "Document",
      unitIndex: c.unitIndex,
      unitLabel: c.unitLabel,
      heading: c.heading || "",
      snippet: c.snippet,
    }));
}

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

export function useCourseSend({
  input,
  streaming,
  sendingRef,
  hasDocuments,
  selectedDocIds,
  setErrorMsg,
  locale,
  setInput,
  activeSessionIdRef,
  activeSessionId,
  course,
  mode,
  selectedProviderId,
  runtimeOptions,
  sessionLoadSeqRef,
  setActiveSessionId,
  setSessions,
  messages,
  setMessages,
  setStreaming,
  abortRef,
  scrollEndRef,
  refreshSessions,
  onCourseUiAction,
}: UseCourseSendArgs) {
  const courseRef = useRef(course);
  courseRef.current = course;
  const inputRef = useRef(input);
  inputRef.current = input;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const onCourseUiActionRef = useRef(onCourseUiAction);
  onCourseUiActionRef.current = onCourseUiAction;
  const refreshSessionsRef = useRef(refreshSessions);
  refreshSessionsRef.current = refreshSessions;

  const consumeResponseIntoMessage = useCallback(
    async (
      res: Response,
      tempAssistantId: string,
      sessionId: string,
      controller: AbortController,
      shouldRefreshStudio: boolean
    ) => {
      let headerCitations: CrossDocCitation[] = [];
      const rawHeader = res.headers.get("X-Pagewise-Citations");
      if (rawHeader) {
        try {
          headerCitations = JSON.parse(decodeURIComponent(rawHeader));
        } catch {
          headerCitations = [];
        }
      }

      const acc = createStreamAccumulator(
        tempAssistantId,
        headerCitations.map((c) => ({ ...c }))
      );

      let frame: number | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let publishedAt = -Infinity;
      let pending = false;

      const syncUi = () => {
        frame = undefined;
        if (!pending) return;
        pending = false;
        publishedAt = performance.now();
        const currentCitations =
          acc.citations.length > 0
            ? toCrossDocCitations(acc.citations, courseRef.current)
            : headerCitations;
        const parts = buildAccumulatorParts(acc);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId || m.id === acc.messageId
              ? {
                  ...m,
                  id: acc.messageId || m.id,
                  content: acc.content,
                  citations: currentCitations,
                  parts,
                  meta: acc.meta,
                }
              : m
          )
        );
        scrollEndRef.current?.scrollIntoView({ behavior: "auto" });
      };

      const requestFrame = () => {
        timer = undefined;
        if (!controller.signal.aborted) frame = requestAnimationFrame(syncUi);
      };

      const scheduleSync = () => {
        pending = true;
        if (frame !== undefined || timer !== undefined || typeof requestAnimationFrame !== "function") {
          return;
        }
        const len = acc.content.length + acc.reasoning.length;
        const interval = len > 8000 ? 125 : len > 1500 ? 75 : 32;
        const wait = interval - (performance.now() - publishedAt);
        if (wait <= 0) requestFrame();
        else timer = setTimeout(requestFrame, wait);
      };

      try {
        await consumeChatEventStream(
          res,
          (ev) => {
            applyStreamEvent(acc, ev, {
              onUiAction: (action) => onCourseUiActionRef.current?.(action),
            });
            scheduleSync();
          },
          controller.signal
        );
      } finally {
        if (timer !== undefined) clearTimeout(timer);
        if (frame !== undefined) cancelAnimationFrame(frame);
        if (pending && !controller.signal.aborted) syncUi();
      }

      if (acc.error) {
        setErrorMsg(acc.error);
      }

      const finalCitations =
        acc.citations.length > 0
          ? toCrossDocCitations(acc.citations, courseRef.current)
          : headerCitations;

      if (!acc.content.trim() && acc.timelineParts.length === 0) {
        setMessages((prev) =>
          prev.filter((m) => m.id !== tempAssistantId && m.id !== acc.messageId)
        );
        if (!acc.error) {
          setErrorMsg(
            locale === "vi"
              ? "AI không trả về nội dung (kiểm tra API key, quota hoặc model)."
              : "AI returned an empty response (check API key, quota, or model)."
          );
        }
        return;
      }

      // Sync persisted session detail (brings real IDs, siblingIds, and followups)
      const detail = await getCourseChatSessionApi(course.id, sessionId).catch(() => null);
      if (detail?.session) {
        setMessages(detail.session.messages);
      } else {
        const nextFollowups = followups(acc.content, finalCitations, locale);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId || m.id === acc.messageId
              ? {
                  ...m,
                  id: acc.messageId || m.id,
                  citations: finalCitations,
                  followups: nextFollowups,
                }
              : m
          )
        );
      }

      if (shouldRefreshStudio) {
        window.dispatchEvent(new Event("pw-studio"));
      }
      void refreshSessionsRef.current(false);
    },
    [course.id, locale, scrollEndRef, setErrorMsg, setMessages]
  );

  const sendMessage = useCallback(
    async (
      promptText?: string,
      opts?: TurnOptions & { regenerate?: boolean; editMessageId?: string }
    ) => {
      const scope = opts?.ids ?? selectedDocIds;
      const isRegen = Boolean(opts?.regenerate);
      const text = isRegen ? "regenerate" : (promptText ?? inputRef.current).trim();
      if (!text || streaming || sendingRef.current || !hasDocuments) return;
      if (scope.length === 0) {
        setErrorMsg(
          locale === "vi"
            ? "Hãy chọn ít nhất một tài liệu trong cột Nguồn trước khi hỏi AI."
            : "Select at least one source on the left before asking AI."
        );
        return;
      }

      sendingRef.current = true;
      if (!isRegen) setInput("");
      setErrorMsg(null);

      try {
        let sessionId = activeSessionIdRef.current ?? activeSessionId;
        if (!sessionId) {
          try {
            const created = await createCourseChatSessionApi(course.id, {
              title: locale === "vi" ? "Cuộc trò chuyện mới" : "New Chat",
              mode,
              selectedDocIds,
              providerId: selectedProviderId || null,
              settings: runtimeOptions,
            });
            sessionId = created.session.id;
            sessionLoadSeqRef.current += 1;
            activeSessionIdRef.current = sessionId;
            setActiveSessionId(sessionId);
            setSessions((prev) =>
              prev.some((s) => s.id === created.session.id)
                ? prev
                : [created.session, ...prev]
            );
          } catch (err) {
            setErrorMsg(
              err instanceof Error ? err.message : "Failed to start chat session"
            );
            return;
          }
        }

        const assistantId = `a_${Date.now() + 1}`;
        const curMessages = messagesRef.current;
        const historyPayload = curMessages.slice(-14).map((m) => ({
          role: m.role,
          content: m.content.slice(0, 8000),
        }));

        if (isRegen) {
          setMessages((prev) => {
            const trimmed =
              prev.length > 0 && prev[prev.length - 1].role === "assistant"
                ? prev.slice(0, -1)
                : prev;
            return [
              ...trimmed,
              { id: assistantId, role: "assistant", content: "", citations: [], parts: [] },
            ];
          });
        } else if (opts?.editMessageId) {
          const editIdx = curMessages.findIndex((m) => m.id === opts.editMessageId);
          const base = editIdx >= 0 ? curMessages.slice(0, editIdx) : curMessages;
          const userMsg: CourseChatMessage = {
            id: `u_${Date.now()}`,
            role: "user",
            content: text,
            imageDataUrl: opts?.imageDataUrl ?? null,
            mode,
          };
          setMessages([
            ...base,
            userMsg,
            { id: assistantId, role: "assistant", content: "", citations: [], parts: [] },
          ]);
        } else {
          const userMsg: CourseChatMessage = {
            id: `u_${Date.now()}`,
            role: "user",
            content: text,
            imageDataUrl: opts?.imageDataUrl ?? null,
            mode,
          };
          setMessages((prev) => [
            ...prev,
            userMsg,
            { id: assistantId, role: "assistant", content: "", citations: [], parts: [] },
          ]);
        }

        setStreaming(true);
        const controller = new AbortController();
        abortRef.current = controller;

        try {
          const endpoint = opts?.deep ? "deep-research" : "chat";
          const res = await fetch(
            `/api/courses/${encodeURIComponent(course.id)}/${endpoint}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                message: text,
                sessionId,
                history: historyPayload,
                documentIds: scope,
                mode,
                locale,
                providerId: selectedProviderId || undefined,
                streamFormat: "events",
                runtimeOptions,
                deepResearch: Boolean(opts?.deep),
                web: Boolean(opts?.web || runtimeOptions.webSearch),
                save: Boolean(opts?.save),
                imageDataUrl: opts?.imageDataUrl ?? undefined,
                regenerate: isRegen,
                editMessageId: opts?.editMessageId,
                backgroundRun: true,
              }),
            }
          );

          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.error || "Course AI request failed");
          }

          await consumeResponseIntoMessage(
            res,
            assistantId,
            sessionId,
            controller,
            Boolean(opts?.deep && opts?.save)
          );
        } catch (err) {
          const aborted = (err as Error).name === "AbortError";
          if (!aborted) {
            setErrorMsg(
              err instanceof Error ? err.message : "Failed to stream reply"
            );
          }
          setMessages((prev) =>
            prev.filter(
              (m) => m.id !== assistantId || Boolean(m.content.trim())
            )
          );
        }
      } finally {
        sendingRef.current = false;
        setStreaming(false);
        abortRef.current = null;
      }
    },
    [
      abortRef,
      activeSessionId,
      activeSessionIdRef,
      consumeResponseIntoMessage,
      course.id,
      hasDocuments,
      locale,
      mode,
      runtimeOptions,
      selectedDocIds,
      selectedProviderId,
      sendingRef,
      sessionLoadSeqRef,
      setActiveSessionId,
      setErrorMsg,
      setInput,
      setMessages,
      setSessions,
      setStreaming,
      streaming,
    ]
  );

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
    const sid = activeSessionIdRef.current ?? activeSessionId;
    if (sid) {
      void stopCourseChatRunsApi(course.id, sid).catch(() => {});
    }
  }, [abortRef, activeSessionId, activeSessionIdRef, course.id]);

  return { sendMessage, stopGeneration, consumeResponseIntoMessage };
}
