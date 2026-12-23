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
export { videoTask } from "./video-lesson";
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
  MAX_WORKSPACE_FILE_BYTES,
  MAX_WORKSPACE_FILES_PER_SCOPE,
  ingestWorkspaceFiles,
  listWorkspaceFilesForContext,
  getWorkspaceFileRowById,
  resolveWorkspaceStoredFile,
  deleteWorkspaceFile,
  pinWorkspaceFileToProject,
  cleanupWorkspaceFilesForDeletedSession,
  buildWorkspaceManifestPrompt,
  buildWorkspaceMediaParts,
  type ChatWorkspaceFileItem,
} from "./workspace-files";
export { buildWorkspaceFileTools } from "./workspace-file-tools";
export { parseXlsxBuffer } from "./workspace-file-parsers";
export {
  buildDocxBufferFromMarkdown,
  buildEpubBufferFromChapters,
  buildIcsCalendarBuffer,
  buildLatexDocument,
  buildPdfBufferFromMarkdown,
  buildPptxBufferFromSlides,
  buildRtfBufferFromMarkdown,
  buildXlsxBufferFromSheets,
  buildZipBufferFromEntries,
  parseMarkdownToSlides,
  resolveGeneratedFile,
  saveGeneratedFileBuffer,
} from "./file-generation";
export { buildFileGenerationTools } from "./file-generation-tools";
export { buildArtifactTools, registeredArtifactTools } from "./artifact-tools";
export { buildWorkspaceSandboxTool } from "./workspace-sandbox-tool";
export { buildAgentResearchTools } from "./agent-research-tools";
export {
  BUILTIN_SKILL_PRESETS,
  type ChatSkillItem,
  type ChatSkillReference,
  type ChatSkillToolPresets,
} from "./skills-presets";
export {
  createChatSkill,
  deleteChatSkill,
  duplicateChatSkill,
  ensureBuiltInSkillsSeeded,
  exportSkillToZip,
  getChatSkillById,
  getChatSkillBySlug,
  importSkillFromZip,
  listChatSkills,
  normalizeSkillSlug,
  parseSkillMarkdown,
  resetBuiltInSkill,
  serializeSkillMarkdown,
  updateChatSkill,
} from "./skills-service";
export {
  buildSkillAgentTools,
  buildSkillsSummaryPrompt,
} from "./skills-tools";
export {
  createMcpServer,
  deleteMcpServer,
  getMcpServerRowById,
  isLocalStdioMcpAllowed,
  listMcpServers,
  normalizeMcpSlug,
  updateMcpServer,
  type ChatMcpServerDTO,
  type McpTransportType,
} from "./mcp-service";
export {
  buildExternalMcpTools,
  discoverMcpToolsForRow,
  testMcpServerConnection,
  type DiscoveredMcpTool,
} from "./mcp-client";
export type {
  WorkspaceFileKind,
  WorkspaceFileMetadata,
} from "./workspace-file-parsers";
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
export { chatPluginId, chatPluginManifest, MAX_PLUGIN_BYTES, pluginSurface } from "./plugins/manifest";
export {
  installChatPlugin, listChatPlugins, listPluginCommands, removeChatPlugin, updateChatPlugin,
} from "./plugins/service";
export { buildChatPluginRuntime } from "./plugins/runtime";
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
export { tryExtractCodeExecution } from "./stream-event-helpers";
export {
  DoomLoopGuard,
  fingerprintToolCall,
  wrapToolsWithHarness,
  createHarnessLoopController,
  resolveDynamicStepBudget,
  estimateTokens,
  estimateMessageTokens,
  computeContextBudget,
  ToolOutputOffloadStore,
  buildReadToolOutputTool,
  compactConversationHistory,
  extractXmlAndFencedToolCalls,
  repairToolArgsObject,
  shapeToolsForModel,
  runBoundedAutoContinue,
  saveRunCheckpoint,
  getRunCheckpoint,
  listPendingApprovalsForSession,
  addSessionAlwaysAllowTool,
  resolveRunApprovalDecision,
  buildSubAgentTool,
  filterSafeSubAgentTools,
  type DoomLoopGuardOptions,
  type DoomLoopCheckResult,
  type WrapToolsWithHarnessOptions,
  type HarnessLoopControllerOptions,
  type HarnessLoopController,
  type OffloadedToolEntry,
  type CompactHistoryResult,
  type RunCheckpointStatus,
  type RunCheckpointRecord,
} from "./harness";
