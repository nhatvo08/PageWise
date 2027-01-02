import { useStandaloneCrudActions } from "./useStandaloneCrudActions";
import { useChatConfiguration } from "./useChatConfiguration";
import { useChatSkills } from "./useChatSkills";
import { useChatReconnection } from "./useChatReconnection";
import { useSessionNavigation } from "./useSessionNavigation";
import { useChatUploads } from "./useChatUploads";
import { useStandaloneSend } from "./useStandaloneSend";
import { useChatControls } from "./useChatControls";
import { useChatSettings } from "./useChatSettings";
import { useStandaloneChatState, type StandaloneChatArgs } from "./useStandaloneChatState";

export function useStandaloneChat(args: StandaloneChatArgs) {
  const state = useStandaloneChatState(args);
  const {
    locale, providers, appSettings, projects, assistants, sessions, sidebarScope,
    setSidebarScope, activeProjectFilter, setActiveProjectFilter, searchQuery, setSearchQuery,
    activeSessionId, messages, loadingMessages, retryTurn, selectedProviderId,
    setSelectedProviderId, compareMode, setCompareMode, compareProviderId,
    setCompareProviderId, selectedAssistantId, setSelectedAssistantId, runtimeOptions,
    customSystemPrompt, workspaceRefs, setWorkspaceRefs, attachments, setAttachments,
    attachedImage, setAttachedImage, uploadingAttachments, input, setInput, runningSessionIds,
    errorMsg, setErrorMsg, statusToast, settingsSaveStatus, streaming, showToast,
  } = state;

  const {
    activeSession, refreshSessions, activeProvider, compareProvider, refreshConfig,
    activeAssistant,
  } = useChatConfiguration(state);
  const { effectiveSlashCommands, skills, refreshSkills } = useChatSkills(state, { activeSession, refreshSessions });
  const { attachToActiveRuns } = useChatReconnection(state, { refreshSessions });
  const { ensureSession, startNewChat, selectSession } = useSessionNavigation(state, { attachToActiveRuns });
  const { handleStop, handleUploadFiles } = useChatUploads(state, { refreshSessions });
  const { sendMessage, resumeStatefulRun } = useStandaloneSend(state, {
    effectiveSlashCommands, ensureSession, activeProvider, compareProvider, refreshSessions,
    attachToActiveRuns,
  });
  const {
    handleSelectProvider, handleUpdateRuntimeOptions, handleUpdateCustomSystemPrompt,
    handleSelectAssistant, handleSaveControlsAsDefault, handleSaveMemory, handleSwitchBranch,
  } = useChatControls(state);
  const {
    handleRenameSession,
    handleTogglePinSession,
    handleMoveSessionToProject,
    handleDeleteSession,
    handleSaveProject,
    handleDeleteProject,
    handleSaveAssistant,
    handleDeleteAssistant,
    exportActiveSessionMarkdown,
    handleDeleteProvider,
    handleCloneProvider,
    handleSetDefaultProvider,
    handleBulkDeleteSessions,
    handleExportAllChats,
  } = useStandaloneCrudActions({
    locale,
    sessions,
    activeSessionId,
    activeSession,
    activeProjectFilter,
    selectedAssistantId,
    messages,
    setActiveProjectFilter,
    setSelectedAssistantId,
    setSelectedProviderId,
    refreshConfig,
    refreshSessions,
    startNewChat,
    showToast,
  });

  const { updateChatSettings } = useChatSettings(state);
  return {
    providers,
    appSettings,
    settingsSaveStatus,
    updateChatSettings,
    effectiveSlashCommands,
    skills,
    refreshSkills,
    projects,
    assistants,
    sessions,
    sidebarScope,
    setSidebarScope,
    activeProjectFilter,
    setActiveProjectFilter,
    searchQuery,
    setSearchQuery,
    activeSessionId,
    activeSession,
    messages,
    loadingMessages,
    selectedProviderId,
    setSelectedProviderId,
    handleSelectProvider,
    activeProvider,
    compareMode,
    setCompareMode,
    compareProviderId,
    setCompareProviderId,
    compareProvider,
    selectedAssistantId,
    activeAssistant,
    runtimeOptions,
    customSystemPrompt,
    workspaceRefs,
    setWorkspaceRefs,
    attachments,
    setAttachments,
    attachedImage,
    setAttachedImage,
    uploadingAttachments,
    input,
    setInput,
    streaming,
    runningSessionIds,
    errorMsg,
    setErrorMsg,
    statusToast,
    refreshConfig,
    refreshSessions,
    selectSession,
    startNewChat,
    ensureSession,
    sendMessage,
    resumeStatefulRun,
    retryFailedTurn: retryTurn && !loadingMessages && !streaming &&
      (retryTurn.preserveDraft || retryTurn.regenerate || retryTurn.editMessageId || input === retryTurn.text)
      ? (onChunk?: () => void) => sendMessage(retryTurn.text, { ...retryTurn, onChunk })
      : null,
    handleStop,
    handleUploadFiles,
    handleUpdateRuntimeOptions,
    handleUpdateCustomSystemPrompt,
    handleSelectAssistant,
    handleSaveControlsAsDefault,
    handleSaveMemory,
    handleSwitchBranch,
    handleRenameSession,
    handleTogglePinSession,
    handleMoveSessionToProject,
    handleDeleteSession,
    handleSaveProject,
    handleDeleteProject,
    handleSaveAssistant,
    handleDeleteAssistant,
    handleDeleteProvider,
    handleCloneProvider,
    handleSetDefaultProvider,
    handleBulkDeleteSessions,
    handleExportAllChats,
    exportActiveSessionMarkdown,
  };
}
