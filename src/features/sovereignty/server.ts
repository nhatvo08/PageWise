export {
  bundleActionSchema,
  cascadePurgeSchema,
  privacyPatchSchema,
  pwkbManifestSchema,
  type BundleExportResult,
  type BundleImportCounts,
  type BundleImportResult,
  type BundleVerifyResult,
  type CascadePurgeResult,
  type LocalOnlyItemSummary,
  type ProvenanceCounts,
  type PurgeLogItem,
  type PwkbManifest,
  type SovereigntyExportLogItem,
  type SovereigntyOverview,
} from "./schemas";

export {
  buildVerifiedProvenanceJson,
  inferConceptProvenanceOrigin,
  inferNoteProvenanceOrigin,
  parseProvenanceJson,
} from "./provenance";

export {
  assertSafeBundleDirectory,
  isInsideDirectory,
  resolveSafeBundleRelPath,
  sanitizeBundleSegment,
  sha256Buffer,
  sha256Text,
} from "./bundle-path";

export { buildPwkbSchemaMarkdown } from "./bundle-schema-doc";

export {
  enforcePrivacyBoundaryForAiTask,
  isLocalLoopbackProvider,
  resolveContextPrivacyScope,
  type PrivacyContextCheckInput,
  type PrivacyContextCheckResult,
} from "./privacy-guard";

export {
  getSovereigntyOverview,
  updateEntityPrivacyOrProvenance,
} from "./overview-service";

export {
  computeBundleAggregateChecksum,
  exportOpenKnowledgeBundle,
} from "./bundle-exporter";

export { verifyOpenKnowledgeBundle } from "./bundle-verifier";

export { importOpenKnowledgeBundle } from "./bundle-importer";

export { cascadePurgeEntity } from "./purge-service";
