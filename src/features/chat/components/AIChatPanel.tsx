"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { Sparkles, AlertCircle } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  NoteItem,
  QuickAiAction,
  TextSelectionInfo,
  TutorMode,
} from "@/contracts";
import type {
  ChatCitation,
  ChatMessageItem,
  ChatProviderOption,
  ChatSessionItem,
  PendingChatTrigger,
} from "../schemas";
import { ChatMessageBubble } from "./ChatMessageBubble";
import { ChatSessionBar } from "./ChatSessionBar";
import { ChatComposer } from "./ChatComposer";

export interface AIChatPanelProps {
  documentId: string;
  currentUnit: number;
  currentUnitLabel?: string;
  pendingTrigger: PendingChatTrigger | null;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  onCreateFlashcardFromText: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  onSaveToNote?: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: "ai_chat";
  }) => Promise<NoteItem | null>;
}

export const AIChatPanel = React.memo(function AIChatPanel({
  documentId,
  currentUnit,
  currentUnitLabel,
  pendingTrigger,
  onNavigate,
  onCreateFlashcardFromText,
  onSaveToNote,
}: AIChatPanelProps) {
  const { t, locale } = useApp();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const sessionsRef = useRef<ChatSessionItem[]>([]);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const [providers, setProviders] = useState<ChatProviderOption[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState<string>("");
  const [sessions, setSessions] = useState<ChatSessionItem[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editingTitle, setEditingTitle] = useState("");
  const [savingTitle, setSavingTitle] = useState(false);

  sessionsRef.current = sessions;

  const [scope, setScope] = useState<"selection" | "unit" | "book">("book");
  const [tutorMode, setTutorMode] = useState<TutorMode>("standard");
  const [includeNotes, setIncludeNotes] = useState(false);
  const [attachedSelection, setAttachedSelection] =
    useState<TextSelectionInfo | null>(null);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [followups, setFollowups] = useState<string[]>([]);

  const loadSessions = useCallback(async () => {
    const res = await fetch(`/api/ai/sessions?documentId=${documentId}`);
    if (!res.ok) return;
    const data = await res.json();
    const list: ChatSessionItem[] = data.sessions || [];
    sessionsRef.current = list;
    setSessions(list);
    if (list.length > 0) {
      setActiveSessionId((prev) =>
        list.some((s) => s.id === prev) ? prev : list[0].id
      );
    } else {
      const createRes = await fetch("/api/ai/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          title: locale === "vi" ? "Hỏi đáp chính" : "Main Chat",
        }),
      });
      if (createRes.ok) {
        const created = await createRes.json();
        sessionsRef.current = [created.session];
        setSessions([created.session]);
        setActiveSessionId(created.session.id);
      }
    }
  }, [documentId, locale]);

  useEffect(() => {
    void loadSessions();
    fetch("/api/settings/providers")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.providers) return;
        setProviders(data.providers);
        const def =
          data.providers.find((p: ChatProviderOption) => p.isDefaultChat) ||
          data.providers[0];
        if (def) setSelectedProviderId(def.id);
      })
      .catch(() => {});
  }, [loadSessions]);

  useEffect(() => {
    if (!activeSessionId) return;
    setIsEditingTitle(false);
    setFollowups([]);
    const sess = sessionsRef.current.find((s) => s.id === activeSessionId);
    if (sess?.mode) setTutorMode(sess.mode);

    let cancelled = false;
    fetch(`/api/ai/sessions?sessionId=${activeSessionId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.messages) setMessages(data.messages);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeSessionId]);

  useEffect(() => {
    if (isEditingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [isEditingTitle]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: streaming ? "auto" : "smooth",
    });
  }, [messages.length, streaming]);

  const fetchFollowups = useCallback(
    async (userText: string, assistantText: string) => {
      if (!assistantText.trim() || assistantText.length < 40) return;
      try {
        const res = await fetch("/api/ai/followups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId,
            userMessage: userText,
            assistantMessage: assistantText,
            locale,
            providerId: selectedProviderId || undefined,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.suggestions)) setFollowups(data.suggestions);
        }
      } catch {
        // non-fatal
      }
    },
    [documentId, locale, selectedProviderId]
  );

  const handleStopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setStreaming(false);
  }, []);

  const sendMessage = useCallback(
    async (
      textToSend: string,
      opts?: {
        overrideScope?: "selection" | "unit" | "book";
        overrideSelection?: TextSelectionInfo | null;
        overrideUnit?: number;
        regenerate?: boolean;
      }
    ) => {
      const trimmed = textToSend.trim();
      if (!trimmed || streaming || !activeSessionId) return;

      const useScope = opts?.overrideScope ?? scope;
      const useSelection =
        opts?.overrideSelection !== undefined
          ? opts.overrideSelection
          : attachedSelection;
      const useUnit =
        opts?.overrideUnit ?? useSelection?.unitIndex ?? currentUnit;

      setErrorMsg(null);
      setFollowups([]);
      setStreaming(true);
      if (!opts?.regenerate) setInput("");

      const ctrl = new AbortController();
      abortControllerRef.current = ctrl;

      const tempAssistantId = `tmp-a-${Date.now()}`;
      const tempAssistantMsg: ChatMessageItem = {
        id: tempAssistantId,
        role: "assistant",
        content: "",
        citations: [],
      };

      if (opts?.regenerate) {
        setMessages((prev) => {
          const copy = [...prev];
          if (copy.length > 0 && copy[copy.length - 1].role === "assistant") {
            copy.pop();
          }
          return [...copy, tempAssistantMsg];
        });
      } else {
        const tempUserMsg: ChatMessageItem = {
          id: `tmp-u-${Date.now()}`,
          role: "user",
          content: trimmed,
          contextSnippet: useSelection?.text?.slice(0, 280) || null,
          citations: [],
        };
        setMessages((prev) => [...prev, tempUserMsg, tempAssistantMsg]);
      }

      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            documentId,
            sessionId: activeSessionId,
            message: trimmed,
            scope: useSelection ? "selection" : useScope,
            mode: tutorMode,
            currentUnit: useUnit,
            selectedText: useSelection?.text,
            selectedUnitLabel: useSelection?.unitLabel,
            includeNotes,
            regenerate: Boolean(opts?.regenerate),
            providerId: selectedProviderId || undefined,
            locale,
          }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `HTTP ${res.status}`);
        }

        const citationsHeader = res.headers.get("X-Pagewise-Citations");
        let parsedCitations: ChatCitation[] = [];
        if (citationsHeader) {
          try {
            parsedCitations = JSON.parse(decodeURIComponent(citationsHeader));
          } catch {
            // ignore
          }
        }

        const sessionTitleHeader = res.headers.get("X-Pagewise-Session-Title");
        if (sessionTitleHeader) {
          try {
            const decodedTitle = decodeURIComponent(sessionTitleHeader);
            if (decodedTitle) {
              setSessions((prev) =>
                prev.map((s) =>
                  s.id === activeSessionId ? { ...s, title: decodedTitle } : s
                )
              );
            }
          } catch {
            // ignore
          }
        }

        const reader = res.body?.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";
        let rafScheduled = false;

        const flushStream = () => {
          rafScheduled = false;
          const snapshot = accumulated;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? { ...m, content: snapshot, citations: parsedCitations }
                : m
            )
          );
          if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
          }
        };

        if (reader) {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            accumulated += decoder.decode(value, { stream: true });
            if (!rafScheduled) {
              rafScheduled = true;
              requestAnimationFrame(flushStream);
            }
          }
          flushStream();
        }

        setAttachedSelection(null);
        void fetchFollowups(trimmed, accumulated);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to call AI provider"
        );
        setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
      } finally {
        abortControllerRef.current = null;
        setStreaming(false);
      }
    },
    [
      activeSessionId,
      attachedSelection,
      currentUnit,
      documentId,
      fetchFollowups,
      includeNotes,
      locale,
      scope,
      selectedProviderId,
      streaming,
      tutorMode,
    ]
  );

  const lastTriggerNonce = useRef<number>(0);
  useEffect(() => {
    if (!pendingTrigger || pendingTrigger.nonce === lastTriggerNonce.current) {
      return;
    }
    if (!activeSessionId) return;
    lastTriggerNonce.current = pendingTrigger.nonce;

    const { selection, action, customPrompt, overrideScope, unitIndex } =
      pendingTrigger;

    if (selection) {
      setAttachedSelection(selection);
      setScope("selection");
    } else if (overrideScope) {
      setAttachedSelection(null);
      setScope(overrideScope);
    }

    if (customPrompt) {
      void sendMessage(customPrompt, {
        overrideScope: selection ? "selection" : overrideScope || "book",
        overrideSelection: selection ?? null,
        overrideUnit: unitIndex ?? selection?.unitIndex ?? currentUnit,
      });
      return;
    }

    if (!selection || action === "ask" || !action || action === "flashcard") {
      return;
    }

    const promptMap: Record<
      Exclude<QuickAiAction, "ask" | "flashcard">,
      string
    > =
      locale === "vi"
        ? {
            explain:
              "Hãy giải thích đoạn văn bản mình đang chọn một cách dễ hiểu, trực quan kèm ví dụ minh họa nếu phù hợp.",
            summarize:
              "Hãy tóm tắt ngắn gọn các ý cốt lõi của đoạn văn bản mình đang chọn dưới dạng gạch đầu dòng.",
            translate:
              "Hãy dịch chính xác, tự nhiên đoạn văn bản mình đang chọn sang Tiếng Việt (hoặc sang Tiếng Anh nếu đoạn gốc là Tiếng Việt) và giải thích các thuật ngữ chuyên ngành quan trọng.",
          }
        : {
            explain:
              "Explain the selected passage clearly with intuition and a concrete example.",
            summarize:
              "Summarize the core ideas of the selected passage concisely as bullet points.",
            translate:
              "Translate the selected passage accurately and explain any key technical terms.",
          };

    void sendMessage(promptMap[action], {
      overrideScope: "selection",
      overrideSelection: selection,
    });
  }, [pendingTrigger, activeSessionId, currentUnit, locale, sendMessage]);

  const handleCreateSession = async () => {
    setIsEditingTitle(false);
    const res = await fetch("/api/ai/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentId,
        title: t("chatNewSession"),
        mode: tutorMode,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      sessionsRef.current = [data.session, ...sessionsRef.current];
      setSessions((prev) => [data.session, ...prev]);
      setActiveSessionId(data.session.id);
      setMessages([]);
      setFollowups([]);
    }
  };

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;

  const handleSaveRename = async () => {
    if (!activeSessionId || savingTitle) return;
    const trimmed = editingTitle.trim();
    if (!trimmed) return;
    if (activeSession && trimmed === activeSession.title) {
      setIsEditingTitle(false);
      return;
    }

    setSavingTitle(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/sessions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: activeSessionId, title: trimmed }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const updatedTitle = data?.session?.title || trimmed;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId ? { ...s, title: updatedTitle } : s
        )
      );
      setIsEditingTitle(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to rename session"
      );
    } finally {
      setSavingTitle(false);
    }
  };

  const handleDeleteSession = async () => {
    if (!activeSessionId || sessions.length <= 1) return;
    setIsEditingTitle(false);
    const toDelete = activeSessionId;
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== toDelete);
      if (next[0]) setActiveSessionId(next[0].id);
      return next;
    });
    await fetch(`/api/ai/sessions?sessionId=${toDelete}`, { method: "DELETE" });
  };

  const handleRegenerateLast = useCallback(() => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    void sendMessage(lastUser.content, { regenerate: true });
  }, [messages, sendMessage]);

  const flashcardLabel = t("actionFlashcard");
  const lastAssistantIdx = messages.reduce(
    (acc, m, idx) => (m.role === "assistant" ? idx : acc),
    -1
  );

  return (
    <div className="flex h-full flex-col">
      <ChatSessionBar
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={setActiveSessionId}
        providers={providers}
        selectedProviderId={selectedProviderId}
        onSelectProvider={setSelectedProviderId}
        tutorMode={tutorMode}
        onSelectTutorMode={setTutorMode}
        isEditingTitle={isEditingTitle}
        editingTitle={editingTitle}
        savingTitle={savingTitle}
        titleInputRef={titleInputRef}
        onEditingTitleChange={setEditingTitle}
        onStartRename={() => {
          if (!activeSession) return;
          setEditingTitle(activeSession.title);
          setIsEditingTitle(true);
        }}
        onCancelRename={() => {
          setIsEditingTitle(false);
          setEditingTitle("");
        }}
        onSaveRename={() => void handleSaveRename()}
        onCreateSession={() => void handleCreateSession()}
        onDeleteSession={() => void handleDeleteSession()}
      />

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4"
      >
        {providers.length === 0 && (
          <div
            className="rounded-xl border p-3.5 text-xs space-y-2"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-strong)",
            }}
          >
            <p style={{ color: "var(--text-secondary)" }}>
              {t("noProviderWarning")}
            </p>
            <Link
              href="/settings"
              className="inline-flex items-center gap-1 font-semibold underline"
              style={{ color: "var(--accent)" }}
            >
              {t("goToSettings")} →
            </Link>
          </div>
        )}

        {messages.length === 0 && (
          <div className="py-10 text-center space-y-3">
            <Sparkles
              className="mx-auto h-7 w-7"
              style={{ color: "var(--accent)" }}
            />
            <p
              className="text-xs max-w-xs mx-auto"
              style={{ color: "var(--text-secondary)" }}
            >
              {locale === "vi"
                ? "Chọn chế độ Gia sư phù hợp rồi đặt câu hỏi về cuốn sách, hoặc bôi đen một đoạn bên trái để mở thẻ AI tức thì."
                : "Choose a Tutor mode and ask anything about this document, or highlight a passage on the left for instant inline AI."}
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {(locale === "vi"
                ? [
                    "Tóm tắt các luận điểm chính của tài liệu này",
                    "Những khái niệm cốt lõi nào dễ gây hiểu nhầm?",
                    "Cho ví dụ ứng dụng thực tế từ mục hiện tại",
                  ]
                : [
                    "Summarize the main arguments of this document",
                    "Which core concepts are easiest to misunderstand?",
                    "Give a practical real-world example from this section",
                  ]
              ).map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="rounded-lg border px-2.5 py-1.5 text-[11px] text-left transition-colors hover:opacity-80 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, idx) => {
          const prevUser =
            msg.role === "assistant"
              ? messages
                  .slice(0, idx)
                  .reverse()
                  .find((m) => m.role === "user")?.content || ""
              : "";
          return (
            <ChatMessageBubble
              key={msg.id}
              msg={msg}
              isLastAssistant={idx === lastAssistantIdx}
              streaming={streaming}
              prevUserPrompt={prevUser}
              currentUnit={currentUnit}
              flashcardLabel={flashcardLabel}
              saveToNoteLabel={t("saveToNote")}
              savedToNoteLabel={t("savedToNote")}
              regenerateLabel={t("regenerateResponse")}
              copiedLabel={t("copied")}
              jumpLabel={t("jumpToSource")}
              onNavigate={onNavigate}
              onCreateFlashcardFromText={onCreateFlashcardFromText}
              onSaveToNote={onSaveToNote}
              onRegenerate={handleRegenerateLast}
            />
          );
        })}

        {!streaming && followups.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div
              className="text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1"
              style={{ color: "var(--text-muted)" }}
            >
              <Sparkles
                className="h-3 w-3"
                style={{ color: "var(--accent)" }}
              />
              <span>{t("followUpTitle")}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {followups.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendMessage(q)}
                  className="rounded-xl border px-2.5 py-1.5 text-[11px] text-left cursor-pointer transition-colors hover:opacity-85"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="break-words">{errorMsg}</span>
          </div>
        )}
      </div>

      <ChatComposer
        scope={scope}
        currentUnit={currentUnit}
        currentUnitLabel={currentUnitLabel}
        includeNotes={includeNotes}
        attachedSelection={attachedSelection}
        input={input}
        streaming={streaming}
        onScopeChange={(nextScope) => {
          setScope(nextScope);
          setAttachedSelection(null);
        }}
        onToggleIncludeNotes={() => setIncludeNotes((v) => !v)}
        onClearSelection={() => {
          setAttachedSelection(null);
          setScope("book");
        }}
        onInputChange={setInput}
        onSend={() => void sendMessage(input)}
        onStop={handleStopStreaming}
      />
    </div>
  );
});
