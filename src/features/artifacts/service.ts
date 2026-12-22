import { randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import {
  ARTIFACT_KINDS,
  type ArtifactKind,
  type ArtifactMetadata,
  type ArtifactRevisionItem,
  type CreateArtifactRevisionInput,
} from "./schemas";

function isArtifactKind(value: string): value is ArtifactKind {
  return (ARTIFACT_KINDS as readonly string[]).includes(value);
}

function parseMetadata(raw: string): ArtifactMetadata {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as ArtifactMetadata;
    }
  } catch {
    // ignore malformed metadata
  }
  return {};
}

function toRevisionItem(
  row: typeof schema.chatArtifactRevisions.$inferSelect
): ArtifactRevisionItem {
  return {
    id: row.id,
    sessionId: row.sessionId,
    artifactKey: row.artifactKey,
    version: row.version,
    source: row.source === "ai" ? "ai" : "user",
    kind: isArtifactKind(row.kind) ? row.kind : "code",
    codeLang: row.codeLang,
    title: row.title,
    content: row.content,
    metadata: parseMetadata(row.metadataJson),
    createdAt: row.createdAt,
  };
}

export function listArtifactRevisions(
  sessionId: string,
  artifactKey?: string
): ArtifactRevisionItem[] {
  const db = getDb();
  const whereClause = artifactKey
    ? and(
        eq(schema.chatArtifactRevisions.sessionId, sessionId),
        eq(schema.chatArtifactRevisions.artifactKey, artifactKey)
      )
    : eq(schema.chatArtifactRevisions.sessionId, sessionId);

  const rows = db
    .select()
    .from(schema.chatArtifactRevisions)
    .where(whereClause)
    .orderBy(asc(schema.chatArtifactRevisions.createdAt))
    .all();

  return rows.map(toRevisionItem);
}

export function createArtifactRevision(
  input: CreateArtifactRevisionInput
): ArtifactRevisionItem {
  const db = getDb();

  const session = db
    .select({ id: schema.chatSessions.id })
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, input.sessionId))
    .get();
  if (!session) {
    throw new ApiError(404, "Chat session not found");
  }

  const latest = db
    .select({ version: schema.chatArtifactRevisions.version })
    .from(schema.chatArtifactRevisions)
    .where(
      and(
        eq(schema.chatArtifactRevisions.sessionId, input.sessionId),
        eq(schema.chatArtifactRevisions.artifactKey, input.artifactKey)
      )
    )
    .orderBy(desc(schema.chatArtifactRevisions.version))
    .get();

  const nextVersion = (latest?.version ?? 0) + 1;
  const now = Date.now();
  const id = randomUUID();

  db.insert(schema.chatArtifactRevisions)
    .values({
      id,
      sessionId: input.sessionId,
      artifactKey: input.artifactKey,
      version: nextVersion,
      source: input.source,
      kind: input.kind,
      codeLang: input.codeLang,
      title: input.title,
      content: input.content,
      metadataJson: JSON.stringify(input.metadata ?? {}),
      createdAt: now,
    })
    .run();

  const created = db
    .select()
    .from(schema.chatArtifactRevisions)
    .where(eq(schema.chatArtifactRevisions.id, id))
    .get();

  if (!created) {
    throw new ApiError(500, "Failed to persist artifact revision");
  }
  return toRevisionItem(created);
}

export function deleteArtifactRevision(id: string): void {
  const db = getDb();
  db.delete(schema.chatArtifactRevisions)
    .where(eq(schema.chatArtifactRevisions.id, id))
    .run();
}
