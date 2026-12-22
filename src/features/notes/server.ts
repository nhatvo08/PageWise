export {
  NOTE_MAX_CONTENT_BYTES,
  CANVAS_MAX_JSON_BYTES,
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
  feynmanSchema,
  noteCardsSchema,
  crossDocCardsSchema,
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
  ensureDailyFolder,
  getOrCreateDailyNote,
  getDailyNoteByDate,
  getLocalDateKey,
} from "./folder-service";
export {
  syncNoteLinksForNote,
  rebuildAllNoteLinks,
  updateIncomingLinksOnRename,
  updateIncomingLinksOnRenameDetailed,
  getLinkCountsByNote,
  getNoteBacklinksAndOutgoing,
} from "./link-index-service";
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
  getCompiledShapePacksDir,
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
  saveVaultSyncConfig,
  syncVaultWithLocalFolder,
  type VaultFolderSyncResult,
} from "./vault-sync-service";
export {
  detectImageFormat,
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
  normalizeNoteKey,
  slugifyHeading,
  type ParsedWikiLink,
} from "./wikilink-parser";
export {
  sanitizeNoteProperties,
  sanitizeNotePropertyKey,
  decodeNoteHtmlEntities,
} from "./note-properties";
