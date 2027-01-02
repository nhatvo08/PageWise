"use client";

import React from "react";
import { HelpCircle, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem, NoteItem } from "@/contracts";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import { useChatSession } from "../hooks/useChatSession";
import { useChatQueueAndSteer } from "../hooks/useChatQueueAndSteer";
import { useVoiceIO } from "../hooks/useVoiceIO";
import { useWorkspaceFiles, type UploadableWorkspaceEntry } from "../hooks/useWorkspaceFiles";
import { ChatComposer } from "./ChatComposer";
import { ChatQueueBar } from "./ChatQueueBar";
import { useArtifactStudio } from "@/features/artifacts";

interface ReaderComposerProps {
  chat: ReturnType<typeof useChatSession>;
  videoStudy: boolean;
  currentUnit: number;
  currentUnitLabel: string | undefined;
  units: UnitOption[];
  toc: TocItem[];
  notes: NoteItem[];
  highlights: HighlightItem[];
  composerInputRef: React.RefObject<HTMLTextAreaElement | null>;
  canCapturePage: boolean;
  workspaceFiles: ReturnType<typeof useWorkspaceFiles>;
  handleUploadWorkspaceEntries: (entries: UploadableWorkspaceEntry[]) => Promise<void>;
  artifactStudio: ReturnType<typeof useArtifactStudio>;
  stickToBottomRef: React.RefObject<boolean>;
  scrollIfNearBottom: () => void;
}

export function ReaderComposer({
  chat, videoStudy, currentUnit, currentUnitLabel, units, toc, notes, highlights,
  composerInputRef, canCapturePage, workspaceFiles, handleUploadWorkspaceEntries,
  artifactStudio, stickToBottomRef, scrollIfNearBottom,
}: ReaderComposerProps) {
  const { locale, workspaceMode } = useApp();
  const showStudyScaffoldBar = workspaceMode === "study" && !videoStudy;

  const queueCtrl = useChatQueueAndSteer({
    sessionId: chat.activeSessionId,
    streaming: chat.streaming,
    blocked: !chat.ready || chat.uploadingAttachments || workspaceFiles.uploading,
    onSendQueued: (queuedText, claimQueueItem) => {
      stickToBottomRef.current = true;
      return chat.sendMessage(queuedText, { claimQueueItem, queued: true, preserveDraft: true, onStreamChunk: scrollIfNearBottom });
    },
    onStop: chat.handleStopStreaming,
  });

  const voice = useVoiceIO({
    locale,
    onTranscript: (chunk) => {
      chat.setInput((prev) => (prev.trim() ? `${prev.trim()} ${chunk}` : chunk));
    },
  });

  const handleSteerOrQueue = async (mode: "auto" | "queue") => {
    const text = chat.input.trim();
    if (!text) return;
    await queueCtrl.submitWhileStreaming(text, mode, () => chat.setInput(""));
  };

  const handleEscapeHatch = () => {
    stickToBottomRef.current = true;
    const fallbackPrompt =
      locale === "vi"
        ? `Tôi chưa nắm rõ ${currentUnitLabel || `Mục ${currentUnit}`}. Hãy giải thích thẳng ý cốt lõi kèm ví dụ trực quan.`
        : `I don't know ${currentUnitLabel || `Unit ${currentUnit}`} yet. Please explain the core concept directly with a clear example.`;
    void chat.sendMessage(chat.input.trim() || fallbackPrompt, {
      escapeHatch: true,
      onStreamChunk: scrollIfNearBottom,
    });
  };

  return (
    <div className="flex flex-col">
      {showStudyScaffoldBar && (
        <div
          data-testid="study-scaffold-bar"
          className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-1.5 text-[11px]"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span className="truncate">
              {locale === "vi"
                ? "Chế độ Học tập: Thử dự đoán trước, AI gợi mở theo cấp độ"
                : "Study Mode: Attempt recall first, AI fades hints by mastery"}
            </span>
          </span>
          <button
            type="button"
            disabled={!chat.ready || chat.streaming}
            onClick={handleEscapeHatch}
            data-testid="escape-hatch-btn"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors hover:bg-bg-hover disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <HelpCircle className="h-3 w-3 text-accent" />
            <span>
              {locale === "vi"
                ? "Tôi chưa biết — giải thích thẳng"
                : "Explain directly"}
            </span>
          </button>
        </div>
      )}
      <div className="px-3 pt-1">
        <ChatQueueBar
          queue={queueCtrl.queue}
          full={queueCtrl.full}
          lastSteeredNotice={queueCtrl.lastSteeredNotice}
          locale={locale}
          onEdit={queueCtrl.editQueued}
          onRemove={queueCtrl.removeQueued}
          onSendNow={queueCtrl.sendQueuedNow}
          onClearAll={queueCtrl.clearQueue}
        />
      </div>
      <ChatComposer
      sessionReady={chat.ready}
      videoStudy={videoStudy}
      slashCommands={chat.slashCommands}
      scope={chat.scope}
      currentUnit={currentUnit}
      currentUnitLabel={currentUnitLabel}
      units={units}
      toc={toc}
      notes={notes}
      highlights={highlights}
      pinnedContexts={chat.pinnedContexts}
      onAddPinnedContext={chat.addPinnedContext}
      onRemovePinnedContext={chat.removePinnedContext}
      onClearAllPinnedContexts={chat.clearAllPinnedContexts}
      messages={chat.messages}
      contextWindow={
        chat.activeProvider?.options?.contextWindow ??
        chat.activeProvider?.contextWindow ??
        null
      }
      sessionId={chat.activeSessionId || undefined}
      composerInputRef={composerInputRef}
      canCapturePage={canCapturePage}
      pageSnapshot={chat.pageSnapshot}
      pageSnapshotUnit={chat.pageSnapshotUnit}
      capturingPage={chat.capturingPage}
      onCapturePage={chat.handleCaptureCurrentPage}
      onClearPageSnapshot={() => {
        chat.setPageSnapshot(null);
        chat.setPageSnapshotUnit(null);
      }}
      includeNotes={chat.includeNotes}
      attachedSelection={chat.attachedSelection}
      attachedImage={chat.attachedImage}
      attachments={chat.attachments}
      uploadingAttachments={chat.uploadingAttachments}
      onUploadFiles={(files) => void chat.handleUploadAttachments(files)}
      onRemoveAttachment={chat.removeAttachment}
      workspaceFiles={workspaceFiles.files}
      workspaceUploading={workspaceFiles.uploading}
      workspaceNotice={workspaceFiles.notice}
      onUploadWorkspaceEntries={(entries) =>
        void handleUploadWorkspaceEntries(entries)
      }
      onOpenWorkspaceFile={(file) =>
        artifactStudio.openWorkspaceFile(file.id, file.relativePath)
      }
      onRemoveWorkspaceFile={(id) => void workspaceFiles.removeFile(id)}
      onClearWorkspaceNotice={workspaceFiles.clearNotice}
      input={chat.input}
      streaming={chat.streaming}
      capabilities={chat.activeProvider?.capabilities}
      providerDefaults={
        chat.activeProvider
          ? {
              temperature: chat.activeProvider.temperature,
              maxTokens: chat.activeProvider.maxTokens,
            }
          : undefined
      }
      runtimeOptions={chat.runtimeOptions}
      customSystemPrompt={chat.customSystemPrompt}
      onChangeRuntimeOptions={chat.handleUpdateRuntimeOptions}
      onChangeCustomSystemPrompt={chat.handleUpdateCustomSystemPrompt}
      onScopeChange={chat.handleScopeChange}
      onToggleIncludeNotes={() => chat.setIncludeNotes((v) => !v)}
      onClearSelection={chat.handleClearSelection}
      onAttachImage={chat.setAttachedImage}
      onClearImage={() => chat.setAttachedImage(null)}
      onInputChange={chat.setInput}
      onSend={() => {
        stickToBottomRef.current = true;
        void chat.sendMessage(chat.input, {
          onStreamChunk: scrollIfNearBottom,
        });
      }}
      onSteerOrQueue={(mode) => void handleSteerOrQueue(mode)}
      sttSupported={voice.sttSupported}
      listening={voice.listening}
      onToggleListening={voice.toggleListening}
      onStop={chat.handleStopStreaming}
    />
    </div>
  );
}
