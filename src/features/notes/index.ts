export {
  NOTE_MAX_CONTENT_BYTES,
  NOTE_LARGE_EDITOR_BYTES,
  NOTE_LARGE_AUTOSAVE_BYTES,
  CANVAS_MAX_JSON_BYTES,
  CANVAS_MAX_NODE_TEXT_BYTES,
  CANVAS_MAX_NODES,
  CANVAS_MAX_EDGES,
  CANVAS_CARD_PREVIEW_MAX_CHARS,
  CANVAS_SEARCH_NOTE_SNIPPET_CHARS,
  utf8ByteLength,
  truncateUtf8Bytes,
  createNoteSchema,
  updateNoteSchema,
  createFolderSchema,
  updateFolderSchema,
  dailyNoteSchema,
  createCanvasSchema,
  updateCanvasSchema,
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
  fetchNotesApi,
  createNoteApi,
  updateNoteApi,
  deleteNoteApi,
  fetchNoteBacklinksApi,
  fetchNoteFoldersApi,
  createNoteFolderApi,
  updateNoteFolderApi,
  deleteNoteFolderApi,
  openDailyNoteApi,
  fetchVaultGraphApi,
  fetchCanvasesApi,
  createCanvasApi,
  updateCanvasApi,
  deleteCanvasApi,
  importVaultZipApi,
  runNoteAiApi,
  runCrossDocAiApi,
  runCanvasAiApi,
  deleteHighlightApi,
  uploadNoteImageApi,
} from "./api";
export {
  uploadNoteAttachmentApi,
  fetchNoteAttachmentsApi,
  fetchNoteAttachmentApi,
  deleteNoteAttachmentApi,
  cleanupOrphanAttachmentsApi,
  importAttachmentToLibraryApi,
  runAttachmentAiApi,
  fetchFolderDeleteImpactApi,
  deleteNoteFolderWithModeApi,
  deleteNotePermanentApi,
  deleteCanvasPermanentApi,
  runVaultBulkActionApi,
  fetchVaultTrashApi,
  restoreTrashItemApi,
  restoreAllTrashApi,
  permanentDeleteTrashItemApi,
  emptyVaultTrashApi,
  browseLocalDirectoriesApi,
  createLocalSyncSubfolderApi,
  fetchVaultSyncConflictsApi,
  resolveVaultSyncConflictApi,
  syncVaultFolderAdvancedApi,
  fetchCustomNoteTemplatesApi,
  createCustomNoteTemplateApi,
  deleteCustomNoteTemplateApi,
  fetchNoteRevisionsApi,
  createNoteSnapshotApi,
  restoreNoteRevisionApi,
} from "./vault-extras-api";
export {
  extractWikiLinks,
  extractInlineTags,
  extractHeadings,
  extractSectionByHeading,
  listNoteBlocks,
  resolveNoteBlock,
  removeInlineTagFromMarkdown,
  normalizeNoteKey,
  slugifyHeading,
  type ParsedWikiLink,
} from "@/lib/notes/wikilink-parser";
export { replaceNoteSelection } from "./lib/selection";
export { useUndoDelete, type PendingDelete } from "./hooks/useUndoDelete";
export { NoteEditor, type NoteEditorProps } from "./components/NoteEditor";
export { NotesPanel, type NotesPanelProps } from "./components/NotesPanel";
export { CrossDocSynthesisPanel } from "./components/CrossDocSynthesisPanel";
export { NoteCard } from "./components/NoteCard";
export { createNoteFile, noteFilename } from "./note-download";
export { noteToMarkdown } from "./note-markdown";
export {
  HighlightCard,
  HIGHLIGHT_COLOR_SWATCH,
} from "./components/HighlightCard";
export { UndoDeleteToast } from "./components/UndoDeleteToast";
export {
  LazyObsidianEditor as ObsidianEditor,
  type ObsidianEditorHandle,
  type ObsidianEditorProps,
  type ObsidianViewMode,
} from "./components/editor/LazyObsidianEditor";
export type { ObsidianAutocompleteSources } from "./components/editor/cm-autocomplete";
export { VaultWorkspace } from "./components/vault/VaultWorkspace";
export {
  screenToWorld,
  worldToScreen,
  hitTestMarquee,
  computeDragSnap,
  computeResizeRect,
  buildEdgePath,
  getContainedNodeIds,
  computeNodesBounds,
} from "./components/canvas/canvas-geometry";
export {
  alignNodes,
  distributeNodes,
  matchNodeWidth,
  fitGroupToInnerNodes,
  layoutCleanGrid,
  layoutHierarchicalTree,
  buildCanvasTemplate,
} from "./components/canvas/canvas-layout";
export {
  canvasToMarkdownOutline,
  canvasToSvgString,
} from "./components/canvas/canvas-export";
export { notifyVaultChange, onVaultChange } from "./vault-events";
export { searchVault, findNoteTasks, usesVaultFilters } from "./vault-query";
export { buildVaultMap } from "./vault-map";
export { getCollapsedHiddenNodeIds, getContainerDescendantIds, isContainerNode } from "./components/canvas/engine/container";
export { getPanViewport, getWorldViewport, cullNodesToViewport, cullEdgesToViewport } from "./components/canvas/canvas-viewport";
export { exportCanvasToDrawioXml } from "./components/canvas/canvas-drawio-interop";
export { importDrawioXmlAutoAsync } from "./components/canvas/engine/codec-drawio";
export { mergeDrawio } from "./components/canvas/engine/merge-drawio";
export { enqueueVaultWrite } from "./hooks/useVaultAutosave";

export { CanvasPreferencesPanel } from "./components/canvas/CanvasPreferencesPanel";
