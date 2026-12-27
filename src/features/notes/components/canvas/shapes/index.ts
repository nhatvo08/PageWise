export { type ShapePackFile, type ShapePackShapeEntry } from "./stencil-schema";

export { type StencilColorContext, type ResolvedPrimitiveAttrs } from "./stencil-renderer";

export {
  parseShapePackImport,
  parseShapePackImportAsync,
  serializeShapePackToJson,
  serializeShapePackToMxLibrary,
  type ShapeImportResult,
} from "./stencil-importers";

export { getShapePackStorage, type ShapePackStorage } from "./pack-storage";

export {
  ensureCustomPacksHydrated,
  subscribeShapeLibraryChanges,
  syncRuntimeShapePacks,
} from "./legacy-shapes-adapter";

export { CanvasStencilSvg } from "./CanvasStencilSvg";

export {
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
