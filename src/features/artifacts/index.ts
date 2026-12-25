export { designTemplate, resizeDesign, replacePaint, paletteFor } from "./design";
export { fitText, restyle, overflows } from "./design-layouts";
export { chartScale, chartWarning, reorderChart, chartTypes } from "./chart";
export { readChartTable } from "./chart-table";
export { makeLayer, toSvg, sceneSchema, type Scene } from "./scene";
export { sceneForSlide, slideFromScene, relayoutSlide, applySlideTheme } from "./slide-scene";
export { defaultChart, graphicBox, wordFigure, fromRange, chartRows, previewUrl, type Box, type Graphic } from "./office-graphic";
export { editSheetStructure } from "./sheet-structure";
export { arrangeLayers, moveLayers } from "./layer-arrange";
export { pageSetup, pageSize, resolvedMargins, wordArticle, wordHtml } from "./word-source";
export { computeWordPagination, pageAtPosition, wordPageMetrics } from "./word-pagination";
export { formatCell, fillRight, changeSheetName, changeRange, removeSheetRow, shiftFormula, validSheetName } from "./sheet-tools";
export { formatJsonSource } from "./json-format";
export { addCalendarEvent, updateCalendarEvent, calendarLabel } from "./calendar";
export { pasteSheetCells, sheetRange } from "./sheet-range";
export { initialHistory, changeDraft, stepDraft } from "./draft-history";
export { buildArtifactSeed, type ArtifactSeed, type TemplateKind } from "./templates";
export { inspectOfficeArtifact, type OfficeInspectionResult } from "./office-inspect";
export { auditOfficeArtifact, type OfficeQaReport, type OfficeQaIssue } from "./office-qa";
export { applyOfficeOps, officeOpSchema, type OfficeOp } from "./ai-office-ops";
export { resolveArtifactKind, artifactExtension, parseArtifactData, boardSchema, chartSchema, flashcardsSchema } from "./formats";
export {
  ARTIFACT_KINDS,
  createArtifactRevisionSchema,
  deleteArtifactRevisionSchema,
  type ArtifactKind,
  type ArtifactMetadata,
  type ArtifactRevisionItem,
  type CreateArtifactRevisionInput,
  type StudioArtifact,
  type VersionedStudioArtifact,
} from "./schemas";

export {
  buildVersionedStudioArtifacts,
  detectStudioArtifactsInMarkdown,
  studioChatText,
  parseCsvRows,
  parseFenceInfo,
  revisionToStudioArtifact,
  type DetectStudioArtifactsOptions,
} from "./parser";

export {
  buildConsoleBridgeScript,
  buildCspMeta,
  buildSandboxedArtifactDoc,
  type BuildSandboxOptions,
} from "./sandbox";

export {
  createArtifactRevisionApi,
  deleteArtifactRevisionApi,
  exportArtifactBinaryApi,
  fetchArtifactRevisionsApi,
  inspectStoredArtifactApi,
} from "./api";

export {
  colIndexToLetter,
  spreadsheetReader, evaluateSpreadsheetCell,
  letterToColIndex,
  parseCellRef,
} from "./formula";

export {
  artifactExportRequestSchema,
  parseIcsEvents,
  parseSlideDeckFromCode,
  parseWorkbookFromCode,
  parseZipArchiveFromCode,
  serializeSheetToCsv,
  type ArtifactExportRequest,
  type IcsEventData,
  type SlideDeckData,
  type SlideItemData,
  type SlideLayoutId,
  type SlideThemeId,
  type SpreadsheetCellValue,
  type SpreadsheetSheetData,
  type SpreadsheetWorkbookData,
  type ZipArchiveData,
  type ZipEntryPreview,
} from "./structured-types";

export {
  useArtifactStudio,
  type ArtifactMessageLike,
  type GeneratedFilePartLike,
} from "./hooks/useArtifactStudio";

export {
  ArtifactStudioShell,
  type ArtifactStudioMode,
  type ArtifactStudioShellProps,
} from "./components/ArtifactStudioShell";
export { LazyArtifactCodeEditor as ArtifactCodeEditor } from "./components/LazyArtifactCodeEditor";
export { ArtifactDiffView } from "./components/ArtifactDiffView";
export {
  ArtifactPreviewBody,
  type ArtifactViewportPreset,
} from "./components/ArtifactPreviewBody";
export { ArtifactSpreadsheetEditor } from "./components/ArtifactSpreadsheetEditor";
export { ArtifactSlideEditor } from "./components/ArtifactSlideEditor";
export { ArtifactDocumentEditor } from "./components/ArtifactDocumentEditor";
export { ArtifactDataTreeView } from "./components/ArtifactDataTreeView";
export {
  ArtifactIcsViewer,
  ArtifactImageViewer,
  ArtifactPdfViewer,
  ArtifactZipViewer,
} from "./components/ArtifactSpecialViewers";
export {
  ArtifactRefineBar,
  buildArtifactRefinePrompt,
} from "./components/ArtifactRefineBar";
export {
  ArtifactConsoleDrawer,
  type ArtifactConsoleEntry,
} from "./components/ArtifactConsoleDrawer";
export { ArtifactVisualCanvas } from "./components/ArtifactVisualCanvas";
