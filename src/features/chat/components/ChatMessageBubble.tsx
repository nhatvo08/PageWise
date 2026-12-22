"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  MapPin,
  Check,
  Copy,
  RefreshCw,
  Layers,
  ArrowUpRight,
  X,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Paperclip,
  Sparkles,
  PanelRightOpen,
  ChevronDown,
} from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import type { BookmarkItem, NoteItem } from "@/contracts";
import type {
  ChatActionCardPart,
  ChatAttachmentItem,
  ChatCitation,
  ChatCodeExecutionPart,
  ChatGeneratedFilePart,
  ChatMessageItem,
  ChatProviderOption,
  ChatSourcesPart,
  ChatTaskPlanPart,
} from "../schemas";
import { hasTimelineParts } from "../message-parts";
import { AgenticTimeline } from "./AgenticTimeline";
import { CodeExecutionBlock } from "./CodeExecutionBlock";
import { GeneratedFileCard } from "./GeneratedFileCard";
import { TaskPlanCard } from "./TaskPlanCard";
import { WebSourcesBar } from "./WebSourcesBar";
import { SaveReplyButton } from "./SaveReplyButton";
import { ChatActionCard } from "./ChatActionCard";
import {
  ArtifactPreviewCard,
  detectArtifactsInMarkdown,
  type CanvasArtifact,
} from "./ArtifactPreviewCard";
import { detectStudioArtifactsInMarkdown } from "@/features/artifacts";

export interface ChatMessageBubbleProps {
  msg: ChatMessageItem;
  documentId?: string;
  locale?: "vi" | "en";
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
  providers?: ChatProviderOption[];
  autoApproveSafeWrites?: boolean;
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
    tags?: string[];
  }) => Promise<NoteItem | null>;
  onCreateBookmark?: (payload: {
    unitIndex: number;
    unitLabel: string;
    title: string;
    note?: string;
  }) => Promise<BookmarkItem | null>;
  onFlashcardsSaved?: () => void;
  onHighlightSaved?: () => void;
  onOpenNote?: (noteId: string) => void;
  onOpenArtifact?: (artifact: CanvasArtifact) => void;
  onOpenGeneratedFile?: (part: ChatGeneratedFilePart) => void;
  onOpenAttachment?: (att: ChatAttachmentItem) => void;
  onRegenerate?: (messageId?: string, overrideProviderId?: string) => void;
  onEditMessage?: (messageId: string, nextContent: string) => void;
  onSwitchBranch?: (targetMessageId: string) => void;
}

export const ChatMessageBubble = React.memo(function ChatMessageBubble({
  msg,
  documentId = "",
  locale = "vi",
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
  providers = [],
  autoApproveSafeWrites = false,
  onNavigate,
  onCreateFlashcardFromText,
  onSaveToNote,
  onCreateBookmark,
  onFlashcardsSaved,
  onHighlightSaved,
  onOpenNote,
  onOpenArtifact,
  onOpenGeneratedFile,
  onOpenAttachment,
  onRegenerate,
  onEditMessage,
  onSwitchBranch,
}: ChatMessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [previewCitation, setPreviewCitation] = useState<ChatCitation | null>(
    null
  );
  const [isEditingUser, setIsEditingUser] = useState(false);
  const [editDraft, setEditDraft] = useState(msg.content);
  const [retryMenuOpen, setRetryMenuOpen] = useState(false);
  const retryMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!retryMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (retryMenuRef.current && !retryMenuRef.current.contains(e.target as Node)) {
        setRetryMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [retryMenuOpen]);

  const isActivelyStreamingThis = isLastAssistant && streaming;

  const canvasArtifacts = useMemo(() => {
    if (msg.role !== "assistant" || !msg.content) {
      return [];
    }
    return detectStudioArtifactsInMarkdown(msg.content, {
      idPrefix: `${msg.id}:art`,
      allowUnclosed: isActivelyStreamingThis,
    }).map((a) => ({
      id: a.id,
      title: a.title,
      language:
        a.kind === "html" ||
        a.kind === "svg" ||
        a.kind === "mermaid" ||
        a.kind === "csv" ||
        a.kind === "json"
          ? a.kind
          : ("code" as const),
      codeLang: a.kind === "react" ? "react" : a.codeLang,
      code: a.code,
    }));
  }, [isActivelyStreamingThis, msg.content, msg.id, msg.role]);

  const inlineArtifacts = useMemo(
    () =>
      !onOpenArtifact &&
      msg.role === "assistant" &&
      !isActivelyStreamingThis &&
      msg.content
        ? detectArtifactsInMarkdown(msg.content)
        : [],
    [isActivelyStreamingThis, msg.content, msg.role, onOpenArtifact]
  );

  const siblings = msg.siblingIds ?? [];
  const currentSiblingPos = siblings.indexOf(msg.id);
  const parts = msg.parts ?? [];
  const showTimeline = hasTimelineParts(parts);
  const codeExecParts = parts.filter(
    (p): p is ChatCodeExecutionPart => p.type === "code-execution"
  );
  const sourcesPart = parts.find(
    (p): p is ChatSourcesPart => p.type === "sources"
  );
  const actionCardParts = parts.filter(
    (p): p is ChatActionCardPart => p.type === "action-card"
  );
  const generatedFileParts = parts.filter(
    (p): p is ChatGeneratedFilePart => p.type === "generated-file"
  );
  const taskPlanParts = parts.filter(
    (p): p is ChatTaskPlanPart => p.type === "task-plan"
  );

  const meta = msg.meta;
  const hasUsageMeta =
    meta &&
    (meta.inputTokens !== undefined ||
      meta.outputTokens !== undefined ||
      meta.durationMs !== undefined ||
      meta.model);

  const isUser = msg.role === "user";
  const canRegenerateThis =
    !isUser && !streaming && Boolean(onRegenerate) && !msg.id.startsWith("tmp-");

  if (isUser) {
    return (
      <div className="flex flex-col items-end">
        <div
          className="max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {msg.imageDataUrl && (
            <div className="mb-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={msg.imageDataUrl}
                alt="Attached"
                className="max-h-44 rounded-lg object-contain border border-white/20"
              />
            </div>
          )}

          {msg.contextSnippet && (
            <div
              className="mb-2 rounded-lg px-2.5 py-1.5 text-[11px] italic line-clamp-3"
              style={{ backgroundColor: "rgba(255,255,255,0.14)" }}
            >
              “{msg.contextSnippet}”
            </div>
          )}

          {msg.attachments && msg.attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {msg.attachments.map((att) =>
                att.kind === "image" ? (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => onOpenAttachment?.(att)}
                    className={onOpenAttachment ? "cursor-pointer" : "cursor-default"}
                    title={
                      onOpenAttachment
                        ? locale === "vi"
                          ? "Bấm để mở ảnh trong Artifact Studio"
                          : "Click to open image in Artifact Studio"
                        : att.name
                    }
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={att.url}
                      alt={att.name}
                      className="max-h-36 rounded-lg object-contain border border-white/20"
                    />
                  </button>
                ) : onOpenAttachment ? (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => onOpenAttachment(att)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium underline cursor-pointer hover:opacity-90"
                    style={{ backgroundColor: "rgba(255,255,255,0.16)" }}
                    title={
                      locale === "vi"
                        ? `${att.name} — Bấm để mở trong Artifact Studio`
                        : `${att.name} — Click to open in Artifact Studio`
                    }
                  >
                    <Paperclip className="h-3 w-3 shrink-0" />
                    <span className="truncate max-w-[180px]">{att.name}</span>
                  </button>
                ) : (
                  <a
                    key={att.id}
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium underline"
                    style={{ backgroundColor: "rgba(255,255,255,0.16)" }}
                  >
                    <Paperclip className="h-3 w-3 shrink-0" />
                    <span className="truncate max-w-[180px]">{att.name}</span>
                  </a>
                )
              )}
            </div>
          )}

          {isEditingUser ? (
            <div className="space-y-2 min-w-[220px]">
              <textarea
                rows={3}
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  color: "var(--text-primary)",
                  borderColor: "var(--border-strong)",
                }}
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingUser(false);
                    setEditDraft(msg.content);
                  }}
                  className="rounded-md px-2 py-0.5 text-[11px] cursor-pointer opacity-80 hover:opacity-100"
                >
                  {locale === "vi" ? "Hủy" : "Cancel"}
                </button>
                <button
                  type="button"
                  disabled={!editDraft.trim()}
                  onClick={() => {
                    setIsEditingUser(false);
                    onEditMessage?.(msg.id, editDraft.trim());
                  }}
                  className="rounded-md px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    color: "var(--accent)",
                  }}
                >
                  {locale === "vi" ? "Gửi nhánh mới" : "Send branch"}
                </button>
              </div>
            </div>
          ) : (
            <div className="group/user space-y-1">
              <p className="whitespace-pre-wrap">{msg.content}</p>
              {!streaming && onEditMessage && !msg.id.startsWith("tmp-") && (
                <div className="flex items-center justify-end gap-2 pt-0.5 opacity-70 group-hover/user:opacity-100">
                  {siblings.length > 1 && onSwitchBranch && currentSiblingPos >= 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px]">
                      <button
                        type="button"
                        disabled={currentSiblingPos <= 0}
                        onClick={() => onSwitchBranch(siblings[currentSiblingPos - 1])}
                        className="p-0.5 cursor-pointer disabled:opacity-35"
                      >
                        <ChevronLeft className="h-3 w-3" />
                      </button>
                      <span>
                        {currentSiblingPos + 1}/{siblings.length}
                      </span>
                      <button
                        type="button"
                        disabled={currentSiblingPos >= siblings.length - 1}
                        onClick={() => onSwitchBranch(siblings[currentSiblingPos + 1])}
                        className="p-0.5 cursor-pointer disabled:opacity-35"
                      >
                        <ChevronRight className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditDraft(msg.content);
                      setIsEditingUser(true);
                    }}
                    className="inline-flex items-center gap-0.5 text-[10px] cursor-pointer hover:underline"
                    title={locale === "vi" ? "Chỉnh sửa & rẽ nhánh" : "Edit & branch"}
                  >
                    <Pencil className="h-2.5 w-2.5" />
                    <span>{locale === "vi" ? "Sửa" : "Edit"}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="group/assistant w-full space-y-1.5 py-0.5">
      <div className="flex items-center gap-2 text-[11px]">
        <span
          className="inline-flex h-5 w-5 items-center justify-center rounded-full shrink-0"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <Sparkles className="h-3 w-3" />
        </span>
        <span
          className="font-semibold"
          style={{ color: "var(--text-primary)" }}
        >
          PageWise AI
        </span>
        {meta?.model && (
          <span
            className="truncate font-mono text-[10px] opacity-70"
            style={{ color: "var(--text-muted)" }}
          >
            {meta.model}
          </span>
        )}
      </div>

      <div className="pl-7 chat-prose text-[13.5px] leading-[1.7] min-w-0">
        {showTimeline && (
          <AgenticTimeline
            parts={parts}
            isStreaming={isActivelyStreamingThis}
            hasFinalAnswer={Boolean(msg.content.trim())}
            locale={locale}
          />
        )}

        {codeExecParts.map((cp) => (
          <CodeExecutionBlock key={cp.id} part={cp} locale={locale} />
        ))}

        {taskPlanParts.map((tp) => (
          <TaskPlanCard key={tp.id} part={tp} />
        ))}

        {msg.content ? (
          <RichMarkdown
            content={msg.content}
            enableUnitLinks
            onNavigateUnit={(unitIndex) => {
              const matched = msg.citations?.find(
                (c) => c.unitIndex === unitIndex
              );
              onNavigate(unitIndex, matched?.snippet);
            }}
            enableRichBlocks
            bare
          />
        ) : isActivelyStreamingThis && !showTimeline ? (
          <div
            className="flex items-center gap-2 py-1 text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            <span
              className="pw-thinking-dot inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: "var(--accent)" }}
            />
            <span>
              {locale === "vi" ? "Đang phản hồi..." : "Responding..."}
            </span>
          </div>
        ) : null}

        {onOpenArtifact && canvasArtifacts.length > 0 && (
          <div className="my-2.5 grid grid-cols-1 gap-2 not-prose">
            {canvasArtifacts.map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => onOpenArtifact(art)}
                className="group flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2 text-left text-xs transition-all cursor-pointer hover:border-[var(--accent)] hover:shadow-xs"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-primary)",
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl shrink-0"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    <Layers className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{art.title}</div>
                    <div
                      className="text-[10.5px] flex items-center gap-1.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="font-mono uppercase">{art.codeLang}</span>
                      <span>·</span>
                      <span>
                        {locale === "vi" ? "Mở Artifact" : "Open Artifact"}
                      </span>
                    </div>
                  </div>
                </div>
                <PanelRightOpen
                  className="h-4 w-4 shrink-0 opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100"
                  style={{ color: "var(--accent)" }}
                />
              </button>
            ))}
          </div>
        )}

        {inlineArtifacts.map((art) => (
          <ArtifactPreviewCard key={art.id} artifact={art} locale={locale} />
        ))}

        {generatedFileParts.map((gf) => (
          <GeneratedFileCard
            key={gf.id}
            part={gf}
            locale={locale}
            onOpenArtifact={onOpenArtifact}
            onOpenGeneratedFile={onOpenGeneratedFile}
          />
        ))}

        {actionCardParts.map((ac) => (
          <ChatActionCard
            key={ac.id}
            part={ac}
            documentId={documentId}
            locale={locale}
            messageId={msg.id}
            streaming={isActivelyStreamingThis}
            autoApproveSafeWrites={autoApproveSafeWrites}
            onCreateBookmark={onCreateBookmark}
            onFlashcardsSaved={onFlashcardsSaved}
            onHighlightSaved={onHighlightSaved}
            onNavigate={onNavigate}
            onOpenNote={onOpenNote}
          />
        ))}

        {sourcesPart && (
          <WebSourcesBar
            sources={sourcesPart.sources}
            searchQueries={sourcesPart.searchQueries}
            locale={locale}
          />
        )}

        {msg.meta?.warnings && msg.meta.warnings.length > 0 && (
          <div
            className="mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] space-y-0.5"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            {msg.meta.warnings.map((w, wIdx) => (
              <p key={wIdx}>⚠ {w}</p>
            ))}
          </div>
        )}

        {(msg.content || actionCardParts.length > 0 || codeExecParts.length > 0) &&
          !isActivelyStreamingThis && (
            <div
              className="mt-2.5 pt-2 border-t space-y-2 not-prose"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {siblings.length > 1 && onSwitchBranch && currentSiblingPos >= 0 && (
                    <span
                      className="inline-flex items-center gap-0.5 text-[10.5px] pr-1 font-medium"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <button
                        type="button"
                        disabled={currentSiblingPos <= 0 || streaming}
                        onClick={() =>
                          onSwitchBranch(siblings[currentSiblingPos - 1])
                        }
                        className="p-0.5 cursor-pointer disabled:opacity-30"
                        title={locale === "vi" ? "Phản hồi trước" : "Previous response"}
                      >
                        <ChevronLeft className="h-3 w-3" />
                      </button>
                      <span>{currentSiblingPos + 1}/{siblings.length}</span>
                      <button
                        type="button"
                        disabled={
                          currentSiblingPos >= siblings.length - 1 || streaming
                        }
                        onClick={() =>
                          onSwitchBranch(siblings[currentSiblingPos + 1])
                        }
                        className="p-0.5 cursor-pointer disabled:opacity-30"
                        title={locale === "vi" ? "Phản hồi tiếp theo" : "Next response"}
                      >
                        <ChevronRight className="h-3 w-3" />
                      </button>
                    </span>
                  )}

                  {msg.citations?.slice(0, 5).map((c, cIdx) => {
                    const isPreviewing =
                      previewCitation?.unitIndex === c.unitIndex;
                    return (
                      <button
                        key={`${msg.id}-${c.unitIndex}-${cIdx}`}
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

                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(msg.content).catch(() => {});
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer hover:opacity-80"
                    style={{
                      color: copied ? "var(--accent)" : "var(--text-muted)",
                    }}
                    title="Copy Markdown"
                  >
                    {copied ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copied && <span>{copiedLabel}</span>}
                  </button>

                  {canRegenerateThis && (
                    <div ref={retryMenuRef} className="relative inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => onRegenerate?.(msg.id)}
                        className="inline-flex items-center gap-0.5 rounded-l-md px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer hover:opacity-80"
                        style={{ color: "var(--text-muted)" }}
                        title={regenerateLabel}
                      >
                        <RefreshCw className="h-3 w-3" />
                      </button>
                      {providers.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setRetryMenuOpen((v) => !v)}
                            className="inline-flex items-center rounded-r-md px-0.5 py-0.5 cursor-pointer hover:opacity-80"
                            style={{ color: "var(--text-muted)" }}
                            title={
                              locale === "vi"
                                ? "Thử lại bằng model khác"
                                : "Retry with another model"
                            }
                          >
                            <ChevronDown className="h-2.5 w-2.5" />
                          </button>
                          {retryMenuOpen && (
                            <div
                              className="absolute bottom-full right-0 mb-1.5 z-30 min-w-[180px] rounded-xl border p-1 shadow-xl text-xs"
                              style={{
                                backgroundColor: "var(--bg-elevated)",
                                borderColor: "var(--border-strong)",
                              }}
                            >
                              <div
                                className="px-2 py-1 text-[10px] font-semibold uppercase"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {locale === "vi"
                                  ? "Thử lại bằng model"
                                  : "Retry with model"}
                              </div>
                              {providers.map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => {
                                    setRetryMenuOpen(false);
                                    onRegenerate?.(msg.id, p.id);
                                  }}
                                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] cursor-pointer hover:opacity-85"
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  <span className="truncate font-medium">{p.name}</span>
                                  <span
                                    className="truncate max-w-[85px] font-mono text-[9.5px]"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {p.model}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {onSaveToNote &&
                    !actionCardParts.some((p) => p.data.kind === "create_note") && (
                      <SaveReplyButton
                        locale={locale}
                        title={prevUserPrompt.slice(0, 80) || "AI Note"}
                        messageId={msg.id}
                        savedNoteId={msg.meta?.savedNoteId}
                        documentId={documentId || null}
                        content={msg.content}
                        unitIndex={msg.citations?.[0]?.unitIndex || currentUnit}
                        label={saveToNoteLabel}
                        savedLabel={savedToNoteLabel}
                        onSave={onSaveToNote}
                        onOpenNote={onOpenNote}
                      />
                    )}

                  <button
                    type="button"
                    onClick={() =>
                      onCreateFlashcardFromText(
                        prevUserPrompt ||
                          (locale === "vi" ? "Câu hỏi học tập" : "Study Question"),
                        msg.content.slice(0, 1200),
                        msg.citations?.[0]?.unitIndex || currentUnit
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer hover:opacity-80"
                    style={{ color: "var(--text-muted)" }}
                    title={flashcardLabel}
                  >
                    <Layers className="h-3 w-3" />
                    <span>{flashcardLabel}</span>
                  </button>
                </div>
              </div>

              {hasUsageMeta && (
                <div
                  className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono opacity-70"
                  style={{ color: "var(--text-muted)" }}
                >
                  {(meta.inputTokens !== undefined ||
                    meta.outputTokens !== undefined) && (
                    <span>
                      {meta.inputTokens ?? 0} in / {meta.outputTokens ?? 0} out
                      {meta.reasoningTokens
                        ? ` (${meta.reasoningTokens} think)`
                        : ""}
                    </span>
                  )}
                  {typeof meta.durationMs === "number" && meta.durationMs > 0 && (
                    <span>{(meta.durationMs / 1000).toFixed(1)}s</span>
                  )}
                </div>
              )}

              {previewCitation && (
                <div
                  className="rounded-lg border p-2.5 text-[11px] space-y-1.5"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="font-semibold truncate"
                      style={{ color: "var(--accent)" }}
                    >
                      {previewCitation.unitLabel}
                      {previewCitation.heading
                        ? ` · ${previewCitation.heading}`
                        : ""}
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
