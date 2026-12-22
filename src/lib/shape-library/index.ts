export {
  SHAPE_PACK_FORMAT,
  SHAPE_PACK_VERSION,
  MAX_PACK_SHAPES,
  MAX_SHAPE_PRIMITIVES,
  MAX_SVG_BODY_LENGTH,
  shapePrimitiveSchema,
  shapeAnchorSchema,
  shapeTextBoxSchema,
  shapePackShapeSchema,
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
  resolveStencilColorToken,
  resolvePrimitiveAttrs,
  parseViewBox,
  renderPrimitiveToSvgXml,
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
  classifyLibsPath,
  type ShapeLibraryGroup,
  type ShapeLibraryGroupMeta,
  type ShapeLibraryCatalogEntry,
  type ShapeLibraryCatalog,
} from "./catalog-meta";

export {
  extractSvgFromMxEntry,
  compileMxLibraryXmlToPack,
  exportShapePackToMxLibraryXml,
  encodeUtf8ToBase64,
  type MxLibraryRawEntry,
  type InflateRawFn,
  type CompileMxLibraryOptions,
} from "./mxlibrary-codec";

export {
  inflateDrawioDeflateAsync,
  preInflateMxLibraryAsync,
} from "./browser-inflate";
