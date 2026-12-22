"use client";

import React from "react";
import type { HighlightItem, NoteItem } from "@/contracts";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import { useChatSession } from "../hooks/useChatSession";
import { useWorkspaceFiles, type UploadableWorkspaceEntry } from "../hooks/useWorkspaceFiles";
import { ChatComposer } from "./ChatComposer";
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
  return (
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
      onStop={chat.handleStopStreaming}
    />
  );
}
