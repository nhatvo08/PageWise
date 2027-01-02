"use client";

import type React from "react";
import type { TutorMode } from "@/contracts";
import {
  consumeChatReply,
  type ChatCitation,
  type ChatRuntimeOptions,
  type WorkspaceUiAction,
} from "@/features/chat";
import { createCourseChatSessionApi, getCourseChatSessionApi } from "../api";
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

function parseCitationsHeader(res: Response): CrossDocCitation[] {
  const rawHeader = res.headers.get("X-Pagewise-Citations");
  if (!rawHeader) return [];
  try {
    return JSON.parse(decodeURIComponent(rawHeader));
  } catch {
    return [];
  }
}

export async function consumeCourseStreamResponse(opts: {
  res: Response;
  tempAssistantId: string;
  sessionId: string;
  courseId: string;
  locale: "vi" | "en";
  controller: AbortController;
  shouldRefreshStudio: boolean;
  courseRef: React.RefObject<CourseDetail>;
  onCourseUiActionRef: React.RefObject<((action: WorkspaceUiAction) => void) | undefined>;
  refreshSessionsRef: React.RefObject<(selectFirst?: boolean) => Promise<void>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  scrollEndRef: React.RefObject<HTMLDivElement | null>;
}): Promise<void> {
  const {
    res,
    tempAssistantId,
    sessionId,
    courseId,
    locale,
    controller,
    shouldRefreshStudio,
    courseRef,
    onCourseUiActionRef,
    refreshSessionsRef,
    setErrorMsg,
    setMessages,
    scrollEndRef,
  } = opts;

  const headerCitations = parseCitationsHeader(res);
  let assistantId = tempAssistantId;
  let finalCitations = headerCitations;
  const reply = await consumeChatReply(res, {
    initialId: tempAssistantId,
    initialCitations: headerCitations,
    locale,
    signal: controller.signal,
    onUiAction: (action) => onCourseUiActionRef.current?.(action),
    onUpdate(snapshot) {
      const previousId = assistantId;
      assistantId = snapshot.id;
      const citations = toCrossDocCitations(snapshot.citations, courseRef.current);
      finalCitations = citations;
      setMessages((prev) => prev.map((m) =>
        m.id === previousId ? { ...m, ...snapshot, citations } : m
      ));
      scrollEndRef.current?.scrollIntoView({ behavior: "auto" });
    },
  });
  if (controller.signal.aborted) return;
  if (reply.error) setErrorMsg(reply.error);
  const detail = await getCourseChatSessionApi(courseId, sessionId).catch(() => null);
  if (controller.signal.aborted) return;
  if (detail?.session && (!reply.visible || detail.session.messages.some(m => m.id === reply.messageId))) {
    setMessages(detail.session.messages);
  } else if (reply.visible) {
    const nextFollowups = followups(reply.content, finalCitations, locale);
    setMessages((prev) => prev.map((m) =>
      m.id === reply.messageId ? { ...m, followups: nextFollowups } : m
    ));
  } else {
    setMessages((prev) => prev.filter((m) => m.id !== reply.messageId));
  }

  if (shouldRefreshStudio && !reply.error) window.dispatchEvent(new Event("pw-studio"));
  void refreshSessionsRef.current(false);
}

async function ensureCourseSession(opts: {
  courseId: string;
  locale: "vi" | "en";
  mode: TutorMode;
  selectedDocIds: string[];
  selectedProviderId: string;
  runtimeOptions: ChatRuntimeOptions;
  activeSessionId: string | null;
  activeSessionIdRef: React.RefObject<string | null>;
  sessionLoadSeqRef: React.RefObject<number>;
  setActiveSessionId: React.Dispatch<React.SetStateAction<string | null>>;
  setSessions: React.Dispatch<React.SetStateAction<CourseChatSessionSummary[]>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
}): Promise<string | null> {
  const existing = opts.activeSessionIdRef.current ?? opts.activeSessionId;
  if (existing) return existing;
  const seq = opts.sessionLoadSeqRef.current;
  try {
    const created = await createCourseChatSessionApi(opts.courseId, {
      title: opts.locale === "vi" ? "Cuộc trò chuyện mới" : "New Chat",
      mode: opts.mode,
      selectedDocIds: opts.selectedDocIds,
      providerId: opts.selectedProviderId || null,
      settings: opts.runtimeOptions,
    });
    if (seq !== opts.sessionLoadSeqRef.current) return null;
    const sessionId = created.session.id;
    opts.sessionLoadSeqRef.current += 1;
    opts.activeSessionIdRef.current = sessionId;
    opts.setActiveSessionId(sessionId);
    opts.setSessions((prev) =>
      prev.some((s) => s.id === sessionId) ? prev : [created.session, ...prev]
    );
    return sessionId;
  } catch (err) {
    if (seq === opts.sessionLoadSeqRef.current) opts.setErrorMsg(err instanceof Error ? err.message : "Failed to start chat session");
    return null;
  }
}

function applyOptimisticCourseTurn(opts: {
  curMessages: CourseChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  assistantId: string;
  text: string;
  mode: TutorMode;
  isRegen: boolean;
  editMessageId?: string;
  imageDataUrl?: string | null;
}) {
  const { curMessages, setMessages, assistantId, text, mode, isRegen, editMessageId, imageDataUrl } = opts;
  const assistantShell: CourseChatMessage = {
    id: assistantId,
    role: "assistant",
    content: "",
    citations: [],
    parts: [],
  };
  if (isRegen) {
    setMessages((prev) => {
      const trimmed = prev.length > 0 && prev[prev.length - 1].role === "assistant" ? prev.slice(0, -1) : prev;
      return [...trimmed, assistantShell];
    });
    return;
  }
  const userMsg: CourseChatMessage = {
    id: `u_${Date.now()}`,
    role: "user",
    content: text,
    imageDataUrl: imageDataUrl ?? null,
    mode,
  };
  if (editMessageId) {
    const editIdx = curMessages.findIndex((m) => m.id === editMessageId);
    const base = editIdx >= 0 ? curMessages.slice(0, editIdx) : curMessages;
    setMessages([...base, userMsg, assistantShell]);
    return;
  }
  setMessages((prev) => [...prev, userMsg, assistantShell]);
}

async function postCourseChatTurn(opts: {
  courseId: string;
  text: string;
  sessionId: string;
  history: Array<{ role: string; content: string }>;
  scope: string[];
  mode: TutorMode;
  locale: "vi" | "en";
  selectedProviderId: string;
  runtimeOptions: ChatRuntimeOptions;
  isRegen: boolean;
  turnOpts?: TurnOptions & { regenerate?: boolean; editMessageId?: string };
  signal: AbortSignal;
}): Promise<Response> {
  const { turnOpts, runtimeOptions } = opts;
  const endpoint = turnOpts?.deep ? "deep-research" : "chat";
  const res = await fetch(`/api/courses/${encodeURIComponent(opts.courseId)}/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: opts.signal,
    body: JSON.stringify({
      message: opts.text,
      sessionId: opts.sessionId,
      history: opts.history,
      documentIds: opts.scope,
      mode: opts.mode,
      locale: opts.locale,
      providerId: opts.selectedProviderId || undefined,
      streamFormat: "events",
      runtimeOptions,
      deepResearch: Boolean(turnOpts?.deep),
      web: Boolean(turnOpts?.web || runtimeOptions.webSearch),
      save: Boolean(turnOpts?.save),
      imageDataUrl: turnOpts?.imageDataUrl ?? undefined,
      regenerate: opts.isRegen,
      editMessageId: turnOpts?.editMessageId,
      backgroundRun: true,
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Course AI request failed");
  }
  return res;
}

export interface ExecuteCourseSendParams {
  promptText?: string;
  turnOpts?: TurnOptions & { regenerate?: boolean; editMessageId?: string };
  inputRef: React.RefObject<string>;
  streaming: boolean;
  sendingRef: React.RefObject<boolean>;
  hasDocuments: boolean;
  selectedDocIds: string[];
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  locale: "vi" | "en";
  setInput: React.Dispatch<React.SetStateAction<string>>;
  activeSessionIdRef: React.RefObject<string | null>;
  activeSessionId: string | null;
  courseId: string;
  mode: TutorMode;
  selectedProviderId: string;
  runtimeOptions: ChatRuntimeOptions;
  sessionLoadSeqRef: React.RefObject<number>;
  setActiveSessionId: React.Dispatch<React.SetStateAction<string | null>>;
  setSessions: React.Dispatch<React.SetStateAction<CourseChatSessionSummary[]>>;
  messagesRef: React.RefObject<CourseChatMessage[]>;
  setMessages: React.Dispatch<React.SetStateAction<CourseChatMessage[]>>;
  setStreaming: React.Dispatch<React.SetStateAction<boolean>>;
  abortRef: React.RefObject<AbortController | null>;
  consumeResponseIntoMessage: (
    res: Response,
    tempAssistantId: string,
    sessionId: string,
    controller: AbortController,
    shouldRefreshStudio: boolean
  ) => Promise<void>;
}

export async function executeCourseSendTurn(p: ExecuteCourseSendParams): Promise<void> {
  const { turnOpts, promptText } = p;
  const scope = turnOpts?.ids ?? p.selectedDocIds;
  const isRegen = Boolean(turnOpts?.regenerate);
  const text = isRegen ? "regenerate" : (promptText ?? p.inputRef.current).trim();
  if (!text || p.streaming || p.sendingRef.current || p.abortRef.current || !p.hasDocuments) return;
  if (scope.length === 0) {
    p.setErrorMsg(
      p.locale === "vi"
        ? "Hãy chọn ít nhất một tài liệu trong cột Nguồn trước khi hỏi AI."
        : "Select at least one source on the left before asking AI."
    );
    return;
  }

  p.sendingRef.current = true;
  const usesDraft = !isRegen && !turnOpts?.preserveDraft && !turnOpts?.editMessageId;
  const draft = p.inputRef.current;
  const controller = new AbortController();
  p.abortRef.current = controller;
  p.setErrorMsg(null);

  try {
    const sessionId = await ensureCourseSession({
      courseId: p.courseId,
      locale: p.locale,
      mode: p.mode,
      selectedDocIds: p.selectedDocIds,
      selectedProviderId: p.selectedProviderId,
      runtimeOptions: p.runtimeOptions,
      activeSessionId: p.activeSessionId,
      activeSessionIdRef: p.activeSessionIdRef,
      sessionLoadSeqRef: p.sessionLoadSeqRef,
      setActiveSessionId: p.setActiveSessionId,
      setSessions: p.setSessions,
      setErrorMsg: p.setErrorMsg,
    });
    if (!sessionId || controller.signal.aborted || p.activeSessionIdRef.current !== sessionId) return;
    if (turnOpts?.claimQueueItem && !turnOpts.claimQueueItem()) return;
    if (usesDraft && draft.trim() === text) p.setInput((prev) => prev === draft ? "" : prev);

    const assistantId = `a_${Date.now() + 1}`;
    const curMessages = p.messagesRef.current;
    const historyPayload = curMessages.slice(-14).map((m) => ({
      role: m.role,
      content: m.content.slice(0, 8000),
    }));

    applyOptimisticCourseTurn({
      curMessages,
      setMessages: p.setMessages,
      assistantId,
      text,
      mode: p.mode,
      isRegen,
      editMessageId: turnOpts?.editMessageId,
      imageDataUrl: turnOpts?.imageDataUrl,
    });

    p.setStreaming(true);
    let accepted = false;

    try {
      const res = await postCourseChatTurn({
        courseId: p.courseId,
        text,
        sessionId,
        history: historyPayload,
        scope,
        mode: p.mode,
        locale: p.locale,
        selectedProviderId: p.selectedProviderId,
        runtimeOptions: p.runtimeOptions,
        isRegen,
        turnOpts,
        signal: controller.signal,
      });
      accepted = true;
      await p.consumeResponseIntoMessage(
        res,
        assistantId,
        sessionId,
        controller,
        Boolean(turnOpts?.deep && turnOpts?.save)
      );
    } catch (err) {
      if (controller.signal.aborted || p.activeSessionIdRef.current !== sessionId) return;
      if (!accepted) {
        p.setMessages(curMessages);
        if (usesDraft || turnOpts?.claimQueueItem) p.setInput((prev) => prev || text);
      }
      if ((err as Error).name !== "AbortError") {
        p.setErrorMsg(err instanceof Error ? err.message : "Failed to stream reply");
      }
      p.setMessages((prev) =>
        prev.filter((m) => m.id !== assistantId || Boolean(m.content.trim()))
      );
    }
  } finally {
    if (p.abortRef.current === controller) {
      p.sendingRef.current = false;
      p.setStreaming(false);
      p.abortRef.current = null;
    }
  }
}
