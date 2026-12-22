"use client";

import React, { useCallback } from "react";
import type { TutorMode } from "@/contracts";
import { createCourseChatSessionApi } from "../api";
import type {
  CourseChatMessage, CourseChatSessionSummary, CourseDetail, CrossDocCitation,
} from "../schemas";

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
  sessionLoadSeqRef: React.RefObject<number>;
  setActiveSessionId: React.Dispatch<React.SetStateAction<string | null>>;
  setSessions: React.Dispatch<React.SetStateAction<CourseChatSessionSummary[]>>;
  messages: CourseChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  setStreaming: React.Dispatch<React.SetStateAction<boolean>>;
  abortRef: React.RefObject<AbortController | null>;
  scrollEndRef: React.RefObject<HTMLDivElement | null>;
  refreshSessions: (selectFirst?: boolean) => Promise<void>;
}

export function useCourseSend({
  input, streaming, sendingRef, hasDocuments, selectedDocIds, setErrorMsg, locale, setInput,
  activeSessionIdRef, activeSessionId, course, mode, sessionLoadSeqRef, setActiveSessionId,
  setSessions, messages, setMessages, setStreaming, abortRef, scrollEndRef, refreshSessions,
}: UseCourseSendArgs) {
  const sendMessage = useCallback(
    async (promptText?: string) => {
      const text = (promptText ?? input).trim();
      if (!text || streaming || sendingRef.current || !hasDocuments) return;
      if (selectedDocIds.length === 0) {
        setErrorMsg(
          locale === "vi"
            ? "Hãy chọn ít nhất một tài liệu trong cột Nguồn trước khi hỏi AI."
            : "Select at least one source on the left before asking AI."
        );
        return;
      }

      sendingRef.current = true;
      setInput("");
      setErrorMsg(null);

      try {
        let sessionId = activeSessionIdRef.current ?? activeSessionId;
        if (!sessionId) {
          try {
            const created = await createCourseChatSessionApi(course.id, {
              title: locale === "vi" ? "Cuộc trò chuyện mới" : "New Chat",
              mode,
              selectedDocIds,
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
              err instanceof Error
                ? err.message
                : "Failed to start chat session"
            );
            return;
          }
        }

        const userMsg: CourseChatMessage = {
          id: `u_${Date.now()}`,
          role: "user",
          content: text,
          mode,
        };
        const assistantId = `a_${Date.now() + 1}`;
        const historyPayload = messages.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        }));

        setMessages((prev) => [
          ...prev,
          userMsg,
          { id: assistantId, role: "assistant", content: "", citations: [] },
        ]);
        setStreaming(true);

        const controller = new AbortController();
        abortRef.current = controller;

        try {
          const res = await fetch(
            `/api/courses/${encodeURIComponent(course.id)}/chat`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                message: text,
                sessionId,
                history: historyPayload,
                documentIds: selectedDocIds,
                mode,
                locale,
              }),
            }
          );

          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.error || "Cross-document chat failed");
          }

          let citations: CrossDocCitation[] = [];
          const rawHeader = res.headers.get("X-Pagewise-Citations");
          if (rawHeader) {
            try {
              citations = JSON.parse(decodeURIComponent(rawHeader));
            } catch {
              citations = [];
            }
          }

          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, citations } : m))
          );

          const reader = res.body?.getReader();
          if (!reader) {
            setMessages((prev) => prev.filter((m) => m.id !== assistantId));
            setErrorMsg(
              locale === "vi"
                ? "AI không trả về nội dung (kiểm tra API key, quota hoặc model)."
                : "AI returned an empty response (check API key, quota, or model)."
            );
            return;
          }
          const decoder = new TextDecoder();
          let acc = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            acc += decoder.decode(value, { stream: true });
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: acc } : m
              )
            );
            scrollEndRef.current?.scrollIntoView({ behavior: "auto" });
          }

          if (!acc.trim()) {
            setMessages((prev) => prev.filter((m) => m.id !== assistantId));
            setErrorMsg(
              locale === "vi"
                ? "AI không trả về nội dung (kiểm tra API key, quota hoặc model)."
                : "AI returned an empty response (check API key, quota, or model)."
            );
            return;
          }

          void refreshSessions(false);
        } catch (err) {
          const aborted = (err as Error).name === "AbortError";
          if (!aborted) {
            setErrorMsg(
              err instanceof Error ? err.message : "Failed to stream reply"
            );
          }
          setMessages((prev) =>
            prev.filter((m) => m.id !== assistantId || Boolean(m.content.trim()))
          );
        }
      } finally {
        sendingRef.current = false;
        setStreaming(false);
        abortRef.current = null;
      }
    },
    [
      abortRef, activeSessionId, activeSessionIdRef, course.id, hasDocuments, input, locale,
      messages, mode, refreshSessions, scrollEndRef, selectedDocIds, sendingRef,
      sessionLoadSeqRef, setActiveSessionId, setErrorMsg, setInput, setMessages, setSessions,
      setStreaming, streaming,
    ]
  );

  return { sendMessage };
}
