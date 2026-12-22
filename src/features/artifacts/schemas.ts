import { z } from "zod";

export const ARTIFACT_KINDS = [
  "whiteboard",
  "chart",
  "latex",
  "flashcards",
  "html",
  "react",
  "svg",
  "mermaid",
  "markdown",
  "csv",
  "json",
  "yaml",
  "xml",
  "xlsx",
  "docx",
  "pptx",
  "pdf",
  "ics",
  "zip",
  "image",
  "audio",
  "code",
] as const;

export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

export interface ArtifactMetadata {
  /** Number of AI versions already present when the user saved this revision. */
  aiCountBefore?: number;
  fileName?: string;
  storedFileName?: string;
  fileUrl?: string;
  mimeType?: string;
  size?: number;
  origin?:
    | "markdown"
    | "generated_file"
    | "workspace_file"
    | "attachment"
    | "user_revision";
  strictCsp?: boolean;
  theme?: string;
  /** Structured payload for office formats (Phase 2). */
  structuredData?: Record<string, unknown>;
}

export interface StudioArtifact {
  /** Unique ID for selection (e.g. "msgId:art-0", "rev:uuid", "gen:fileId"). */
  id: string;
  /** Stable logical key used to group versions v1 -> v2 -> v3. */
  artifactKey: string;
  title: string;
  kind: ArtifactKind;
  codeLang: string;
  code: string;
  source: "ai" | "user";
  /** True while the AI is still actively streaming this block. */
  isStreaming?: boolean;
  /** Optional revision row ID when backed by SQLite. */
  revisionId?: string;
  createdAt?: number;
  metadata?: ArtifactMetadata;
}

export interface VersionedStudioArtifact extends StudioArtifact {
  version: number;
  totalVersions: number;
}

export interface ArtifactRevisionItem {
  id: string;
  sessionId: string;
  artifactKey: string;
  version: number;
  source: "ai" | "user";
  kind: ArtifactKind;
  codeLang: string;
  title: string;
  content: string;
  metadata: ArtifactMetadata;
  createdAt: number;
}

export const createArtifactRevisionSchema = z.object({
  sessionId: z.string().min(1).max(128),
  artifactKey: z.string().min(1).max(200),
  source: z.enum(["ai", "user"]).default("user"),
  kind: z.enum(ARTIFACT_KINDS),
  codeLang: z.string().min(1).max(40).default("text"),
  title: z.string().min(1).max(200),
  content: z.string().max(6_000_000),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).refine(value=>["xlsx","docx","pptx"].includes(value.kind) || value.content.length<=1_000_000,{path:["content"]});

export type CreateArtifactRevisionInput = z.infer<
  typeof createArtifactRevisionSchema
>;

export const deleteArtifactRevisionSchema = z.object({
  id: z.string().min(1).max(128),
});
