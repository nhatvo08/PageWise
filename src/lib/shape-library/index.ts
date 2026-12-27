export {
  SHAPE_PACK_FORMAT,
  SHAPE_PACK_VERSION,
  MAX_PACK_SHAPES,
  MAX_SHAPE_PRIMITIVES,
  shapePackFileSchema,
  sanitizeShapeId,
  shapePackFileToDescriptor,
  type ShapePackFile,
  type ShapePackShapeEntry,
} from "./schema";

export {
  scopeSvgBodyIds,
  buildCustomStencilSnapshot,
  cloneCustomStencil,
  resolvePrimitiveAttrs,
  parseViewBox,
  renderStencilToSvgXml,
  type StencilColorContext,
  type ResolvedPrimitiveAttrs,
} from "./renderer";

export {
  sanitizeAndOptimizeSvg,
  type SanitizedSvgResult,
} from "./svg-sanitizer";

export {
  SHAPE_LIBRARY_GROUPS,
  type ShapeLibraryGroup,
  type ShapeLibraryGroupMeta,
  type ShapeLibraryCatalogEntry,
  type ShapeLibraryCatalog,
} from "./catalog-meta";

export {
  compileMxLibraryXmlToPack,
  exportShapePackToMxLibraryXml,
  type MxLibraryRawEntry,
  type InflateRawFn,
  type CompileMxLibraryOptions,
} from "./mxlibrary-codec";

export { preInflateMxLibraryAsync } from "./browser-inflate";
