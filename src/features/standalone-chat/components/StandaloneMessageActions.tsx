"use client";

import { Check, ChevronLeft, ChevronRight, Copy, RefreshCw, Volume2, VolumeX } from "lucide-react";
import { SaveReplyButton, type ChatActionCardPart } from "@/features/chat";
import { type ChatAppearanceSettings } from "@/features/settings";
import type { StandaloneMessageItem } from "../types";
import { SaveMemoryButton } from "./SaveMemoryButton";

interface StandaloneMessageActionsProps {
  streaming: boolean;
  isLast: boolean;
  msg: StandaloneMessageItem;
  onSwitchBranch: (targetMessageId: string) => void;
  locale: 'vi' | 'en';
  setCopiedId: (id: string | null) => void;
  copied: boolean;
  ttsSupported: boolean;
  onToggleSpeak: (id: string, text: string) => void;
  speakingId: string | null;
  actionCards: ChatActionCardPart[];
  documentId: string | null | undefined;
  previousPrompt: string;
  onSaveMemory: ((content: string) => Promise<void>) | undefined;
  onRegenerate: () => void;
  appearance: ChatAppearanceSettings;
}

export function StandaloneMessageActions({
  streaming, isLast, msg, onSwitchBranch, locale, setCopiedId, copied, ttsSupported,
  onToggleSpeak, speakingId, actionCards, documentId, previousPrompt, onSaveMemory,
  onRegenerate, appearance,
}: StandaloneMessageActionsProps) {
  return (
    <>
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
            {copied ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>
              {copied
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
              title={previousPrompt.slice(0, 80) || "AI Chat"}
            />
          )}
          {onSaveMemory && (
            <SaveMemoryButton
              locale={locale}
              defaultContent={previousPrompt || msg.content}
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

          {msg.meta?.routedTier && (
            <span
              title={msg.meta.routedReason}
              className="rounded-full px-1.5 py-0.5 text-[10px] font-medium"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              {`Auto · ${msg.meta.routedTier}`}
            </span>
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
              {typeof msg.meta.estimatedCostUsd === "number" && msg.meta.estimatedCostUsd > 0
                ? ` · $${msg.meta.estimatedCostUsd < 0.01 ? msg.meta.estimatedCostUsd.toFixed(4) : msg.meta.estimatedCostUsd.toFixed(2)}`
                : ""}
            </span>
          ) : null}
        </div>
      )}
    </>
  );
}
