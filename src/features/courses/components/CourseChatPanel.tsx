"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquarePlus, Send, Sparkles, Square, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TutorMode } from "@/contracts";
import {
  createCourseChatSessionApi, deleteCourseChatSessionApi, getCourseChatSessionApi,
  listCourseChatSessionsApi, updateCourseChatSessionApi,
} from "../api";
import type {
  CourseChatMessage, CourseChatSessionSummary, CourseDetail, CourseOverview, CrossDocCitation,
} from "../schemas";
import { useCourseSend } from "./useCourseSend";
import { CourseConversation } from "./CourseConversation";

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

  const { sendMessage } = useCourseSend({
    input, streaming, sendingRef, hasDocuments, selectedDocIds, setErrorMsg, locale, setInput,
    activeSessionIdRef, activeSessionId, course, mode, sessionLoadSeqRef, setActiveSessionId,
    setSessions, messages, setMessages, setStreaming, abortRef, scrollEndRef, refreshSessions,
  });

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
      <CourseConversation {...{
        errorMsg, loadingSessions, messages, course, selectedDocIds, onOverviewUpdated,
        sendMessage, onInspectCitation, pinnedIds, handlePinMessage, t, setCopiedId, copiedId,
        scrollEndRef,
      }} />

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
