import { z } from "zod";
import {
  PRIVACY_SCOPES,
  PROVENANCE_ORIGINS,
  type PrivacyScope,
  type ProvenanceOrigin,
} from "@/core";

export const provenanceOriginSchema = z.enum(
  PROVENANCE_ORIGINS as [ProvenanceOrigin, ...ProvenanceOrigin[]]
);

export const privacyScopeSchema = z.enum(
  PRIVACY_SCOPES as [PrivacyScope, ...PrivacyScope[]]
);

export const sovereigntyEntityTypeSchema = z.enum([
  "document",
  "note",
  "course",
  "concept",
]);

export const purgeEntityTypeSchema = z.enum(["document", "note", "course"]);

export const bundleActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("export"),
    targetDir: z.string().trim().min(1).max(1000),
    includeRawFiles: z.boolean().optional().default(true),
  }),
  z.object({
    action: z.literal("verify"),
    targetDir: z.string().trim().min(1).max(1000),
  }),
  z.object({
    action: z.literal("import"),
    targetDir: z.string().trim().min(1).max(1000),
    dryRun: z.boolean().optional().default(true),
    includeRawFiles: z.boolean().optional().default(true),
  }),
]);

export const privacyPatchSchema = z
  .object({
    entityType: sovereigntyEntityTypeSchema,
    entityId: z.string().trim().min(1).max(200),
    privacyMode: privacyScopeSchema.optional(),
    verifyProvenance: z.boolean().optional(),
    verifiedNote: z.string().trim().max(400).optional(),
  })
  .refine(
    (v) => v.privacyMode !== undefined || v.verifyProvenance !== undefined,
    { message: "Either privacyMode or verifyProvenance must be provided" }
  );

export const cascadePurgeSchema = z.object({
  entityType: purgeEntityTypeSchema,
  entityId: z.string().trim().min(1).max(200),
  confirmEntityId: z.string().trim().min(1).max(200),
  vacuum: z.boolean().optional().default(false),
});

export const pwkbManifestSchema = z.object({
  formatVersion: z.literal("pwkb-v1"),
  appVersion: z.string().min(1),
  exportedAt: z.string().datetime(),
  includeRawFiles: z.boolean(),
  itemCounts: z.record(z.string(), z.number().int().nonnegative()),
  fileChecksums: z.record(z.string(), z.string().regex(/^[a-f0-9]{64}$/)),
  bundleChecksumSha256: z.string().regex(/^[a-f0-9]{64}$/),
});

export type PwkbManifest = z.infer<typeof pwkbManifestSchema>;

export interface ProvenanceCounts {
  source: number;
  human: number;
  ai_inferred: number;
  ai_verified_by_human: number;
}

export interface LocalOnlyItemSummary {
  entityType: "document" | "note" | "course";
  id: string;
  title: string;
  updatedAt: number;
}

export interface SovereigntyExportLogItem {
  id: string;
  formatVersion: string;
  targetDir: string;
  mode: string;
  itemCounts: Record<string, number>;
  checksumSha256: string;
  status: string;
  errorMessage: string;
  createdAt: number;
}

export interface PurgeLogItem {
  id: string;
  entityType: string;
  entityIdHash: string;
  removedFilesCount: number;
  purgedAiLogsCount: number;
  vacuumed: boolean;
  createdAt: number;
}

export interface SovereigntyOverview {
  provenanceBreakdown: ProvenanceCounts;
  localOnlyItems: LocalOnlyItemSummary[];
  recentExports: SovereigntyExportLogItem[];
  recentPurges: PurgeLogItem[];
  manageableEntities: {
    documents: Array<{ id: string; title: string; privacyMode: PrivacyScope }>;
    notes: Array<{
      id: string;
      title: string;
      privacyMode: PrivacyScope;
      provenanceOrigin: ProvenanceOrigin;
    }>;
    courses: Array<{ id: string; title: string; privacyMode: PrivacyScope }>;
  };
}

export interface BundleExportResult {
  action: "export";
  bundleDir: string;
  manifest: PwkbManifest;
  fileCount: number;
  totalBytes: number;
}

export interface BundleVerifyResult {
  action: "verify";
  bundleDir: string;
  valid: boolean;
  manifest: PwkbManifest | null;
  checkedFiles: number;
  missingFiles: string[];
  corruptedFiles: string[];
  unexpectedFiles: string[];
  checksumMismatch: boolean;
  error?: string;
}

export interface BundleImportCounts {
  documents: number;
  noteFolders: number;
  notes: number;
  canvases: number;
  concepts: number;
  conceptEdges: number;
  misconceptions: number;
  flashcards: number;
  learningEvents: number;
  courses: number;
  rawFilesCopied: number;
}

export interface BundleImportResult {
  action: "import";
  bundleDir: string;
  dryRun: boolean;
  wouldImport: BundleImportCounts;
  skippedExisting: BundleImportCounts;
}

export interface CascadePurgeResult {
  entityType: "document" | "note" | "course";
  entityIdHash: string;
  removedFilesCount: number;
  purgedAiLogsCount: number;
  vacuumed: boolean;
  purgedAt: number;
}
