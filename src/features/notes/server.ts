export {
  NOTE_MAX_CONTENT_BYTES,
  CANVAS_MAX_NODE_TEXT_BYTES,
  CANVAS_MAX_NODES,
  CANVAS_MAX_EDGES,
  utf8ByteLength,
  truncateUtf8Bytes,
  createNoteSchema,
  updateNoteSchema,
  createFolderSchema,
  updateFolderSchema,
  dailyNoteSchema,
  createCanvasSchema,
  updateCanvasSchema,
  jsonCanvasDataSchema,
  canvasAiSchema,
  noteAiSchema,
  crossDocAiSchema,
  type CreateNoteInput,
  type UpdateNoteInput,
  type CreateFolderInput,
  type UpdateFolderInput,
  type DailyNoteInput,
  type CreateCanvasInput,
  type UpdateCanvasInput,
  type CanvasAiInput,
  type CanvasAiAction,
  type NoteAiInput,
  type NoteAiAction,
  type SelectionNoteAiAction,
  type CrossDocAiInput,
  type NoteAiResultState,
} from "./schemas";
export {
  computeLineDiff,
  summarizeLineDiff,
  type DiffLine,
  type DiffSummary,
} from "./lib/text-diff";
export {
  listNotesAndHighlights,
  createNote,
  getNoteById,
  updateNote,
  updateNoteWithDetails,
  deleteNote,
  runNoteAiAction,
  type ListNotesFilter,
} from "./service";
export { runCrossDocAiAction } from "./cross-doc-service";
export { runCanvasAiAction } from "./canvas-ai-service";
export {
  listNoteFolders,
  createNoteFolder,
  updateNoteFolder,
  deleteNoteFolder,
  getOrCreateDailyNote,
  getDailyNoteByDate,
  getLocalDateKey,
} from "./folder-service";
export { getNoteBacklinksAndOutgoing } from "./link-index-service";
export { buildVaultGraph, type VaultGraphQuery } from "./graph-service";
export { ForceGraphSimulation } from "./graph-engine";
export {
  listNoteCanvases,
  getNoteCanvasById,
  createNoteCanvas,
  updateNoteCanvas,
  deleteNoteCanvas,
} from "./canvas-service";
export {
  getCompiledShapeCatalog,
  queryCompiledShapeCatalog,
  getCompiledShapePackById,
  listCustomShapePacks,
  getCustomShapePackById,
  upsertCustomShapePack,
  deleteCustomShapePack,
} from "./shape-pack-service";
export {
  exportVaultToZip,
  importVaultFromZip,
  parseObsidianFrontmatter,
  type VaultImportSummary,
} from "./vault-io-service";
export {
  assertSafeSyncDirectory,
  getVaultSyncConfig,
  syncVaultWithLocalFolder,
  type VaultFolderSyncResult,
} from "./vault-sync-service";
export {
  browseLocalDirectories,
  createLocalSyncSubfolder,
  type LocalDirBrowseResult,
  type LocalDirEntry,
} from "./vault-folder-browser";
export {
  listVaultSyncConflicts,
  resolveVaultSyncConflict,
  type VaultSyncConflictItem,
} from "./vault-sync-conflicts";
export {
  MAX_NOTE_ATTACHMENT_BYTES,
  buildAttachmentEmbedMarkdown,
  uploadNoteAttachment,
  listNoteAttachments,
  getNoteAttachmentById,
  resolveNoteAttachmentFile,
  softDeleteNoteAttachment,
  permanentlyDeleteNoteAttachment,
  cleanupOrphanAttachmentsToTrash,
  promoteAttachmentToLibrary,
} from "./attachment-service";
export {
  attachmentAiActionSchema,
  runAttachmentAiAction,
  type AttachmentAiAction,
} from "./attachment-ai-service";
export {
  listTrashItems,
  restoreTrashItem,
  restoreAllTrash,
  permanentlyDeleteTrashItem,
  emptyTrash,
  purgeExpiredTrash,
  getFolderDeleteImpact,
  runVaultBulkAction,
} from "./trash-service";
export {
  createCustomTemplateSchema,
  listCustomNoteTemplates,
  createCustomNoteTemplate,
  deleteCustomNoteTemplate,
} from "./template-service";
export {
  saveNoteImageAsset,
  resolveNoteImageAsset,
  type SavedNoteImageAsset,
} from "./asset-service";
export {
  extractWikiLinks,
  extractInlineTags,
  extractHeadings,
  extractSectionByHeading,
  renameWikilinksInContent,
  removeInlineTagFromMarkdown,
  slugifyHeading,
  type ParsedWikiLink,
} from "@/lib/notes/wikilink-parser";
export { sanitizeNoteProperties, decodeNoteHtmlEntities } from "./note-properties";
export { buildExportDownload } from "./export-service";
export {
  compileHighlightsSchema,
  compileHighlightsToNote,
  type CompileHighlightsInput,
} from "./compile-highlights";
export {
  deepenCompiledHighlightNoteSchema,
  deepenCompiledHighlightNoteWithAi,
  type DeepenCompiledHighlightNoteInput,
} from "./upgrade-service";
