"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, Sparkles, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { getChatWidthClass } from "@/features/settings";
import { useStandaloneChat } from "../hooks/useStandaloneChat";
import { StarterPlaybooksStrip } from "./StarterPlaybooksStrip";

interface ChatStageErrorBannerProps {
  errorMsg: string;
  retryFailedTurn: boolean;
  locale: "vi" | "en";
  onRetry: () => void;
  onDismiss: () => void;
}

export function ChatStageErrorBanner({
  errorMsg,
  retryFailedTurn,
  locale,
  onRetry,
  onDismiss,
}: ChatStageErrorBannerProps) {
  return (
    <div
      className="flex items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs"
      style={{
        backgroundColor: "var(--danger-soft)",
        color: "var(--danger)",
      }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span className="break-words">{errorMsg}</span>
      </div>
      {retryFailedTurn && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
        >
          {locale === "vi" ? "Thử lại" : "Retry"}
        </button>
      )}
      <button type="button" onClick={onDismiss} className="cursor-pointer shrink-0">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

interface EmptyHeroViewProps {
  chat: ReturnType<typeof useStandaloneChat>;
  locale: "vi" | "en";
  composerElement: React.JSX.Element;
  stickToBottomRef: React.RefObject<boolean>;
  scrollIfNearBottom: () => void;
  retryLastTurn: () => void;
}

export function EmptyHeroView({
  chat,
  locale,
  composerElement,
  stickToBottomRef,
  scrollIfNearBottom,
  retryLastTurn,
}: EmptyHeroViewProps) {
  return (
    <div
      data-composer-viewport
      className="flex-1 overflow-y-auto pw-chat-scroll min-h-0 flex flex-col items-center justify-center-safe px-4 pb-12 pt-4"
    >
      <div
        className={`w-full shrink-0 ${getChatWidthClass(chat.appSettings.chatAppearance.contentWidth)} space-y-6`}
      >
        <div className="text-center space-y-2.5">
          <div
            className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <Sparkles className="h-5 w-5" />
          </div>
          <h1
            className="text-2xl sm:text-[28px] font-semibold tracking-tight"
            style={{ color: "var(--text-primary)" }}
          >
            {chat.activeAssistant?.name ||
              (locale === "vi" ? "Tôi có thể giúp gì cho bạn?" : "What can I help with?")}
          </h1>
          {chat.activeAssistant?.description && (
            <p
              className="text-sm max-w-lg mx-auto leading-relaxed"
              style={{ color: "var(--text-muted)" }}
            >
              {chat.activeAssistant.description}
            </p>
          )}
        </div>

        {composerElement}

        {chat.activeAssistant && chat.activeAssistant.starterPrompts.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {chat.activeAssistant.starterPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => {
                  stickToBottomRef.current = true;
                  void chat.sendMessage(prompt, { preserveDraft: true, onChunk: scrollIfNearBottom });
                }}
                className="max-w-xs truncate rounded-full border px-3.5 py-2 text-xs transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
                style={{
                  backgroundColor: "transparent",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                title={prompt}
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        <StarterPlaybooksStrip
          locale={locale}
          onActivatePlaybook={(card) => {
            chat.setInput(card.starterPrompt);
            if (typeof window !== "undefined") {
              window.dispatchEvent(new Event("pagewise:plugins-changed"));
            }
          }}
        />

        {chat.errorMsg && (
          <ChatStageErrorBanner
            errorMsg={chat.errorMsg}
            retryFailedTurn={Boolean(chat.retryFailedTurn)}
            locale={locale}
            onRetry={retryLastTurn}
            onDismiss={() => chat.setErrorMsg(null)}
          />
        )}
      </div>
    </div>
  );
}

export function NoProviderEmptyState({
  t,
  onOpenCreate,
}: {
  t: ReturnType<typeof useApp>["t"];
  onOpenCreate: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg px-4 pt-16">
      <div
        className="rounded-3xl border p-6 text-sm space-y-4 text-center shadow-xs"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <Sparkles className="h-6 w-6" />
        </div>
        <p style={{ color: "var(--text-secondary)" }}>{t("noProviderWarning")}</p>
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onOpenCreate}
            className="rounded-full px-5 py-2 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            {t("addProvider")}
          </button>
          <Link
            href="/settings"
            className="rounded-full border px-4 py-2 text-xs font-medium transition-colors hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {t("goToSettings")} →
          </Link>
        </div>
      </div>
    </div>
  );
}
