import { createRegistry, type RegistryEntry } from "../registry";

/**
 * Pure client-safe contracts & plugin sockets for Pillar 5 (Knowledge Sovereignty).
 *
 * NEVER import `@/db`, `node:fs`, `better-sqlite3`, `@/features/*`, or `@/lib/*` here.
 */

export type ProvenanceOrigin =
  | "source"
  | "human"
  | "ai_inferred"
  | "ai_verified_by_human";

export type PrivacyScope = "standard" | "local_only";

export type SovereigntyEntityType =
  | "document"
  | "note"
  | "course"
  | "concept";

export interface ProvenanceMetadata {
  origin: ProvenanceOrigin;
  model?: string;
  providerName?: string;
  taskId?: string;
  sourceRef?: string;
  createdAt?: number;
  verifiedAt?: number;
  verifiedNote?: string;
}

export interface BundleSectionFile {
  /** POSIX relative path inside `extensions/<pluginId>/` */
  relPath: string;
  content: string;
}

export interface BundleSectionExporter extends RegistryEntry {
  /** Stable identifier used as directory name under `extensions/` */
  id: string;
  /** Human-readable description written into `SCHEMA.md` */
  description: string;
  /** Optional sort priority (lower runs first) */
  order?: number;
  /** Exports JSON/Markdown/JSONL files for this domain section */
  exportFiles: () => BundleSectionFile[];
}

/**
 * Allows future vertical slices (Phase 2 Memory Claims, Phase 3 Learner Replay,
 * Phase 4 Epistemic Logs, Phase 5 Efficacy Experiments) to plug directly into
 * the Open Knowledge Bundle (`pwkb-v1`) without modifying core sovereignty code.
 */
export const sovereigntyExporterRegistry =
  createRegistry<BundleSectionExporter>("sovereigntyExporter");

export const PROVENANCE_ORIGINS: readonly ProvenanceOrigin[] = [
  "source",
  "human",
  "ai_inferred",
  "ai_verified_by_human",
] as const;

export const PRIVACY_SCOPES: readonly PrivacyScope[] = [
  "standard",
  "local_only",
] as const;

export function isProvenanceOrigin(value: unknown): value is ProvenanceOrigin {
  return (
    typeof value === "string" &&
    (PROVENANCE_ORIGINS as readonly string[]).includes(value)
  );
}

export function isPrivacyScope(value: unknown): value is PrivacyScope {
  return (
    typeof value === "string" &&
    (PRIVACY_SCOPES as readonly string[]).includes(value)
  );
}
