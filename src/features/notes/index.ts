export {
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
  extractWikiLinks,
  extractInlineTags,
  extractHeadings,
  extractSectionByHeading,
  removeInlineTagFromMarkdown,
  normalizeNoteKey,
  slugifyHeading,
  type ParsedWikiLink,
} from "./wikilink-parser";
export { useUndoDelete, type PendingDelete } from "./hooks/useUndoDelete";
export { NoteEditor, type NoteEditorProps } from "./components/NoteEditor";
export { NotesPanel, type NotesPanelProps } from "./components/NotesPanel";
export { CrossDocSynthesisPanel } from "./components/CrossDocSynthesisPanel";
export { NoteCard } from "./components/NoteCard";
export {
  HighlightCard,
  HIGHLIGHT_COLOR_SWATCH,
} from "./components/HighlightCard";
export { UndoDeleteToast } from "./components/UndoDeleteToast";
export {
  ObsidianEditor,
  type ObsidianEditorHandle,
  type ObsidianEditorProps,
  type ObsidianViewMode,
} from "./components/editor/ObsidianEditor";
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
