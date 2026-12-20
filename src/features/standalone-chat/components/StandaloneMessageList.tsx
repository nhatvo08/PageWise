"use client";

import React, { useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Layers,
  Paperclip,
  Pencil,
  RefreshCw,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import {
  AgenticTimeline,
  ChatActionCard,
  SaveReplyButton,
  CodeExecutionBlock,
  detectCanvasArtifactsInMarkdown,
  WebSourcesBar,
  type CanvasArtifact,
  type ChatActionCardPart,
  type ChatCodeExecutionPart,
  type ChatSourcesPart,
} from "@/features/chat";
import {
  DEFAULT_CHAT_APPEARANCE,
  getChatFontCssFamily,
  getChatWidthClass,
  type ChatAppearanceSettings,
  type ChatMessageDensity,
} from "@/features/settings";
import type { StandaloneMessageItem } from "../types";
import { CompareMessagePair } from "./CompareMessagePair";
import { SaveMemoryButton } from "./SaveMemoryButton";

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
  onSaveMemory?: (content: string) => Promise<void>;
}

export const StandaloneMessageList = React.memo(function StandaloneMessageList({
  messages,
  streaming,
  locale,
  density = "comfortable",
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
  onSaveMemory,
}: StandaloneMessageListProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");

  const lastAssistantIdx = messages.reduce(
    (acc, m, idx) => (m.role === "assistant" ? idx : acc),
    -1
  );

  const widthClass = getChatWidthClass(appearance.contentWidth);
  const fontFamily = getChatFontCssFamily(appearance.fontFamily);
  const userUsesAccentFill =
    appearance.accentPreset !== "default" && appearance.messageStyle === "bubble";

  return (
    <div
      className={`mx-auto w-full ${widthClass} px-4 pb-8 ${
        density === "compact" ? "space-y-4 py-3.5" : "space-y-7 py-6"
      }`}
      style={{ fontFamily }}
    >
      {messages.map((msg, idx) => {
        if (msg.role === "user") {
          const siblings = msg.siblingIds ?? [msg.id];
          const siblingPos = siblings.indexOf(msg.id);
          const isEditing = editingId === msg.id;

          return (
            <div
              key={msg.id}
              className={`group/user flex flex-col gap-1.5 ${
                appearance.messageStyle === "flat" ? "items-start" : "items-end"
              }`}
            >
              <div
                className={
                  appearance.messageStyle === "flat"
                    ? "relative w-full rounded-2xl border-l-2 px-4 py-3"
                    : appearance.messageStyle === "card"
                      ? "relative max-w-[88%] rounded-2xl border px-4 py-3 shadow-xs"
                      : "relative max-w-[85%] rounded-3xl border px-4 py-3"
                }
                style={{
                  fontSize: `${appearance.fontSize}px`,
                  lineHeight: appearance.lineHeight,
                  backgroundColor: userUsesAccentFill
                    ? "var(--accent-soft)"
                    : appearance.messageStyle === "flat"
                      ? "var(--bg-secondary)"
                      : "var(--bg-elevated)",
                  borderColor:
                    appearance.messageStyle === "flat" || userUsesAccentFill
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {msg.imageDataUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={msg.imageDataUrl}
                    alt="Attached"
                    className="mb-2.5 max-h-60 rounded-2xl object-contain"
                  />
                )}
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {msg.attachments.map((att) => (
                      <span
                        key={att.id}
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px]"
                        style={{
                          backgroundColor: "var(--bg-primary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <Paperclip className="h-3 w-3" />
                        <span className="max-w-[160px] truncate">
                          {att.name}
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                {isEditing ? (
                  <div className="space-y-2 min-w-[260px] sm:min-w-[360px]">
                    <textarea
                      autoFocus
                      rows={3}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full rounded-xl border p-2.5 text-sm outline-none"
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        color: "var(--text-primary)",
                        borderColor: "var(--border-strong)",
                      }}
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-full px-3 py-1 text-xs cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {locale === "vi" ? "Hủy" : "Cancel"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editDraft.trim()) {
                            onEditMessage(msg.id, editDraft.trim());
                          }
                          setEditingId(null);
                        }}
                        className="rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-foreground)",
                        }}
                      >
                        {locale === "vi" ? "Gửi nhánh mới" : "Send branch"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="whitespace-pre-wrap break-words leading-relaxed">
                    {msg.content}
                  </div>
                )}
              </div>

              {/* User action strip (edit + branch switcher) */}
              {!isEditing && (
                <div
                  className={`flex items-center gap-1.5 pr-1 text-[11px] transition-opacity ${
                    siblings.length > 1
                      ? "opacity-100"
                      : "opacity-100 md:opacity-0 md:group-hover/user:opacity-100 focus-within:opacity-100"
                  }`}
                  style={{ color: "var(--text-muted)" }}
                >
                  {siblings.length > 1 && siblingPos >= 0 && (
                    <div className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={siblingPos <= 0 || streaming}
                        onClick={() => onSwitchBranch(siblings[siblingPos - 1])}
                        className="p-0.5 cursor-pointer disabled:opacity-30"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span className="font-mono text-[10.5px]">
                        {siblingPos + 1}/{siblings.length}
                      </span>
                      <button
                        type="button"
                        disabled={
                          siblingPos >= siblings.length - 1 || streaming
                        }
                        onClick={() => onSwitchBranch(siblings[siblingPos + 1])}
                        className="p-0.5 cursor-pointer disabled:opacity-30"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  {!streaming && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(msg.id);
                        setEditDraft(msg.content);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
                      title={
                        locale === "vi"
                          ? "Chỉnh sửa & rẽ nhánh"
                          : "Edit & branch"
                      }
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        }

        // Compare Mode side-by-side pair
        if (msg.compareSiblings && msg.compareSiblings.length >= 2) {
          return (
            <CompareMessagePair
              key={msg.meta?.compareGroupId || msg.id}
              activeMessageId={msg.id}
              siblings={msg.compareSiblings}
              streaming={streaming && idx === lastAssistantIdx}
              locale={locale}
              documentId={documentId}
              autoApproveSafeWrites={autoApproveSafeWrites}
              ttsSupported={ttsSupported}
              speakingId={speakingId}
              onToggleSpeak={onToggleSpeak}
              onSelectWinner={onSwitchBranch}
              onOpenArtifact={onOpenArtifact}
            />
          );
        }

        // Standard Assistant Message
        const parts = msg.parts ?? [];
        const hasTimelineParts = parts.some(
          (p) =>
            (p.type === "reasoning" && p.text.trim()) ||
            p.type === "tool-invocation"
        );
        const codeExecs = parts.filter(
          (p): p is ChatCodeExecutionPart => p.type === "code-execution"
        );
        const sources = parts.filter(
          (p): p is ChatSourcesPart => p.type === "sources"
        );
        const actionCards = parts.filter(
          (p): p is ChatActionCardPart => p.type === "action-card"
        );
        const canvasArtifacts = detectCanvasArtifactsInMarkdown(
          msg.content,
          `art-${msg.id}`
        );
        const isLast = idx === lastAssistantIdx;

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
              {hasTimelineParts && (
                <AgenticTimeline
                  parts={parts}
                  isStreaming={streaming && isLast}
                  hasFinalAnswer={Boolean(msg.content.trim())}
                  locale={locale}
                  defaultExpanded={appearance.expandThinkingByDefault}
                />
              )}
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
                  <RichMarkdown content={msg.content} />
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

              {/* Clickable Artifact Launch Chips */}
              {canvasArtifacts.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {canvasArtifacts.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => onOpenArtifact(art)}
                      className="inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-medium cursor-pointer transition-all hover:shadow-xs"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-strong)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Layers
                        className="h-3.5 w-3.5"
                        style={{ color: "var(--accent)" }}
                      />
                      <span>{art.title}</span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-mono uppercase"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        {art.codeLang}
                      </span>
                    </button>
                  ))}
                </div>
              )}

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
              {(!streaming || !isLast) && msg.content && (
                <div
                  className={`flex flex-wrap items-center gap-1 pt-1 text-[11px] transition-opacity ${
                    isLast
                      ? "opacity-100"
                      : "opacity-100 md:opacity-0 md:group-hover/assistant:opacity-100 focus-within:opacity-100"
                  }`}
                  style={{ color: "var(--text-muted)" }}
                >
                  {(() => {
                    const siblings = msg.siblingIds ?? [];
                    const pos = siblings.indexOf(msg.id);
                    if (siblings.length <= 1 || pos < 0) return null;
                    return (
                      <div className="inline-flex items-center gap-0.5 pr-1">
                        <button
                          type="button"
                          disabled={pos <= 0 || streaming}
                          onClick={() => onSwitchBranch(siblings[pos - 1])}
                          className="p-0.5 cursor-pointer disabled:opacity-30"
                          title={locale === "vi" ? "Phản hồi trước" : "Previous response"}
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <span className="font-mono text-[10.5px]">
                          {pos + 1}/{siblings.length}
                        </span>
                        <button
                          type="button"
                          disabled={pos >= siblings.length - 1 || streaming}
                          onClick={() => onSwitchBranch(siblings[pos + 1])}
                          className="p-0.5 cursor-pointer disabled:opacity-30"
                          title={locale === "vi" ? "Phản hồi tiếp theo" : "Next response"}
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(msg.content).catch(() => {});
                      setCopiedId(msg.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 cursor-pointer transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  >
                    {copiedId === msg.id ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {copiedId === msg.id
                        ? locale === "vi"
                          ? "Đã chép"
                          : "Copied"
                        : "Copy"}
                    </span>
                  </button>

                  {ttsSupported && (
                    <button
                      type="button"
                      onClick={() => onToggleSpeak(msg.id, msg.content)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 cursor-pointer transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    >
                      {speakingId === msg.id ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {speakingId === msg.id
                          ? locale === "vi"
                            ? "Dừng"
                            : "Stop"
                          : locale === "vi"
                            ? "Đọc"
                            : "Read"}
                      </span>
                    </button>
                  )}

                  {!actionCards.some((p) => p.data.kind === "create_note") && (
                    <SaveReplyButton
                      locale={locale}
                      content={msg.content}
                      documentId={documentId}
                      messageId={msg.id}
                      savedNoteId={msg.meta?.savedNoteId}
                      title={messages.slice(0, idx).reverse().find((m) => m.role === "user")
                        ?.content.slice(0, 80) || "AI Chat"}
                    />
                  )}
                  {onSaveMemory && (
                    <SaveMemoryButton
                      locale={locale}
                      defaultContent={
                        messages
                          .slice(0, idx)
                          .reverse()
                          .find((m) => m.role === "user")?.content ||
                        msg.content
                      }
                      onSave={onSaveMemory}
                    />
                  )}

                  {isLast && (
                    <button
                      type="button"
                      onClick={onRegenerate}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 cursor-pointer transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>
                        {locale === "vi" ? "Tạo lại" : "Regenerate"}
                      </span>
                    </button>
                  )}

                  {appearance.showTokenUsage &&
                  (msg.meta?.durationMs || msg.meta?.totalTokens) ? (
                    <span className="ml-auto font-mono text-[10.5px] opacity-65">
                      {msg.meta.durationMs
                        ? `${(msg.meta.durationMs / 1000).toFixed(1)}s`
                        : ""}
                      {msg.meta.durationMs && msg.meta.totalTokens ? " · " : ""}
                      {msg.meta.totalTokens
                        ? `${msg.meta.totalTokens.toLocaleString()} tok`
                        : ""}
                    </span>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
});
