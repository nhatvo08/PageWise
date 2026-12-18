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
export { runChatStream } from "./stream-runner";
export {
  saveChatAttachmentBuffer,
  resolveChatAttachmentFile,
  buildAttachmentModelParts,
} from "./attachments";
export {
  resolveActiveMessageChain,
  repairLegacyMessageParents,
  switchActiveBranch,
} from "./branching";
export { buildNoteTools } from "./note-tools";
export {
  approveNoteAction,
  approveNoteActionSchema,
  markActionCardSaved,
  markActionCardSavedSchema,
  recordSavedNote,
  recordSavedNoteSchema,
} from "./approve-note-action";
export { noteHistoryText } from "./note-history";
export { draftNoteFromReply } from "./note-fallback";
export { DsmlTextStreamFilter, extractDsmlToolCalls } from "./dsml";
