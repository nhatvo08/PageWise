"use client";

import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import {
  Send,
  Plus,
  Pencil,
  Trash2,
  GraduationCap,
  Sparkles,
  Loader2,
  BookOpen,
  AlertCircle,
  X,
  Layers,
  MapPin,
  StickyNote,
  Check,
  Copy,
  RefreshCw,
  Square,
  Lightbulb,
  Target,
  MessageCircle,
  ArrowUpRight,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { MermaidBlock } from "@/components/viewer/MermaidBlock";
import { CodeBlock } from "@/components/viewer/CodeBlock";
import type {
  NoteItem,
  QuickAiAction,
  TextSelectionInfo,
  TutorMode,
} from "@/components/viewer/types";

const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS = [rehypeKatex];

interface Citation {
  unitIndex: number;
  unitLabel: string;
  heading?: string;
  snippet: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  contextSnippet?: string | null;
  citations: Citation[];
}

interface ChatSession {
  id: string;
  title: string;
  mode: TutorMode;
}

interface ProviderOption {
  id: string;
  name: string;
  model: string;
  isDefaultChat: boolean;
}

export interface PendingChatTrigger {
  selection?: TextSelectionInfo | null;
  action?: QuickAiAction;
  customPrompt?: string;
  overrideScope?: "selection" | "unit" | "book";
  unitIndex?: number;
  nonce: number;
}

interface AIChatPanelProps {
  documentId: string;
  currentUnit: number;
  currentUnitLabel?: string;
  pendingTrigger: PendingChatTrigger | null;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  onCreateFlashcardFromText: (front: string, back: string, unitIndex: number) => void;
  onSaveToNote?: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: "ai_chat";
  }) => Promise<NoteItem | null>;
}

const ChatMessageBubble = React.memo(function ChatMessageBubble({
  msg,
  isLastAssistant,
  streaming,
  prevUserPrompt,
  currentUnit,
  flashcardLabel,
  saveToNoteLabel,
  savedToNoteLabel,
  regenerateLabel,
  copiedLabel,
  jumpLabel,
  onNavigate,
  onCreateFlashcardFromText,
  onSaveToNote,
  onRegenerate,
}: {
  msg: ChatMessage;
  isLastAssistant: boolean;
  streaming: boolean;
  prevUserPrompt: string;
  currentUnit: number;
  flashcardLabel: string;
  saveToNoteLabel: string;
  savedToNoteLabel: string;
  regenerateLabel: string;
  copiedLabel: string;
  jumpLabel: string;
  onNavigate: (unitIndex: number, snippet?: string) => void;
  onCreateFlashcardFromText: (front: string, back: string, unitIndex: number) => void;
  onSaveToNote?: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: "ai_chat";
  }) => Promise<NoteItem | null>;
  onRegenerate?: () => void;
}) {
  const [savedToNote, setSavedToNote] = useState(false);
  const [copied, setCopied] = useState(false);
  const [previewCitation, setPreviewCitation] = useState<Citation | null>(null);

  const transformedContent = useMemo(
    () =>
      msg.role === "assistant" && msg.content
        ? msg.content.replace(
            /\[\[unit:(\d+)\|([^\]]+)\]\]/g,
            (_, num, label) => `[📍 ${label}](#pw-unit-${num})`
          )
        : "",
    [msg.role, msg.content]
  );

  const mdComponents = useMemo(
    () => ({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      pre: ({ children }: any) => {
        const arr = React.Children.toArray(children);
        const codeEl = arr[0];
        if (
          React.isValidElement<{
            className?: string;
            children?: React.ReactNode;
          }>(codeEl)
        ) {
          const langMatch = /language-([^\s]+)/i.exec(codeEl.props.className || "");
          const language = (langMatch?.[1] || "").toLowerCase();
          const raw = String(codeEl.props.children ?? "").replace(/\n$/, "");
          if (language === "mermaid") {
            return <MermaidBlock code={raw} />;
          }
          return <CodeBlock language={language} code={raw} />;
        }
        return <pre>{children}</pre>;
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      a: ({ href, children }: any) => {
        if (typeof href === "string" && href.startsWith("#pw-unit-")) {
          const unitNum = parseInt(href.replace("#pw-unit-", ""), 10);
          return (
            <button
              type="button"
              onClick={() => onNavigate(unitNum)}
              className="mx-0.5 inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold align-baseline cursor-pointer transition-opacity hover:opacity-80"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              {children}
            </button>
          );
        }
        return (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        );
      },
    }),
    [onNavigate]
  );

  return (
    <div
      className={`flex flex-col ${
        msg.role === "user" ? "items-end" : "items-start"
      }`}
    >
      <div
        className="max-w-[94%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed"
        style={
          msg.role === "user"
            ? {
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }
            : {
                backgroundColor: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
                color: "var(--text-primary)",
              }
        }
      >
        {msg.contextSnippet && (
          <div
            className="mb-2 rounded-lg px-2.5 py-1.5 text-[11px] italic line-clamp-3"
            style={{ backgroundColor: "rgba(255,255,255,0.14)" }}
          >
            “{msg.contextSnippet}”
          </div>
        )}

        {msg.role === "user" ? (
          <p className="whitespace-pre-wrap">{msg.content}</p>
        ) : (
          <div className="reader-prose text-[13.5px] leading-relaxed">
            {transformedContent ? (
              <ReactMarkdown
                remarkPlugins={REMARK_PLUGINS}
                rehypePlugins={REHYPE_PLUGINS}
                components={mdComponents}
              >
                {transformedContent}
              </ReactMarkdown>
            ) : (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
          </div>
        )}

        {msg.role === "assistant" && msg.content && (
          <div
            className="mt-2.5 pt-2 border-t space-y-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {msg.citations?.slice(0, 5).map((c) => {
                  const isPreviewing = previewCitation?.unitIndex === c.unitIndex;
                  return (
                    <button
                      key={`${msg.id}-${c.unitIndex}`}
                      type="button"
                      onClick={() =>
                        setPreviewCitation((prev) =>
                          prev?.unitIndex === c.unitIndex ? null : c
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-85 transition-colors"
                      style={{
                        backgroundColor: isPreviewing
                          ? "var(--accent-soft)"
                          : "var(--bg-secondary)",
                        borderColor: isPreviewing
                          ? "var(--accent)"
                          : "transparent",
                        color: "var(--accent)",
                      }}
                      title={c.snippet}
                    >
                      <MapPin className="h-2.5 w-2.5" />
                      <span>{c.unitLabel}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(msg.content);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-80"
                  style={{ color: copied ? "var(--accent)" : "var(--text-muted)" }}
                  title="Copy Markdown"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied && <span>{copiedLabel}</span>}
                </button>

                {isLastAssistant && !streaming && onRegenerate && (
                  <button
                    type="button"
                    onClick={onRegenerate}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-80"
                    style={{ color: "var(--text-muted)" }}
                    title={regenerateLabel}
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                )}

                {onSaveToNote && (
                  <button
                    type="button"
                    onClick={async () => {
                      const created = await onSaveToNote({
                        title: prevUserPrompt
                          ? prevUserPrompt.slice(0, 80)
                          : "AI Note",
                        content: msg.content,
                        unitIndex: msg.citations?.[0]?.unitIndex || currentUnit,
                        sourceType: "ai_chat",
                      });
                      if (created) {
                        setSavedToNote(true);
                        setTimeout(() => setSavedToNote(false), 2200);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-80"
                    style={{
                      color: savedToNote ? "var(--accent)" : "var(--text-muted)",
                    }}
                    title={saveToNoteLabel}
                  >
                    {savedToNote ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <StickyNote className="h-3 w-3" />
                    )}
                    <span>{savedToNote ? savedToNoteLabel : saveToNoteLabel}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    onCreateFlashcardFromText(
                      prevUserPrompt || "Câu hỏi học tập",
                      msg.content.slice(0, 1200),
                      msg.citations?.[0]?.unitIndex || currentUnit
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-80"
                  style={{ color: "var(--text-muted)" }}
                  title={flashcardLabel}
                >
                  <Layers className="h-3 w-3" />
                  <span>{flashcardLabel}</span>
                </button>
              </div>
            </div>

            {previewCitation && (
              <div
                className="rounded-lg border p-2.5 text-[11px] space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-semibold truncate"
                    style={{ color: "var(--accent)" }}
                  >
                    {previewCitation.unitLabel}
                    {previewCitation.heading ? ` · ${previewCitation.heading}` : ""}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(
                          previewCitation.unitIndex,
                          previewCitation.snippet.slice(0, 80)
                        )
                      }
                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      <span>{jumpLabel}</span>
                      <ArrowUpRight className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewCitation(null)}
                      className="p-0.5 cursor-pointer opacity-70 hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <p
                  className="leading-relaxed line-clamp-4"
                  style={{ color: "var(--text-secondary)" }}
                >
                  “{previewCitation.snippet}…”
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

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
  const sessionsRef = useRef<ChatSession[]>([]);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const [providers, setProviders] = useState<ProviderOption[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState<string>("");
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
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
    const list: ChatSession[] = data.sessions || [];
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
    loadSessions();
    fetch("/api/settings/providers")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.providers) return;
        setProviders(data.providers);
        const def =
          data.providers.find((p: ProviderOption) => p.isDefaultChat) ||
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
    if (sess?.mode) {
      setTutorMode(sess.mode);
    }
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
          if (Array.isArray(data.suggestions)) {
            setFollowups(data.suggestions);
          }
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
      const useUnit = opts?.overrideUnit ?? useSelection?.unitIndex ?? currentUnit;

      setErrorMsg(null);
      setFollowups([]);
      setStreaming(true);
      if (!opts?.regenerate) setInput("");

      const ctrl = new AbortController();
      abortControllerRef.current = ctrl;

      const tempAssistantId = `tmp-a-${Date.now()}`;
      const tempAssistantMsg: ChatMessage = {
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
        const tempUserMsg: ChatMessage = {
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
        let parsedCitations: Citation[] = [];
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
        if ((err as Error)?.name === "AbortError") {
          return;
        }
        const msg =
          err instanceof Error ? err.message : "Failed to call AI provider";
        setErrorMsg(msg);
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
      sendMessage(customPrompt, {
        overrideScope: selection ? "selection" : overrideScope || "book",
        overrideSelection: selection ?? null,
        overrideUnit: unitIndex ?? selection?.unitIndex ?? currentUnit,
      });
      return;
    }

    if (!selection || action === "ask" || !action || action === "flashcard") {
      return;
    }

    const promptMap: Record<Exclude<QuickAiAction, "ask" | "flashcard">, string> =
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

    sendMessage(promptMap[action], {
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

  const handleStartRename = () => {
    if (!activeSession) return;
    setEditingTitle(activeSession.title);
    setIsEditingTitle(true);
  };

  const handleCancelRename = () => {
    setIsEditingTitle(false);
    setEditingTitle("");
  };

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
        body: JSON.stringify({
          sessionId: activeSessionId,
          title: trimmed,
        }),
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
      const msg =
        err instanceof Error ? err.message : "Failed to rename session";
      setErrorMsg(msg);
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
    sendMessage(lastUser.content, { regenerate: true });
  }, [messages, sendMessage]);

  const tutorModes: Array<{
    key: TutorMode;
    label: string;
    icon: typeof Sparkles;
  }> = [
    { key: "standard", label: t("tutorModeStandard"), icon: MessageCircle },
    { key: "socratic", label: t("tutorModeSocratic"), icon: GraduationCap },
    { key: "intuitive", label: t("tutorModeIntuitive"), icon: Lightbulb },
    { key: "exam", label: t("tutorModeExam"), icon: Target },
  ];

  const flashcardLabel = t("actionFlashcard");
  const lastAssistantIdx = messages.reduce(
    (acc, m, idx) => (m.role === "assistant" ? idx : acc),
    -1
  );

  return (
    <div className="flex h-full flex-col">
      <div
        className="border-b px-3 py-2 space-y-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {isEditingTitle ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSaveRename();
            }}
            className="flex items-center gap-1.5"
          >
            <input
              ref={titleInputRef}
              type="text"
              value={editingTitle}
              onChange={(e) => setEditingTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  handleCancelRename();
                }
              }}
              maxLength={200}
              disabled={savingTitle}
              placeholder={t("chatRenamePlaceholder")}
              aria-label={t("chatRenameSession")}
              className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--accent)",
                color: "var(--text-primary)",
              }}
            />
            <button
              type="submit"
              disabled={savingTitle || !editingTitle.trim()}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 shrink-0 disabled:opacity-45"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
              title={t("save")}
              aria-label={t("save")}
            >
              {savingTitle ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handleCancelRename}
              disabled={savingTitle}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 shrink-0 disabled:opacity-45"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title={t("cancel")}
              aria-label={t("cancel")}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-1.5">
            <select
              value={activeSessionId}
              onChange={(e) => setActiveSessionId(e.target.value)}
              className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-xs outline-none truncate"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleStartRename}
              disabled={!activeSession}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 shrink-0 disabled:opacity-45"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title={t("chatRenameSession")}
              aria-label={t("chatRenameSession")}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>

            {providers.length > 0 ? (
              <select
                value={selectedProviderId}
                onChange={(e) => setSelectedProviderId(e.target.value)}
                className="max-w-[140px] rounded-lg border px-2 py-1 text-[11px] font-mono outline-none truncate"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            ) : (
              <Link
                href="/settings"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium shrink-0"
                style={{
                  backgroundColor: "var(--danger-soft)",
                  color: "var(--danger)",
                }}
              >
                <AlertCircle className="h-3 w-3" />
                <span>{t("goToSettings")}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={handleCreateSession}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 shrink-0"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
              title={t("chatNewSession")}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>

            {sessions.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteSession}
                className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 shrink-0"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--danger)",
                }}
                title={t("delete")}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* 4 Tutor Modes */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {tutorModes.map((m) => {
            const Icon = m.icon;
            const active = tutorMode === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setTutorMode(m.key)}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-elevated)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="h-3 w-3" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4">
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
                  onClick={() => sendMessage(prompt)}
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

        {/* Suggested follow-up chips */}
        {!streaming && followups.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div
              className="text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1"
              style={{ color: "var(--text-muted)" }}
            >
              <Sparkles className="h-3 w-3" style={{ color: "var(--accent)" }} />
              <span>{t("followUpTitle")}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {followups.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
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

      <div
        className="border-t p-3 space-y-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {(
            [
              { key: "book", label: t("chatScopeBook") },
              {
                key: "unit",
                label: currentUnitLabel
                  ? `${currentUnitLabel.slice(0, 32)}${currentUnitLabel.length > 32 ? "…" : ""}`
                  : `${t("chatScopeUnit")} (${currentUnit})`,
              },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setScope(item.key);
                setAttachedSelection(null);
              }}
              className="rounded-md border px-2 py-0.5 font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  !attachedSelection && scope === item.key
                    ? "var(--accent-soft)"
                    : "var(--bg-primary)",
                borderColor:
                  !attachedSelection && scope === item.key
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  !attachedSelection && scope === item.key
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              {item.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setIncludeNotes((v) => !v)}
            className="ml-auto inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: includeNotes
                ? "var(--accent-soft)"
                : "var(--bg-primary)",
              borderColor: includeNotes
                ? "var(--accent)"
                : "var(--border-subtle)",
              color: includeNotes ? "var(--accent)" : "var(--text-secondary)",
            }}
            title={t("includeNotesInChatHint")}
          >
            <StickyNote className="h-3 w-3" />
            <span>{t("includeNotesInChat")}</span>
          </button>
        </div>

        {attachedSelection && (
          <div
            className="flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent)",
            }}
          >
            <div className="min-w-0">
              <div
                className="text-[10px] font-semibold flex items-center gap-1"
                style={{ color: "var(--accent)" }}
              >
                <BookOpen className="h-3 w-3" />
                <span>
                  {t("chatScopeSelection")} · {attachedSelection.unitLabel}
                </span>
              </div>
              <p className="line-clamp-2 text-[11px] mt-0.5">
                “{attachedSelection.text}”
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAttachedSelection(null);
                setScope("book");
              }}
              className="p-0.5 cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex items-end gap-2"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage(input);
              }
            }}
            placeholder={t("chatPlaceholder")}
            className="flex-1 resize-none rounded-xl border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
          {streaming ? (
            <button
              type="button"
              onClick={handleStopStreaming}
              className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
              title={t("stopGenerating")}
            >
              <Square className="h-4 w-4 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0 cursor-pointer disabled:opacity-45"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
              title={t("chatSend")}
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
});
