"use client";

import React, { useCallback } from "react";
import type { TutorMode } from "@/contracts";
import {followups} from "../course-commands";
import {useApp} from "@/components/providers/AppProvider";
import type {TurnOptions} from "./CourseChatComposer";
import { getCourseChatSessionApi,createCourseChatSessionApi } from "../api";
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
  const {t}=useApp();
  const sendMessage = useCallback(
    async (promptText?: string,opts?:TurnOptions) => {
      const scope=opts?.ids??selectedDocIds;
      const text = (promptText ?? input).trim();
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
          content: m.content.slice(0,6000),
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
            `/api/courses/${encodeURIComponent(course.id)}/${opts?.deep?"deep-research":"chat"}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                message: text,
                sessionId,
                history: historyPayload,
                documentIds:scope,web:opts?.web,save:opts?.save,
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
          let acc = "",buffer="";
          let next:string[]=[];
          const steps=t("nbSteps").split("|");

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const delta=decoder.decode(value,{stream:true});
            if(opts?.deep){
              buffer+=delta;
              const frames=buffer.split("\n\n");buffer=frames.pop()||"";
              for(const frame of frames){
                const event=JSON.parse(frame.slice(6));
                if(event.error)throw Error(event.error);
                if(event.step)acc=event.step+"/4 · "+steps[event.step-1]+"…";
                if(event.content){acc=event.content;citations=event.citations;next=event.followups}
              }
            }else acc+=delta;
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

          if(sessionId&&!opts?.deep){
            const res=await getCourseChatSessionApi(course.id,sessionId).catch(()=>null);
            const last=res?.session.messages.at(-1);
            if(last?.role==="assistant"&&last.content===acc){citations=last.citations||citations;next=last.followups||[]}
          }
          if(!next.length)next=followups(acc,citations,locale);
          setMessages(prev=>prev.map(m=>m.id===assistantId?{...m,citations,followups:next}:m));
          if(opts?.deep&&opts.save)window.dispatchEvent(new Event("pw-studio"));
          void refreshSessions(false);
        } catch (err) {
          const aborted = (err as Error).name === "AbortError";
          if (!aborted) {
            setErrorMsg(
              err instanceof Error ? err.message : "Failed to stream reply"
            );
          }
          setMessages((prev) =>
            prev.filter((m) => m.id !== assistantId || (!opts?.deep&&Boolean(m.content.trim())))
          );
        }
      } finally {
        sendingRef.current = false;
        setStreaming(false);
        abortRef.current = null;
      }
    },
    [
      t,abortRef, activeSessionId, activeSessionIdRef, course.id, hasDocuments, input, locale,
      messages, mode, refreshSessions, scrollEndRef, selectedDocIds, sendingRef,
      sessionLoadSeqRef, setActiveSessionId, setErrorMsg, setInput, setMessages, setSessions,
      setStreaming, streaming,
    ]
  );

  return { sendMessage };
}
