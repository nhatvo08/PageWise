"use client";

import { useWorkspaceFiles, type UploadableWorkspaceEntry } from "@/features/chat";
import { useArtifactStudio } from "@/features/artifacts";
import { useStandaloneChat } from "../hooks/useStandaloneChat";
import { useVoiceIO } from "../hooks/useVoiceIO";
import { StandaloneComposer } from "./StandaloneComposer";

interface RenderComposerArgs {
  chat: ReturnType<typeof useStandaloneChat>;
  locale: "vi" | "en";
  isEmptyHero: boolean;
  workspaceFiles: ReturnType<typeof useWorkspaceFiles>;
  voice: ReturnType<typeof useVoiceIO>;
  handleSend: () => void;
  handleUploadWorkspaceEntries: (entries: UploadableWorkspaceEntry[]) => Promise<void>;
  artifactStudio: ReturnType<typeof useArtifactStudio>;
}

export function renderComposer({
  chat, locale, isEmptyHero, workspaceFiles, voice, handleSend, handleUploadWorkspaceEntries,
  artifactStudio,
}: RenderComposerArgs) {
  const composerElement = (
    <div className="w-full">
      <StandaloneComposer
        sessionId={chat.activeSessionId}
        input={chat.input}
        streaming={chat.streaming}
        locale={locale}
        loadingMessages={chat.loadingMessages}
        centered={isEmptyHero}
        slashCommands={chat.effectiveSlashCommands}
        sendKey={chat.appSettings.chatSendKey}
        contentWidth={chat.appSettings.chatAppearance.contentWidth}
        capabilities={chat.activeProvider?.capabilities}
        providerDefaults={
          chat.activeProvider
            ? {
                temperature: chat.activeProvider.temperature,
                maxTokens: chat.activeProvider.maxTokens,
                reasoningEffort: chat.activeProvider.options?.reasoningEffort,
                thinkingBudget: chat.activeProvider.options?.thinkingBudget,
              }
            : undefined
        }
        runtimeOptions={chat.runtimeOptions}
        customSystemPrompt={chat.customSystemPrompt}
        workspaceRefs={chat.workspaceRefs}
        attachments={chat.attachments}
        attachedImage={chat.attachedImage}
        uploadingAttachments={chat.uploadingAttachments}
        workspaceFiles={workspaceFiles.files}
        workspaceUploading={workspaceFiles.uploading}
        workspaceNotice={workspaceFiles.notice}
        workspaceProjectId={
          chat.activeSession?.projectId ?? chat.activeProjectFilter ?? null
        }
        sttSupported={voice.sttSupported}
        listening={voice.listening}
        interimText={voice.interimText}
        onInputChange={chat.setInput}
        onSend={handleSend}
        onSendQueued={(text, claimQueueItem) => chat.sendMessage(text, { preserveDraft: true, claimQueueItem })}
        onStop={() => void chat.handleStop()}
        onUploadFiles={(files) => void chat.handleUploadFiles(files)}
        onUploadWorkspaceEntries={(entries) =>
          void handleUploadWorkspaceEntries(entries)
        }
        onOpenWorkspaceFile={(file) =>
          artifactStudio.openWorkspaceFile(file.id, file.relativePath)
        }
        onRemoveWorkspaceFile={(id) => void workspaceFiles.removeFile(id)}
        onPinWorkspaceFileToProject={(fileId, projectId) =>
          void workspaceFiles.pinFileToProject(fileId, projectId)
        }
        onClearWorkspaceNotice={workspaceFiles.clearNotice}
        onOpenAttachment={(att) =>
          artifactStudio.openAttachmentFile(att.url, att.name)
        }
        onRemoveAttachment={(id) =>
          chat.setAttachments((prev) => prev.filter((a) => a.id !== id))
        }
        onAttachImage={chat.setAttachedImage}
        onClearImage={() => chat.setAttachedImage(null)}
        onAddWorkspaceRef={(ref) =>
          chat.setWorkspaceRefs((prev) =>
            prev.some((r) => r.kind === ref.kind && r.id === ref.id)
              ? prev
              : [...prev, ref]
          )
        }
        onRemoveWorkspaceRef={(key) =>
          chat.setWorkspaceRefs((prev) =>
            prev.filter((r) => `${r.kind}:${r.id}` !== key)
          )
        }
        onChangeRuntimeOptions={chat.handleUpdateRuntimeOptions}
        onChangeCustomSystemPrompt={chat.handleUpdateCustomSystemPrompt}
        onSaveAsDefault={() => void chat.handleSaveControlsAsDefault()}
        onToggleListening={voice.toggleListening}
      />
    </div>
  );

  return { composerElement };
}
