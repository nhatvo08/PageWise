export { buildStudioFormatHint } from "./prompts";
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
