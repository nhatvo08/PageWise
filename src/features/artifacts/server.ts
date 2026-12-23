export { buildStudioFormatHint } from "./prompts";
export { studioLanguages, validateStudioSource, studioSourceError } from "./authoring";
export { createMessageArtifactReader } from "./message-artifacts";
export { buildVersionedStudioArtifacts, detectStudioArtifactsInMarkdown, studioFence } from "./parser";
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
  createArtifactRevision,
  deleteArtifactRevision,
  listArtifactRevisions,
} from "./service";

export {
  artifactExportRequestSchema,
  type ArtifactExportRequest,
} from "./structured-types";

export {
  buildExportedArtifactBinary,
  inspectFileBufferToArtifact,
  inspectStoredArtifactFile,
  parsePptxBufferToDeck,
  parseZipBufferToPreview,
} from "./office-codec";

export {makeLayer,toSvg,sceneSchema} from "./scene";
export type {SlideDeckData,SpreadsheetWorkbookData} from "./structured-types";

export {parseSlideDeckFromCode} from "./structured-types";
