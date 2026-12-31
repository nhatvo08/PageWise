"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Layers, Sparkles, PanelRightOpen } from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import type { BookmarkItem, NoteItem } from "@/contracts";
import type {
  ChatActionCardPart, ChatAskQuestionPart, ChatAttachmentItem, ChatCitation,
  ChatCodeExecutionPart, ChatGeneratedFilePart, ChatInteractivePlanPart,
  ChatMessageItem, ChatProviderOption, ChatSourcesPart, ChatTaskPlanPart,
} from "../schemas";
import { hasTimelineParts } from "../message-parts";
import { AgenticTimeline } from "./AgenticTimeline";
import { AskQuestionCard } from "./AskQuestionCard";
import { CodeExecutionBlock } from "./CodeExecutionBlock";
import { GeneratedFileCard } from "./GeneratedFileCard";
import { InteractivePlanCard } from "./InteractivePlanCard";
import { TaskPlanCard } from "./TaskPlanCard";
import { WebSourcesBar } from "./WebSourcesBar";
import { ChatActionCard } from "./ChatActionCard";
import { ArtifactPreviewCard, detectArtifactsInMarkdown, type CanvasArtifact } from "./ArtifactPreviewCard";
import { detectStudioArtifactsInMarkdown, studioChatText } from "@/features/artifacts";
import { UserMessage } from "./UserMessage";
import { AssistantActions } from "./AssistantActions";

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

const DIRECT_CANVAS_KINDS = new Set(["html", "svg", "mermaid", "csv", "json"]);

function extractCanvasArtifacts(
  msg: ChatMessageItem,
  isActivelyStreamingThis: boolean
): CanvasArtifact[] {
  if (msg.role !== "assistant" || !msg.content) return [];
  return detectStudioArtifactsInMarkdown(msg.content, {
    idPrefix: `${msg.id}:art`,
    allowUnclosed: isActivelyStreamingThis,
  }).map((a) => ({
    id: a.id,
    title: a.title,
    language: DIRECT_CANVAS_KINDS.has(a.kind)
      ? (a.kind as CanvasArtifact["language"])
      : "code",
    codeLang: a.kind === "react" ? "react" : a.codeLang,
    code: a.code,
  }));
}

function partitionMessageParts(parts: NonNullable<ChatMessageItem["parts"]>) {
  return {
    showTimeline: hasTimelineParts(parts),
    codeExecParts: parts.filter((p): p is ChatCodeExecutionPart => p.type === "code-execution"),
    sourcesPart: parts.find((p): p is ChatSourcesPart => p.type === "sources"),
    actionCardParts: parts.filter((p): p is ChatActionCardPart => p.type === "action-card"),
    generatedFileParts: parts.filter((p): p is ChatGeneratedFilePart => p.type === "generated-file"),
    taskPlanParts: parts.filter((p): p is ChatTaskPlanPart => p.type === "task-plan"),
    askQuestionParts: parts.filter((p): p is ChatAskQuestionPart => p.type === "ask-question"),
    planProposalParts: parts.filter((p): p is ChatInteractivePlanPart => p.type === "plan-proposal"),
  };
}

function AssistantHeader({
  model,
  routedTier,
  routedReason,
}: {
  model?: string;
  routedTier?: "fast" | "balanced" | "deep";
  routedReason?: string;
}) {
  return (
    <div className="flex items-center gap-2 text-[11px]">
      <span
        className="inline-flex h-5 w-5 items-center justify-center rounded-full shrink-0"
        style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
      >
        <Sparkles className="h-3 w-3" />
      </span>
      <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
        PageWise AI
      </span>
      {model && (
        <span
          className="truncate font-mono text-[10px] opacity-70"
          style={{ color: "var(--text-muted)" }}
        >
          {model}
        </span>
      )}
      {routedTier && (
        <span
          title={routedReason}
          className="rounded-full px-1.5 py-0.5 text-[9.5px] font-medium shrink-0"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          {`Auto · ${routedTier}`}
        </span>
      )}
    </div>
  );
}

function CanvasArtifactButtons({
  artifacts, locale, onOpenArtifact,
}: {
  artifacts: CanvasArtifact[];
  locale: "vi" | "en";
  onOpenArtifact: (artifact: CanvasArtifact) => void;
}) {
  return (
    <div className="my-2.5 grid grid-cols-1 gap-2 not-prose">
      {artifacts.map((art) => (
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
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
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
                <span>{locale === "vi" ? "Mở Artifact" : "Open Artifact"}</span>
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
  );
}

function MessageWarnings({ warnings }: { warnings: string[] }) {
  return (
    <div
      className="mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] space-y-0.5"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-muted)",
      }}
    >
      {warnings.map((w, wIdx) => (
        <p key={wIdx}>⚠ {w}</p>
      ))}
    </div>
  );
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
  const [previewCitation, setPreviewCitation] = useState<ChatCitation | null>(null);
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

  const navigateToCitation = useCallback((unitIndex: number) => {
    const matched = msg.citations?.find((c) => c.unitIndex === unitIndex);
    onNavigate(unitIndex, matched?.snippet);
  }, [msg.citations, onNavigate]);

  const canvasArtifacts = useMemo(
    () => extractCanvasArtifacts(msg, isActivelyStreamingThis),
    [isActivelyStreamingThis, msg]
  );

  const inlineArtifacts = useMemo(
    () =>
      !onOpenArtifact && msg.role === "assistant" && !isActivelyStreamingThis && msg.content
        ? detectArtifactsInMarkdown(msg.content)
        : [],
    [isActivelyStreamingThis, msg.content, msg.role, onOpenArtifact]
  );

  const siblings = msg.siblingIds ?? [];
  const currentSiblingPos = siblings.indexOf(msg.id);
  const parts = msg.parts ?? [];
  const {
    showTimeline, codeExecParts, sourcesPart, actionCardParts, generatedFileParts,
    taskPlanParts, askQuestionParts, planProposalParts,
  } = partitionMessageParts(parts);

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
      <UserMessage {...{
        msg, onOpenAttachment, locale, isEditingUser, editDraft, setEditDraft,
        setIsEditingUser, onEditMessage, streaming, onSwitchBranch,
      }} />
    );
  }

  return (
    <div className="group/assistant w-full space-y-1.5 py-0.5">
      <AssistantHeader
        model={meta?.model}
        routedTier={meta?.routedTier}
        routedReason={meta?.routedReason}
      />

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

        {askQuestionParts.map((qp) => (
          <AskQuestionCard key={qp.id} part={qp} locale={locale} />
        ))}

        {planProposalParts.map((pp) => (
          <InteractivePlanCard key={pp.id} part={pp} locale={locale} />
        ))}

        {msg.content ? (
          <RichMarkdown
            content={onOpenArtifact && canvasArtifacts.length ? studioChatText(msg.content) : msg.content}
            enableUnitLinks
            onNavigateUnit={navigateToCitation}
            webSources={sourcesPart?.sources}
            enableRichBlocks
            bare
          />
        ) : isActivelyStreamingThis && !showTimeline ? (
          <div className="flex items-center gap-2 py-1 text-xs" style={{ color: "var(--text-muted)" }}>
            <span
              className="pw-thinking-dot inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: "var(--accent)" }}
            />
            <span>{locale === "vi" ? "Đang phản hồi..." : "Responding..."}</span>
          </div>
        ) : null}

        {onOpenArtifact && canvasArtifacts.length > 0 && (
          <CanvasArtifactButtons
            artifacts={canvasArtifacts}
            locale={locale}
            onOpenArtifact={onOpenArtifact}
          />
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
          <MessageWarnings warnings={msg.meta.warnings} />
        )}

        <AssistantActions {...{
          msg, actionCardParts, codeExecParts, isActivelyStreamingThis, siblings,
          onSwitchBranch, currentSiblingPos, streaming, locale, previewCitation,
          setPreviewCitation, setCopied, copied, copiedLabel, canRegenerateThis, retryMenuRef,
          onRegenerate, regenerateLabel, providers, setRetryMenuOpen, retryMenuOpen,
          onSaveToNote, prevUserPrompt, documentId, currentUnit, saveToNoteLabel,
          savedToNoteLabel, onOpenNote, onCreateFlashcardFromText, flashcardLabel,
          hasUsageMeta, meta, onNavigate, jumpLabel,
        }} />
      </div>
    </div>
  );
});
