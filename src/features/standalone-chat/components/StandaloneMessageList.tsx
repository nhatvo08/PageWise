"use client";

import { useEventCallback } from "@/shared/useEventCallback";
import React, { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import {
  indexConversation, AgenticTimeline, AskQuestionCard, hasTimelineParts, InteractivePlanCard,
  TaskPlanCard, ChatActionCard, CodeExecutionBlock, GeneratedFileCard, WebSourcesBar,
  type CanvasArtifact, type ChatActionCardPart, type ChatAskQuestionPart,
  type ChatAttachmentItem, type ChatCodeExecutionPart, type ChatGeneratedFilePart,
  type ChatInteractivePlanPart, type ChatSourcesPart,
} from "@/features/chat";
import { detectStudioArtifactsInMarkdown, studioChatText } from "@/features/artifacts";
import {
  DEFAULT_CHAT_APPEARANCE, getChatFontCssFamily, getChatWidthClass,
  type ChatAppearanceSettings, type ChatMessageDensity,
} from "@/features/settings";
import type { StandaloneMessageItem } from "../types";
import { CompareMessagePair } from "./CompareMessagePair";
import { StandaloneUserMessage } from "./StandaloneUserMessage";
import { StudioActions } from "./StudioActions";
import { StandaloneMessageActions } from "./StandaloneMessageActions";

interface StandaloneMessageListProps {
  messages: StandaloneMessageItem[];
  streaming: boolean;
  locale: "vi" | "en";
  density?: ChatMessageDensity;
  appearance?: ChatAppearanceSettings;
  documentId?: string | null;
  autoApproveSafeWrites?: boolean;
  ttsSupported: boolean;
  speakingId: string | null;
  onToggleSpeak: (id: string, text: string) => void;
  onRegenerate: () => void;
  onEditMessage: (messageId: string, nextText: string) => void;
  onSwitchBranch: (targetMessageId: string) => void;
  onOpenArtifact: (artifact: CanvasArtifact) => void;
  onOpenGeneratedFile?: (part: ChatGeneratedFilePart) => void;
  onOpenAttachment?: (att: ChatAttachmentItem) => void;
  onSaveMemory?: (content: string) => Promise<void>;
  rewindableUserMessageIds?: Set<string>;
  onRequestRewind?: (userMessageId: string) => void;
}

// A draft change must not invalidate every message in the conversation.
export function StandaloneMessageList(props: StandaloneMessageListProps) {
  const generated = useEventCallback((part: ChatGeneratedFilePart) => props.onOpenGeneratedFile?.(part));
  const attachment = useEventCallback((att: ChatAttachmentItem) => props.onOpenAttachment?.(att));
  const regenerate = useEventCallback(props.onRegenerate);
  const edit = useEventCallback(props.onEditMessage);
  const switchBranch = useEventCallback(props.onSwitchBranch);
  const openArtifact = useEventCallback(props.onOpenArtifact);
  const toggleSpeak = useEventCallback(props.onToggleSpeak);
  return (
    <MessageHistory
      {...props}
      onRegenerate={regenerate}
      onEditMessage={edit}
      onSwitchBranch={switchBranch}
      onOpenArtifact={openArtifact}
      onToggleSpeak={toggleSpeak}
      onOpenGeneratedFile={props.onOpenGeneratedFile && generated}
      onOpenAttachment={props.onOpenAttachment && attachment}
    />
  );
}

const MessageHistory = React.memo(function MessageHistory({
  messages, density = "comfortable", appearance = DEFAULT_CHAT_APPEARANCE, ...actions
}: StandaloneMessageListProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");

  const { previousPrompts, lastAssistant } = indexConversation(messages);
  const widthClass = getChatWidthClass(appearance.contentWidth);
  const fontFamily = getChatFontCssFamily(appearance.fontFamily);
  return (
    <div
      className={`mx-auto w-full ${widthClass} px-4 pb-8 ${
        density === "compact" ? "space-y-4 py-3.5" : "space-y-7 py-6"
      }`}
      style={{ fontFamily }}
    >
      {messages.map((msg, idx) => (
        <MessageRow
          key={msg.compareSiblings?.length ? msg.meta?.compareGroupId || msg.id : msg.id}
          {...actions}
          msg={msg}
          appearance={appearance}
          isLast={idx === lastAssistant}
          previousPrompt={previousPrompts[idx]}
          editing={editingId === msg.id}
          editDraft={editingId === msg.id ? editDraft : ""}
          copied={copiedId === msg.id}
          setCopiedId={setCopiedId}
          setEditingId={setEditingId}
          setEditDraft={setEditDraft}
        />
      ))}
    </div>
  );
});

type RowProps = Omit<StandaloneMessageListProps, "messages" | "density"> & {
  msg: StandaloneMessageItem;
  previousPrompt: string;
  isLast: boolean;
  copied: boolean;
  editing: boolean;
  editDraft: string;
  setCopiedId: (id: string | null) => void;
  setEditingId: (id: string | null) => void;
  setEditDraft: (value: string) => void;
};

const MessageRow = React.memo(function MessageRow({
  msg, previousPrompt, isLast, copied, editing, editDraft, setCopiedId, setEditingId, setEditDraft,
  streaming,
  locale,
  appearance = DEFAULT_CHAT_APPEARANCE,
  documentId,
  autoApproveSafeWrites = false,
  ttsSupported,
  speakingId,
  onToggleSpeak,
  onRegenerate,
  onEditMessage,
  onSwitchBranch,
  onOpenArtifact,
  onOpenGeneratedFile,
  onOpenAttachment,
  onSaveMemory,
  rewindableUserMessageIds,
  onRequestRewind,
}: RowProps) {
  const userUsesAccentFill =
    appearance.accentPreset !== "default" && appearance.messageStyle === "bubble";
  const isCompare = Boolean(msg.compareSiblings && msg.compareSiblings.length >= 2);
  const isStandardAssistant = msg.role !== "user" && !isCompare;
  const isActivelyStreaming = streaming && isLast;
  const parts = useMemo(() => (isStandardAssistant ? msg.parts ?? [] : []), [isStandardAssistant, msg.parts]);
  const { codeExecs, sources, actionCards, generatedFiles, showTimeline } = useMemo(() => ({
    codeExecs: parts.filter((p): p is ChatCodeExecutionPart => p.type === "code-execution"),
    sources: parts.filter((p): p is ChatSourcesPart => p.type === "sources"),
    actionCards: parts.filter((p): p is ChatActionCardPart => p.type === "action-card"),
    generatedFiles: parts.filter((p): p is ChatGeneratedFilePart => p.type === "generated-file"),
    showTimeline: hasTimelineParts(parts),
  }), [parts]);
  const studioArtifacts = useMemo(
    () =>
      isStandardAssistant && msg.content
        ? detectStudioArtifactsInMarkdown(msg.content, {
            idPrefix: `${msg.id}:art`,
            allowUnclosed: isActivelyStreaming,
          })
        : [],
    [isStandardAssistant, msg.content, msg.id, isActivelyStreaming]
  );
  const renderedContent = useMemo(
    () =>
      isStandardAssistant && studioArtifacts.length
        ? studioChatText(msg.content)
        : msg.content,
    [isStandardAssistant, msg.content, studioArtifacts.length]
  );

  if (msg.role === "user") {
    const isEditing = editing;

    return (
      <StandaloneUserMessage {...{
        appearance, userUsesAccentFill, msg, onOpenAttachment, locale, isEditing, editDraft,
        setEditDraft, setEditingId, onEditMessage, streaming,
        onSwitchBranch,
        canRewind: Boolean(rewindableUserMessageIds?.has(msg.id)),
        onRequestRewind,
      }} />
    );
  }

  // Compare Mode side-by-side pair
  if (isCompare && msg.compareSiblings) {
    return (
      <CompareMessagePair
        key={msg.meta?.compareGroupId || msg.id}
        activeMessageId={msg.id}
        siblings={msg.compareSiblings}
        streaming={isActivelyStreaming}
        locale={locale}
        documentId={documentId}
        autoApproveSafeWrites={autoApproveSafeWrites}
        ttsSupported={ttsSupported}
        speakingId={speakingId}
        onToggleSpeak={onToggleSpeak}
        onSelectWinner={onSwitchBranch}
        onOpenArtifact={onOpenArtifact}
        onOpenGeneratedFile={onOpenGeneratedFile}
      />
    );
  }

  return (
    <div
      key={msg.id}
      className={`group/assistant space-y-2 ${
        appearance.messageStyle === "card"
          ? "rounded-2xl border p-4 shadow-xs"
          : ""
      }`}
      style={
        appearance.messageStyle === "card"
          ? {
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }
          : undefined
      }
    >
      {(appearance.showAvatars || appearance.showModelBadge) && (
        <div className="flex items-center gap-2 text-xs">
          {appearance.showAvatars && (
            <div
              className="flex h-6 w-6 items-center justify-center rounded-full shrink-0"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
            </div>
          )}
          {appearance.showModelBadge && (
            <>
              <span
                className="font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                {msg.meta?.model || msg.meta?.providerName || "AI"}
              </span>
              {msg.meta?.model && msg.meta?.providerName && (
                <span
                  className="text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {msg.meta.providerName}
                </span>
              )}
            </>
          )}
        </div>
      )}

      <div
        className={`${
          appearance.showAvatars && appearance.messageStyle !== "card"
            ? "pl-8"
            : ""
        } space-y-3 min-w-0`}
      >
        {showTimeline && (
          <AgenticTimeline
            parts={parts}
            isStreaming={isActivelyStreaming}
            hasFinalAnswer={Boolean(msg.content.trim())}
            locale={locale}
            defaultExpanded={appearance.expandThinkingByDefault}
          />
        )}
        {parts.map((part) => part.type === "task-plan" && (
          <TaskPlanCard key={part.id} part={part} />
        ))}
        {parts.map((part) => part.type === "ask-question" && (
          <AskQuestionCard key={part.id} part={part as ChatAskQuestionPart} locale={locale} />
        ))}
        {parts.map((part) => part.type === "plan-proposal" && (
          <InteractivePlanCard key={part.id} part={part as ChatInteractivePlanPart} locale={locale} />
        ))}
        {msg.meta?.warnings?.map((warning) => (
          <p key={warning} role="status" className="text-xs break-words text-[var(--text-secondary)]">
            {warning}
          </p>
        ))}
        {codeExecs.map((c) => (
          <CodeExecutionBlock key={c.id} part={c} locale={locale} />
        ))}

        {msg.content ? (
          <div
            className="chat-prose"
            style={{
              fontSize: `${appearance.fontSize}px`,
              lineHeight: appearance.lineHeight,
            }}
          >
            <RichMarkdown
              content={renderedContent}
              webSources={sources.flatMap((s) => s.sources)}
            />
          </div>
        ) : streaming && isLast ? (
          <div
            className="flex items-center gap-2.5 py-2 text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            <span
              className="pw-thinking-dot inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: "var(--accent)" }}
            />
            <span>
              {locale === "vi" ? "Đang phản hồi..." : "Responding..."}
            </span>
          </div>
        ) : null}

        {/* Claude-style Clickable Artifact Cards */}
        {studioArtifacts.length > 0 && (
          <StudioActions {...{ studioArtifacts, onOpenArtifact, locale }} />
        )}

        {/* Clickable Generated Files -> Open directly in Artifact Studio */}
        {generatedFiles.map((gf) => (
          <GeneratedFileCard
            key={gf.id}
            part={gf}
            locale={locale}
            onOpenArtifact={onOpenArtifact}
            onOpenGeneratedFile={onOpenGeneratedFile}
          />
        ))}

        {sources.map((s, i) => (
          <WebSourcesBar
            key={i}
            sources={s.sources}
            searchQueries={s.searchQueries}
            locale={locale}
          />
        ))}

        {actionCards.map((card) => (
          <ChatActionCard
            key={card.id}
            part={card}
            locale={locale}
            messageId={msg.id}
            documentId={documentId ?? undefined}
            streaming={streaming && isLast}
            autoApproveSafeWrites={autoApproveSafeWrites}
          />
        ))}

        {/* Assistant Action Strip (hover-revealed on past turns, always visible on last turn) */}
        <StandaloneMessageActions {...{
          streaming, isLast, msg, onSwitchBranch, locale, setCopiedId, copied, ttsSupported,
          onToggleSpeak, speakingId, actionCards, documentId, previousPrompt, onSaveMemory,
          onRegenerate, appearance,
        }} />
      </div>
    </div>
  );
});
