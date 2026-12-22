"use client";

import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Layers,
  Volume2,
  VolumeX,
} from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import {
  AgenticTimeline,
  hasTimelineParts,
  TaskPlanCard,
  ChatActionCard,
  CodeExecutionBlock,
  GeneratedFileCard,
  WebSourcesBar,
  type CanvasArtifact,
  type ChatCodeExecutionPart,
  type ChatGeneratedFilePart,
  type ChatMessageItem,
  type ChatSourcesPart,
} from "@/features/chat";
import { detectStudioArtifactsInMarkdown } from "@/features/artifacts";

interface CompareMessagePairProps {
  activeMessageId: string;
  siblings: ChatMessageItem[];
  streaming: boolean;
  locale: "vi" | "en";
  documentId?: string | null;
  autoApproveSafeWrites?: boolean;
  ttsSupported: boolean;
  speakingId: string | null;
  onToggleSpeak: (id: string, text: string) => void;
  onSelectWinner: (messageId: string) => void;
  onOpenArtifact?: (artifact: CanvasArtifact) => void;
  onOpenGeneratedFile?: (part: ChatGeneratedFilePart) => void;
}

export const CompareMessagePair = React.memo(function CompareMessagePair({
  activeMessageId,
  siblings,
  streaming,
  locale,
  documentId,
  autoApproveSafeWrites = false,
  ttsSupported,
  speakingId,
  onToggleSpeak,
  onSelectWinner,
  onOpenArtifact,
  onOpenGeneratedFile,
}: CompareMessagePairProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 w-full">
      {siblings.slice(0, 2).map((item, idx) => {
        const isSelected = item.id === activeMessageId;
        const slot = item.meta?.compareSlot ?? (idx === 0 ? "A" : "B");
        const parts = item.parts ?? [];
        const codeExecs = parts.filter(
          (p): p is ChatCodeExecutionPart => p.type === "code-execution"
        );
        const sources = parts.filter(
          (p): p is ChatSourcesPart => p.type === "sources"
        );
        const generatedFiles = parts.filter(
          (p): p is ChatGeneratedFilePart => p.type === "generated-file"
        );
        const slotArtifacts = item.content
          ? detectStudioArtifactsInMarkdown(item.content, {
              idPrefix: `${item.id}:art`,
              allowUnclosed: streaming,
            })
          : [];

        return (
          <div
            key={item.id}
            className="flex flex-col rounded-2xl border p-3.5 transition-colors"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: isSelected
                ? "var(--accent)"
                : "var(--border-subtle)",
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between gap-2 pb-2 mb-2 border-b"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: isSelected
                      ? "var(--accent)"
                      : "var(--bg-secondary)",
                    color: isSelected
                      ? "var(--accent-foreground)"
                      : "var(--text-secondary)",
                  }}
                >
                  {slot}
                </span>
                <span className="text-xs font-semibold truncate">
                  {item.meta?.providerName || "Model"} ·{" "}
                  <span className="font-mono font-normal opacity-80">
                    {item.meta?.model || ""}
                  </span>
                </span>
              </div>

              {!streaming && (
                <button
                  type="button"
                  onClick={() => onSelectWinner(item.id)}
                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors shrink-0"
                  style={{
                    backgroundColor: isSelected
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                    borderColor: isSelected
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: isSelected
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  <span>
                    {isSelected
                      ? locale === "vi"
                        ? "Đang chọn"
                        : "Selected"
                      : locale === "vi"
                        ? "Chọn để tiếp tục"
                        : "Pick to continue"}
                  </span>
                </button>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 text-sm space-y-2 min-w-0">
              {hasTimelineParts(parts) && (
                <AgenticTimeline
                  parts={parts}
                  isStreaming={streaming}
                  hasFinalAnswer={Boolean(item.content.trim())}
                  locale={locale}
                />
              )}
              {parts.map((part) => part.type === "task-plan" && (
                <TaskPlanCard key={part.id} part={part} />
              ))}
              {item.meta?.warnings?.map((warning) => (
                <p key={warning} role="status" className="text-xs break-words text-[var(--text-secondary)]">
                  {warning}
                </p>
              ))}
              {codeExecs.map((c) => (
                <CodeExecutionBlock key={c.id} part={c} locale={locale} />
              ))}

              {item.content ? (
                <div className="chat-prose text-[14px] leading-[1.68]">
                  <RichMarkdown content={item.content} />
                </div>
              ) : streaming ? (
                <div
                  className="flex items-center gap-2.5 py-4 text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span
                    className="pw-thinking-dot inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                  <span>
                    {locale === "vi" ? "Đang tạo câu trả lời..." : "Generating..."}
                  </span>
                </div>
              ) : null}

              {onOpenArtifact && slotArtifacts.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {slotArtifacts.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() =>
                        onOpenArtifact({
                          id: art.id,
                          title: art.title,
                          language:
                            art.kind === "html" ||
                            art.kind === "svg" ||
                            art.kind === "mermaid" ||
                            art.kind === "csv" ||
                            art.kind === "json"
                              ? art.kind
                              : "code",
                          codeLang: art.kind === "react" ? "react" : art.codeLang,
                          code: art.code,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer transition-colors hover:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-strong)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Layers
                        className="h-3 w-3 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <span className="truncate max-w-[170px]">{art.title}</span>
                    </button>
                  ))}
                </div>
              )}

              {generatedFiles.map((gf) => (
                <GeneratedFileCard
                  key={gf.id}
                  part={gf}
                  locale={locale}
                  onOpenArtifact={onOpenArtifact}
                  onOpenGeneratedFile={onOpenGeneratedFile}
                />
              ))}

              {parts.map((part) => part.type === "action-card" && (
                <ChatActionCard
                  key={part.id}
                  part={part}
                  locale={locale}
                  messageId={item.id}
                  documentId={documentId ?? undefined}
                  streaming={streaming}
                  autoApproveSafeWrites={autoApproveSafeWrites}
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
            </div>

            {/* Footer */}
            <div
              className="mt-3 pt-2 border-t flex items-center justify-between gap-2 text-[10.5px]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <div className="flex items-center gap-2 font-mono">
                {item.meta?.durationMs ? (
                  <span>{(item.meta.durationMs / 1000).toFixed(1)}s</span>
                ) : null}
                {item.meta?.totalTokens ? (
                  <span>{item.meta.totalTokens.toLocaleString()} tok</span>
                ) : null}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(item.content).catch(() => {});
                    setCopiedId(item.id);
                    setTimeout(() => setCopiedId(null), 1500);
                  }}
                  className="p-1 rounded cursor-pointer hover:opacity-80"
                  title="Copy"
                >
                  {copiedId === item.id ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </button>
                {ttsSupported && item.content && (
                  <button
                    type="button"
                    onClick={() => onToggleSpeak(item.id, item.content)}
                    className="p-1 rounded cursor-pointer hover:opacity-80"
                    title={locale === "vi" ? "Đọc to" : "Read aloud"}
                  >
                    {speakingId === item.id ? (
                      <VolumeX className="h-3 w-3" />
                    ) : (
                      <Volume2 className="h-3 w-3" />
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
});
