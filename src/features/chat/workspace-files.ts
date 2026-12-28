import fs from "fs";
import path from "path";
import { and, asc, eq, isNull, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import {
  type WorkspaceFileKind,
  type WorkspaceFileMetadata,
} from "./workspace-file-parsers";
import {
  resolveWorkspaceStoredFile,
  getChatWorkspacesDir,
  getWorkspaceFileRowById,
} from "@/lib/chat-files/workspace-file-storage";
import {
  computeQuickMetadata,
  deleteDiskFileIfUnreferenced,
  expandWorkspaceIngestInputs,
  MAX_WORKSPACE_FILES_PER_SCOPE,
  normalizeWorkspaceRelativePath,
  validateWorkspaceIngestItem,
} from "./workspace-filesHelpers";
export {
  resolveWorkspaceStoredFile,
  getWorkspaceFileRowById,
} from "@/lib/chat-files/workspace-file-storage";
export {
  buildWorkspaceManifestPrompt,
  buildWorkspaceMediaParts,
} from "./workspace-file-context";

export interface ChatWorkspaceFileItem {
  id: string;
  sessionId: string | null;
  projectId: string | null;
  scope: "session" | "project";
  relativePath: string;
  originalName: string;
  mediaType: string;
  kind: WorkspaceFileKind;
  size: number;
  metadata: WorkspaceFileMetadata;
  url: string;
  createdAt: number;
}

export interface IngestWorkspaceFileInput {
  buffer: Buffer;
  originalName: string;
  relativePath?: string;
  mimeType?: string;
}

function rowToItem(
  row: typeof schema.chatWorkspaceFiles.$inferSelect,
  scope: "session" | "project"
): ChatWorkspaceFileItem {
  return {
    id: row.id,
    sessionId: row.sessionId,
    projectId: row.projectId,
    scope,
    relativePath: row.relativePath,
    originalName: row.originalName,
    mediaType: row.mediaType,
    kind: row.kind as WorkspaceFileKind,
    size: row.size,
    metadata: safeJsonParse<WorkspaceFileMetadata>(row.metadataJson, {}),
    url: `/api/chat/workspace-files/${row.id}`,
    createdAt: row.createdAt,
  };
}

function persistIngestedWorkspaceFile(params: {
  db: ReturnType<typeof getDb>;
  existing: typeof schema.chatWorkspaceFiles.$inferSelect | undefined;
  id: string;
  sessionId: string | null;
  projectId: string | null;
  scope: "session" | "project";
  rel: string;
  storedFileName: string;
  mediaType: string;
  kind: WorkspaceFileKind;
  size: number;
  metadata: WorkspaceFileMetadata;
}): ChatWorkspaceFileItem {
  const {
    db,
    existing,
    id,
    sessionId,
    projectId,
    scope,
    rel,
    storedFileName,
    mediaType,
    kind,
    size,
    metadata,
  } = params;
  const now = Date.now();
  const originalName = path.basename(rel).slice(0, 200);

  if (existing) {
    db.update(schema.chatWorkspaceFiles)
      .set({
        originalName,
        storedFileName,
        mediaType,
        kind,
        size,
        metadataJson: JSON.stringify(metadata),
        createdAt: now,
      })
      .where(eq(schema.chatWorkspaceFiles.id, existing.id))
      .run();
    deleteDiskFileIfUnreferenced(existing.storedFileName);
    return {
      id: existing.id,
      sessionId: existing.sessionId,
      projectId: existing.projectId,
      scope,
      relativePath: rel,
      originalName,
      mediaType,
      kind,
      size,
      metadata,
      url: `/api/chat/workspace-files/${existing.id}`,
      createdAt: now,
    };
  }

  const row = {
    id,
    sessionId: scope === "session" ? sessionId : null,
    courseSessionId: null,
    projectId: scope === "project" ? projectId : null,
    relativePath: rel,
    originalName,
    storedFileName,
    mediaType,
    kind,
    size,
    metadataJson: JSON.stringify(metadata),
    createdAt: now,
  };
  db.insert(schema.chatWorkspaceFiles).values(row).run();
  return rowToItem(row, scope);
}

export async function ingestWorkspaceFiles(opts: {
  sessionId?: string | null;
  projectId?: string | null;
  files: IngestWorkspaceFileInput[];
}): Promise<{
  uploaded: ChatWorkspaceFileItem[];
  skipped: Array<{ path: string; reason: string }>;
}> {
  const sessionId = opts.sessionId?.trim() || null;
  const projectId = opts.projectId?.trim() || null;
  if (!sessionId && !projectId) {
    throw new Error("Either sessionId or projectId is required");
  }

  const db = getDb();
  const scope: "session" | "project" = sessionId ? "session" : "project";
  const scopeWhere = sessionId
    ? and(
        eq(schema.chatWorkspaceFiles.sessionId, sessionId),
        isNull(schema.chatWorkspaceFiles.projectId)
      )
    : and(
        eq(schema.chatWorkspaceFiles.projectId, projectId!),
        isNull(schema.chatWorkspaceFiles.sessionId)
      );

  const existingCount = db
    .select({ id: schema.chatWorkspaceFiles.id })
    .from(schema.chatWorkspaceFiles)
    .where(scopeWhere)
    .all().length;

  let remainingSlots = Math.max(0, MAX_WORKSPACE_FILES_PER_SCOPE - existingCount);
  const uploaded: ChatWorkspaceFileItem[] = [];
  const skipped: Array<{ path: string; reason: string }> = [];
  const expanded = await expandWorkspaceIngestInputs(opts.files, skipped);
  const dir = getChatWorkspacesDir();

  for (const item of expanded) {
    const rel = normalizeWorkspaceRelativePath(
      item.relativePath,
      item.originalName
    );
    const check = validateWorkspaceIngestItem(item, rel);
    if (!check.ok) {
      skipped.push({ path: rel, reason: check.reason });
      continue;
    }

    const existing = db
      .select()
      .from(schema.chatWorkspaceFiles)
      .where(and(scopeWhere, eq(schema.chatWorkspaceFiles.relativePath, rel)))
      .get();

    if (!existing && remainingSlots <= 0) {
      skipped.push({
        path: rel,
        reason: `Workspace limit (${MAX_WORKSPACE_FILES_PER_SCOPE} files) reached`,
      });
      continue;
    }

    const id = createId("wsf");
    const storedFileName = `${id}.${check.classified.ext}`;
    const fullPath = path.join(dir, storedFileName);
    fs.writeFileSync(fullPath, item.buffer);

    const metadata = await computeQuickMetadata(
      fullPath,
      check.classified.kind,
      check.classified.ext,
      item.originalName,
      check.classified.language
    );

    if (!existing) remainingSlots -= 1;
    uploaded.push(
      persistIngestedWorkspaceFile({
        db,
        existing,
        id,
        sessionId,
        projectId,
        scope,
        rel,
        storedFileName,
        mediaType: check.classified.mediaType,
        kind: check.classified.kind,
        size: item.buffer.length,
        metadata,
      })
    );
  }

  return { uploaded, skipped };
}

export function listWorkspaceFilesForContext(opts: {
  sessionId?: string | null;
  projectId?: string | null;
}): ChatWorkspaceFileItem[] {
  const db = getDb();
  const byPath = new Map<string, ChatWorkspaceFileItem>();

  if (opts.projectId) {
    const projRows = db
      .select()
      .from(schema.chatWorkspaceFiles)
      .where(
        and(
          eq(schema.chatWorkspaceFiles.projectId, opts.projectId),
          isNull(schema.chatWorkspaceFiles.sessionId)
        )
      )
      .orderBy(asc(schema.chatWorkspaceFiles.relativePath))
      .all();
    for (const r of projRows) {
      byPath.set(r.relativePath, rowToItem(r, "project"));
    }
  }

  if (opts.sessionId) {
    const sessRows = db
      .select()
      .from(schema.chatWorkspaceFiles)
      .where(
        and(
          eq(schema.chatWorkspaceFiles.sessionId, opts.sessionId),
          isNull(schema.chatWorkspaceFiles.projectId)
        )
      )
      .orderBy(asc(schema.chatWorkspaceFiles.relativePath))
      .all();
    for (const r of sessRows) {
      byPath.set(r.relativePath, rowToItem(r, "session"));
    }
  }

  return Array.from(byPath.values()).sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath)
  );
}

export function deleteWorkspaceFile(fileId: string): boolean {
  const db = getDb();
  const row = getWorkspaceFileRowById(fileId);
  if (!row) return false;
  db.delete(schema.chatWorkspaceFiles)
    .where(eq(schema.chatWorkspaceFiles.id, fileId))
    .run();
  deleteDiskFileIfUnreferenced(row.storedFileName);
  return true;
}

export function pinWorkspaceFileToProject(
  fileId: string,
  projectId: string
): ChatWorkspaceFileItem | null {
  const db = getDb();
  const row = getWorkspaceFileRowById(fileId);
  if (!row) return null;

  const existing = db
    .select()
    .from(schema.chatWorkspaceFiles)
    .where(
      and(
        eq(schema.chatWorkspaceFiles.projectId, projectId),
        isNull(schema.chatWorkspaceFiles.sessionId),
        eq(schema.chatWorkspaceFiles.relativePath, row.relativePath)
      )
    )
    .get();

  const now = Date.now();
  if (existing) {
    db.update(schema.chatWorkspaceFiles)
      .set({
        storedFileName: row.storedFileName,
        mediaType: row.mediaType,
        kind: row.kind,
        size: row.size,
        metadataJson: row.metadataJson,
        createdAt: now,
      })
      .where(eq(schema.chatWorkspaceFiles.id, existing.id))
      .run();
    if (existing.storedFileName !== row.storedFileName) {
      deleteDiskFileIfUnreferenced(existing.storedFileName);
    }
    return rowToItem(
      { ...existing, storedFileName: row.storedFileName, createdAt: now },
      "project"
    );
  }

  const newRow = {
    id: createId("wsf"),
    sessionId: null,
    courseSessionId: null,
    projectId,
    relativePath: row.relativePath,
    originalName: row.originalName,
    storedFileName: row.storedFileName,
    mediaType: row.mediaType,
    kind: row.kind,
    size: row.size,
    metadataJson: row.metadataJson,
    createdAt: now,
  };
  db.insert(schema.chatWorkspaceFiles).values(newRow).run();
  return rowToItem(newRow, "project");
}

export function cleanupWorkspaceFilesForDeletedSession(sessionId: string): void {
  try {
    const db = getDb();
    const rows = db
      .select({ storedFileName: schema.chatWorkspaceFiles.storedFileName })
      .from(schema.chatWorkspaceFiles)
      .where(eq(schema.chatWorkspaceFiles.sessionId, sessionId))
      .all();
    if (rows.length === 0) return;

    const otherUsed = new Set(
      db
        .select({ storedFileName: schema.chatWorkspaceFiles.storedFileName })
        .from(schema.chatWorkspaceFiles)
        .where(ne(schema.chatWorkspaceFiles.sessionId, sessionId))
        .all()
        .map((r) => r.storedFileName)
    );

    for (const r of rows) {
      if (otherUsed.has(r.storedFileName)) continue;
      const full = resolveWorkspaceStoredFile(r.storedFileName);
      if (full) {
        try {
          fs.unlinkSync(full);
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // non-fatal
  }
}
