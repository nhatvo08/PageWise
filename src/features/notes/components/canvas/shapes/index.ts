export {
  SHAPE_PACK_FORMAT,
  SHAPE_PACK_VERSION,
  MAX_PACK_SHAPES,
  MAX_SHAPE_PRIMITIVES,
  shapePrimitiveSchema,
  shapeAnchorSchema,
  shapeTextBoxSchema,
  shapePackShapeSchema,
  shapePackFileSchema,
  sanitizeShapeId,
  shapePackFileToDescriptor,
  type ShapePackFile,
  type ShapePackShapeEntry,
} from "./stencil-schema";

export {
  buildCustomStencilSnapshot,
  cloneCustomStencil,
  resolveStencilColorToken,
  resolvePrimitiveAttrs,
  parseViewBox,
  scopeSvgBodyIds,
  renderPrimitiveToSvgXml,
  renderStencilToSvgXml,
  type StencilColorContext,
  type ResolvedPrimitiveAttrs,
} from "./stencil-renderer";

export {
  parseSvgToPrimitives,
  parseShapePackImport,
  parseShapePackImportAsync,
  serializeShapePackToJson,
  serializeShapePackToMxLibrary,
  type ShapeImportResult,
} from "./stencil-importers";

export {
  SHAPE_PACKS_STORAGE_KEY,
  migrateLegacyStencilsToPack,
  createLocalStorageShapePackStorage,
  getShapePackStorage,
  setShapePackStorage,
  type ShapePackStorage,
} from "./pack-storage";

export {
  ensureBuiltinShapesRegistered,
  ensureCustomPacksHydrated,
  subscribeShapeLibraryChanges,
  registerRuntimeShapePack,
  unregisterRuntimeShapePack,
  syncRuntimeShapePacks,
  resetShapeLibraryForTests,
} from "./legacy-shapes-adapter";

export { CanvasStencilSvg } from "./CanvasStencilSvg";

export {
  compileDrawioShapeElement,
  compileDrawioStencilsXml,
  decodeDrawioInlineStencilAsync,
} from "./drawio-stencil-compiler";

export {
  DRAWIO_GITHUB_STENCIL_CATALOG,
  DRAWIO_STENCIL_PATH_RE,
  type DrawioGithubStencilPackMeta,
} from "./drawio-github-catalog";

export {
  loadEnabledCompiledPackIds,
  saveEnabledCompiledPackIds,
  fetchCompiledCatalog,
  fetchCompiledPack,
  fetchCustomShapePacks,
  saveCustomShapePack,
  deleteCustomShapePackApi,
  createEmptyCustomPack,
  buildShapeEntryFromCanvasNodes,
} from "./library-client";
