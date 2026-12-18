"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Send,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TutorMode } from "@/contracts";
import {
  createCourseChatSessionApi,
  deleteCourseChatSessionApi,
  getCourseChatSessionApi,
  listCourseChatSessionsApi,
  updateCourseChatSessionApi,
} from "../api";
import type {
  CourseChatMessage,
  CourseChatSessionSummary,
  CourseDetail,
  CourseOverview,
  CrossDocCitation,
} from "../schemas";
import { CourseCitationMarkdown } from "./CourseCitationMarkdown";
import { NotebookOverviewCard } from "./NotebookOverviewCard";

interface CourseChatPanelProps {
  course: CourseDetail;
  selectedDocIds: string[];
  active?: boolean;
  pendingPrompt?: { id: number; text: string } | null;
  onPendingPromptConsumed?: () => void;
  onOverviewUpdated: (overview: CourseOverview) => void;
  onInspectCitation: (citation: CrossDocCitation) => void;
  onPinToStudio: (payload: {
    title: string;
    contentMarkdown: string;
    citations: CrossDocCitation[];
  }) => Promise<void>;
}

export function CourseChatPanel({
  course,
  selectedDocIds,
  active = true,
  pendingPrompt,
  onPendingPromptConsumed,
  onOverviewUpdated,
  onInspectCitation,
  onPinToStudio,
}: CourseChatPanelProps) {
  const { locale, t } = useApp();
  const [sessions, setSessions] = useState<CourseChatSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [messages, setMessages] = useState<CourseChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<TutorMode>("standard");
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set());
  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const sendingRef = useRef(false);
  const activeSessionIdRef = useRef<string | null>(null);
  const sessionLoadSeqRef = useRef(0);

  const hasDocuments = course.documents.length > 0;

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    []
  );

  useEffect(() => {
    if (!active) abortRef.current?.abort();
  }, [active]);

  const loadSessionDetail = useCallback(
    async (sessionId: string) => {
      const seq = ++sessionLoadSeqRef.current;
      try {
        const res = await getCourseChatSessionApi(course.id, sessionId);
        if (seq !== sessionLoadSeqRef.current) return;
        activeSessionIdRef.current = res.session.id;
        setActiveSessionId(res.session.id);
        setMode(res.session.mode);
        setMessages(res.session.messages);
      } catch (err) {
        if (seq !== sessionLoadSeqRef.current) return;
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load chat session"
        );
      }
    },
    [course.id]
  );

  const refreshSessions = useCallback(
    async (selectFirst = false) => {
      try {
        const res = await listCourseChatSessionsApi(course.id);
        setSessions(res.sessions);
        if (
          selectFirst &&
          res.sessions.length > 0 &&
          !activeSessionIdRef.current
        ) {
          await loadSessionDetail(res.sessions[0].id);
        }
      } catch {
        // Non-fatal on initial load
      } finally {
        setLoadingSessions(false);
      }
    },
    [course.id, loadSessionDetail]
  );

  useEffect(() => {
    sessionLoadSeqRef.current += 1;
    activeSessionIdRef.current = null;
    setLoadingSessions(true);
    setMessages([]);
    setActiveSessionId(null);
    void refreshSessions(true);
  }, [refreshSessions]);

  const handleNewChat = async () => {
    if (streaming || sendingRef.current) return;
    setErrorMsg(null);
    try {
      const res = await createCourseChatSessionApi(course.id, {
        title: locale === "vi" ? "Cuộc trò chuyện mới" : "New Chat",
        mode,
        selectedDocIds,
      });
      sessionLoadSeqRef.current += 1;
      activeSessionIdRef.current = res.session.id;
      setActiveSessionId(res.session.id);
      setMessages([]);
      setSessions((prev) =>
        prev.some((s) => s.id === res.session.id) ? prev : [res.session, ...prev]
      );
      await refreshSessions(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to create chat session"
      );
    }
  };

  const handleDeleteSession = async () => {
    if (!activeSessionId || streaming || sendingRef.current) return;
    try {
      await deleteCourseChatSessionApi(course.id, activeSessionId);
      const next = sessions.filter((s) => s.id !== activeSessionId);
      setSessions(next);
      if (next.length > 0) {
        await loadSessionDetail(next[0].id);
      } else {
        sessionLoadSeqRef.current += 1;
        activeSessionIdRef.current = null;
        setActiveSessionId(null);
        setMessages([]);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to delete session"
      );
    }
  };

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
      activeSessionId,
      course.id,
      hasDocuments,
      input,
      locale,
      messages,
      mode,
      refreshSessions,
      selectedDocIds,
      streaming,
    ]
  );

  // Allow external panels (Sources / Mastery / Mindmap / Audio) to trigger a Chat prompt
  const consumedPromptIdRef = useRef<number>(0);
  useEffect(() => {
    if (
      pendingPrompt &&
      pendingPrompt.id !== consumedPromptIdRef.current &&
      !loadingSessions &&
      !streaming &&
      !sendingRef.current
    ) {
      consumedPromptIdRef.current = pendingPrompt.id;
      onPendingPromptConsumed?.();
      void sendMessage(pendingPrompt.text);
    }
  }, [
    pendingPrompt,
    loadingSessions,
    streaming,
    onPendingPromptConsumed,
    sendMessage,
  ]);

  const handleModeChange = (nextMode: TutorMode) => {
    setMode(nextMode);
    if (activeSessionId) {
      void updateCourseChatSessionApi(course.id, activeSessionId, {
        mode: nextMode,
      }).catch(() => {});
    }
  };

  const handlePinMessage = async (msg: CourseChatMessage, msgIdx: number) => {
    const prevUser =
      msgIdx > 0 && messages[msgIdx - 1]?.role === "user"
        ? messages[msgIdx - 1].content
        : "";
    const fallbackTitle = prevUser
      ? prevUser.slice(0, 72)
      : `${course.title} Note`;

    try {
      await onPinToStudio({
        title: fallbackTitle,
        contentMarkdown: msg.content,
        citations: msg.citations ?? [],
      });
      setPinnedIds((prev) => new Set(prev).add(msg.id));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to pin note to Studio"
      );
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Top Session & Mode Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5 text-xs"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          {sessions.length > 0 ? (
            <select
              value={activeSessionId || ""}
              disabled={streaming}
              onChange={(e) => {
                if (e.target.value) void loadSessionDetail(e.target.value);
              }}
              aria-label={t("nbChatSessions")}
              className="max-w-[180px] sm:max-w-[220px] truncate rounded-lg border px-2 py-1 text-xs font-semibold outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({s.messageCount})
                </option>
              ))}
            </select>
          ) : (
            <span className="font-bold">{t("nbChat")}</span>
          )}

          <button
            type="button"
            disabled={streaming}
            onClick={() => void handleNewChat()}
            title={t("nbNewChat")}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-80 disabled:opacity-40"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("nbNewChat")}</span>
          </button>

          {activeSessionId && (
            <button
              type="button"
              disabled={streaming}
              onClick={() => void handleDeleteSession()}
              title={t("delete")}
              className="rounded-lg p-1 cursor-pointer opacity-60 hover:opacity-100 disabled:opacity-30"
              style={{ color: "var(--danger)" }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-0.5 rounded-lg p-0.5" style={{ backgroundColor: "var(--bg-elevated)" }}>
          {(["standard", "socratic", "intuitive", "exam"] as TutorMode[]).map(
            (m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleModeChange(m)}
                className="rounded-md px-2 py-1 text-[11px] font-medium capitalize cursor-pointer"
                style={{
                  backgroundColor:
                    mode === m ? "var(--accent-soft)" : "transparent",
                  color: mode === m ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {m}
              </button>
            )
          )}
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {errorMsg && (
          <div
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loadingSessions ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <NotebookOverviewCard
            course={course}
            selectedDocIds={selectedDocIds}
            onOverviewUpdated={onOverviewUpdated}
            onSelectPrompt={(q) => void sendMessage(q)}
          />
        ) : (
          messages.map((msg, msgIdx) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className="max-w-[94%] rounded-2xl px-4 py-3 text-sm"
                style={
                  msg.role === "user"
                    ? {
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-foreground)",
                      }
                    : {
                        backgroundColor: "var(--bg-primary)",
                        border: "1px solid var(--border-subtle)",
                      }
                }
              >
                {msg.role === "user" ? (
                  <p className="whitespace-pre-wrap text-[13.5px]">
                    {msg.content}
                  </p>
                ) : msg.content ? (
                  <CourseCitationMarkdown
                    content={msg.content}
                    citations={msg.citations}
                    onInspectCitation={onInspectCitation}
                    className="reader-prose text-[13.5px]"
                  />
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}

                {msg.role === "assistant" && msg.content && (
                  <div
                    className="mt-3 pt-2.5 border-t space-y-2"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.citations.map((c, idx) => (
                          <button
                            key={`${c.documentId}-${c.unitIndex}-${idx}`}
                            type="button"
                            onClick={() => onInspectCitation(c)}
                            title={c.snippet}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-80"
                            style={{
                              backgroundColor: "var(--accent-soft)",
                              color: "var(--accent)",
                            }}
                          >
                            <span className="font-bold">
                              [{c.index ?? idx + 1}]
                            </span>
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate max-w-[180px]">
                              {c.documentTitle} · {c.unitLabel}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        disabled={pinnedIds.has(msg.id)}
                        onClick={() => void handlePinMessage(msg, msgIdx)}
                        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer hover:opacity-85 disabled:opacity-60"
                        style={{
                          backgroundColor: pinnedIds.has(msg.id)
                            ? "var(--accent-soft)"
                            : "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                          color: pinnedIds.has(msg.id)
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {pinnedIds.has(msg.id) ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <BookmarkPlus className="h-3 w-3" />
                        )}
                        <span>
                          {pinnedIds.has(msg.id)
                            ? t("nbPinnedToStudio")
                            : t("nbPinToStudio")}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(msg.content);
                          setCopiedId(msg.id);
                          setTimeout(() => setCopiedId(null), 1500);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedId === msg.id ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Grounded Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="border-t p-3 space-y-1.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!hasDocuments}
            placeholder={
              hasDocuments
                ? locale === "vi"
                  ? `Hỏi dựa trên ${selectedDocIds.length} nguồn đang chọn...`
                  : `Ask across ${selectedDocIds.length} selected sources...`
                : locale === "vi"
                  ? "Hãy thêm ít nhất 1 nguồn tài liệu ở cột trái..."
                  : "Add at least 1 source on the left to start..."
            }
            className="flex-1 rounded-xl border px-3.5 py-2.5 text-xs outline-none disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
          {streaming ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex items-center gap-1 rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--danger)",
                color: "#ffffff",
              }}
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>{locale === "vi" ? "Dừng" : "Stop"}</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim() || !hasDocuments}
              className="inline-flex items-center gap-1 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <Send className="h-3.5 w-3.5" />
              <span>{locale === "vi" ? "Gửi" : "Send"}</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
