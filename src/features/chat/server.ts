export {
  chatRequestSchema,
  chatRuntimeOptionsSchema,
  chatAttachmentSchema,
  type ChatRequestInput,
  type ChatRuntimeOptions,
  type ChatAttachmentItem,
  type ChatCitation,
  type ChatMessageMeta,
  type ChatMessagePart,
} from "./schemas";
export { buildTutorModeInstruction, buildChatSystemPrompt } from "./prompts";
export { streamChatReply } from "./service";
export {
  DEFAULT_CHAT_SESSION_TITLES,
  hasVisibleAssistantResult,
  extractCitedUnitsFromText,
  buildCompactHeaderCitations,
} from "./service-helpers";
export { runChatStream } from "./stream-runner";
export {
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_TURN,
  saveChatAttachmentBuffer,
  resolveChatAttachmentFile,
  buildAttachmentModelParts,
  cleanupAttachmentsForDeletedSession,
} from "./attachments";
export {
  resolveActiveMessageChain,
  repairLegacyMessageParents,
  switchActiveBranch,
} from "./branching";
export { buildNoteTools } from "./note-tools";
export { ensureChatPluginsRegistered } from "./register-plugins";
export { buildStudyAgentTools } from "./study-tools";
export { buildWorkspaceBridgeTools } from "./workspace-bridge-tools";
export {
  approveWorkspaceAction,
  approveWorkspaceActionSchema,
  isWorkspaceProposal,
  type WorkspaceActionResult,
} from "./approve-workspace-action";
export {
  approveNoteAction,
  approveNoteActionSchema,
  dismissActionCard,
  dismissActionCardSchema,
  markActionCardSaved,
  markActionCardSavedSchema,
  recordSavedNote,
  recordSavedNoteSchema,
} from "./approve-note-action";
export { noteHistoryText } from "./note-history";
export { draftNoteFromReply } from "./note-fallback";
export { DsmlTextStreamFilter, extractDsmlToolCalls } from "./dsml";
export {
  prepareSessionCompareTurn,
  bindSessionCompareTurn,
  cancelSessionTurn,
  reserveSessionTurn,
  releaseSessionTurn,
  registerChatRun,
  createChatRunStreamResponse,
  getActiveChatRunsForSession,
  getRunningChatSessionIds,
  stopSessionChatRuns,
  waitForChatSessionRunsToSettle,
  resetChatRunManagerForTests,
  type ActiveChatRunSummary,
  type ChatTurnLock,
} from "./run-manager";
