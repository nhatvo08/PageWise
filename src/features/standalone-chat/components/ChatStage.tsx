"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, ArrowDown, CheckCircle2, Sparkles, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ChatHistory, type CanvasArtifact } from "@/features/chat";
import { useArtifactStudio, type VersionedStudioArtifact } from "@/features/artifacts";
import { getChatWidthClass } from "@/features/settings";
import { useInlineProviderDrawer } from "../hooks/useInlineProviderDrawer";
import { useStandaloneChat } from "../hooks/useStandaloneChat";
import { useVoiceIO } from "../hooks/useVoiceIO";
import { type ChatSettingsTabId } from "./settings/ChatSettingsModal";
import { StandaloneHeader } from "./StandaloneHeader";
import { StandaloneMessageList } from "./StandaloneMessageList";

interface ChatStageProps {
  chat: ReturnType<typeof useStandaloneChat>;
  allArtifacts: VersionedStudioArtifact[];
  artifactsOpen: boolean;
  locale: "vi" | "en";
  setMobileSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  providerDrawer: ReturnType<typeof useInlineProviderDrawer>;
  activeArtifactId: string | null;
  setActiveArtifactId: React.Dispatch<React.SetStateAction<string | null>>;
  setArtifactsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  openSettings: (tab: ChatSettingsTabId) => void;
  isEmptyHero: boolean;
  composerElement: React.JSX.Element;
  stickToBottomRef: React.RefObject<boolean>;
  scrollIfNearBottom: () => void;
  retryLastTurn: () => void;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  handleScroll: () => void;
  t: ReturnType<typeof useApp>["t"];
  voice: ReturnType<typeof useVoiceIO>;
  handleOpenArtifact: (art: CanvasArtifact) => void;
  artifactStudio: ReturnType<typeof useArtifactStudio>;
  showScrollBottom: boolean;
  scrollToBottomSmooth: () => void;
}

export function ChatStage({
  chat, allArtifacts, artifactsOpen, locale, setMobileSidebarOpen, setSidebarOpen,
  providerDrawer, activeArtifactId, setActiveArtifactId, setArtifactsOpen, openSettings, isEmptyHero, composerElement, stickToBottomRef, scrollIfNearBottom,
  retryLastTurn, scrollRef, handleScroll, t, voice, handleOpenArtifact, artifactStudio,
  showScrollBottom, scrollToBottomSmooth,
}: ChatStageProps) {
  return (
    <div
      className="relative flex h-full flex-col min-w-0"
      style={{ backgroundColor: "var(--bg-primary)" }}
    >
      <StandaloneHeader
        providers={chat.providers}
        selectedProviderId={chat.selectedProviderId}
        compareMode={chat.compareMode}
        compareProviderId={chat.compareProviderId}
        assistants={chat.assistants}
        selectedAssistantId={chat.selectedAssistantId}
        artifactsCount={allArtifacts.length}
        artifactsOpen={artifactsOpen}
        hasMessages={chat.messages.length > 0}
        locale={locale}
        onToggleSidebar={() => {
          if (typeof window !== "undefined" && window.innerWidth < 1024) {
            setMobileSidebarOpen((v) => !v);
          } else {
            setSidebarOpen((v) => !v);
          }
        }}
        onSelectProvider={chat.handleSelectProvider}
        onToggleCompareMode={() => {
          const next = !chat.compareMode;
          chat.setCompareMode(next);
          if (
            next &&
            chat.compareProviderId === chat.selectedProviderId
          ) {
            const alternative = chat.providers.find(
              (p) => p.id !== chat.selectedProviderId
            );
            if (alternative) chat.setCompareProviderId(alternative.id);
          }
        }}
        onSelectCompareProvider={(id) => chat.setCompareProviderId(id)}
        onSelectAssistant={chat.handleSelectAssistant}
        onOpenNewProvider={providerDrawer.openCreate}
        onEditActiveProvider={() => {
          if (chat.activeProvider) providerDrawer.openEdit(chat.activeProvider);
        }}
        onExportMarkdown={chat.exportActiveSessionMarkdown}
        onToggleArtifacts={() => {
          if (!artifactsOpen && allArtifacts.length > 0 && !activeArtifactId) {
            setActiveArtifactId(allArtifacts[allArtifacts.length - 1].id);
          }
          setArtifactsOpen((v) => !v);
        }}
        onOpenSettings={() => {
          openSettings("general");
        }}
      />

      {/* Floating Toast */}
      {chat.statusToast && (
        <div
          className="pointer-events-none absolute left-1/2 top-14 z-30 -translate-x-1/2 flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium shadow-md"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{chat.statusToast}</span>
        </div>
      )}

      {/* Main Stage: Centered Hero on New Chat OR Scrollable Message Stream */}
      {isEmptyHero ? (
        <div data-composer-viewport className="flex-1 overflow-y-auto min-h-0 flex flex-col items-center justify-center-safe px-4 pb-12 pt-4">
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
                  (locale === "vi"
                    ? "Tôi có thể giúp gì cho bạn?"
                    : "What can I help with?")}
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

            {chat.activeAssistant &&
              chat.activeAssistant.starterPrompts.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {chat.activeAssistant.starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => {
                        stickToBottomRef.current = true;
                        void chat.sendMessage(prompt, {
                          onChunk: scrollIfNearBottom,
                        });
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

            {chat.errorMsg && (
              <div
                className="flex items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs"
                style={{
                  backgroundColor: "var(--danger-soft)",
                  color: "var(--danger)",
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span className="break-words">{chat.errorMsg}</span>
                </div>
                {chat.retryFailedTurn && (
                  <button
                    type="button"
                    onClick={retryLastTurn}
                    className="shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    {locale === "vi" ? "Thử lại" : "Retry"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => chat.setErrorMsg(null)}
                  className="cursor-pointer shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Messages Area */}
          <ChatHistory
            sessionId={chat.activeSessionId} messages={chat.messages} locale={locale}
            scrollRef={scrollRef} stickToBottomRef={stickToBottomRef} onScroll={handleScroll}
          >
            {chat.loadingMessages && chat.messages.length === 0 ? (
              <p role="status" className="p-6 text-center text-sm text-[var(--text-muted)]">
                {t("chatLoadingHistory")}
              </p>
            ) : chat.providers.length === 0 && chat.messages.length === 0 ? (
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
                  <p style={{ color: "var(--text-secondary)" }}>
                    {t("noProviderWarning")}
                  </p>
                  <div className="flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={providerDrawer.openCreate}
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
            ) : (
              <StandaloneMessageList
                messages={chat.messages}
                streaming={chat.streaming}
                locale={locale}
                documentId={chat.activeSession?.documentId ?? null}
                autoApproveSafeWrites={Boolean(
                  chat.runtimeOptions.autoApproveSafeWrites ??
                    chat.appSettings.chatAutoApproveSafeWrites
                )}
                density={chat.appSettings.chatMessageDensity}
                appearance={chat.appSettings.chatAppearance}
                ttsSupported={voice.ttsSupported}
                speakingId={voice.speakingId}
                onToggleSpeak={voice.toggleSpeak}
                onRegenerate={() =>
                  void chat.sendMessage("", {
                    regenerate: true,
                    onChunk: scrollIfNearBottom,
                  })
                }
                onEditMessage={(id, next) =>
                  void chat.sendMessage(next, {
                    editMessageId: id,
                    onChunk: scrollIfNearBottom,
                  })
                }
                onSwitchBranch={(id) => void chat.handleSwitchBranch(id)}
                onOpenArtifact={handleOpenArtifact}
                onOpenGeneratedFile={artifactStudio.openGeneratedFile}
                onOpenAttachment={(att) =>
                  artifactStudio.openAttachmentFile(att.url, att.name)
                }
                onSaveMemory={chat.handleSaveMemory}
              />
            )}

            {chat.errorMsg && (
              <div className="mx-auto max-w-3xl px-4 pb-4">
                <div
                  className="flex items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs"
                  style={{
                    backgroundColor: "var(--danger-soft)",
                    color: "var(--danger)",
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span className="break-words">{chat.errorMsg}</span>
                  </div>
                  {chat.retryFailedTurn && (
                    <button
                      type="button"
                      onClick={retryLastTurn}
                      className="shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      {locale === "vi" ? "Thử lại" : "Retry"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => chat.setErrorMsg(null)}
                    className="cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </ChatHistory>

          {/* Floating Scroll-to-Bottom Button */}
          {showScrollBottom && chat.messages.length > 0 && (
            <div className="pointer-events-none relative h-0">
              <button
                type="button"
                onClick={scrollToBottomSmooth}
                className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-md cursor-pointer transition-transform hover:scale-105"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                title={locale === "vi" ? "Cuộn xuống cuối" : "Scroll to bottom"}
              >
                <ArrowDown className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Bottom Composer */}
          {composerElement}
        </>
      )}
    </div>
  );
}
