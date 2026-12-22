import fs from "fs";
import path from "path";
import JSZip from "jszip";
import { and, asc, eq, isNull, ne } from "drizzle-orm";
import { getDataDir, getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { assertSafeZipArchive } from "@/lib/adapters/zip-safety";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ResolvedAttachmentPart } from "./attachments";
import {
  classifyWorkspaceFile,
  extractWorkspaceFileContent,
  isZipFileName,
  shouldIgnoreWorkspacePath,
  type WorkspaceFileKind,
  type WorkspaceFileMetadata,
} from "./workspace-file-parsers";

export const MAX_WORKSPACE_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_WORKSPACE_FILES_PER_SCOPE = 150;
const SAFE_STORED_NAME_RE = /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/;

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

export function getChatWorkspacesDir(): string {
  const dir = path.join(getDataDir(), "chat-workspaces");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function resolveWorkspaceStoredFile(storedFileName: string): string | null {
  const clean = storedFileName.trim();
  if (!SAFE_STORED_NAME_RE.test(clean)) return null;
  const dir = getChatWorkspacesDir();
  const full = path.resolve(dir, clean);
  const rel = path.relative(dir, full);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
  try {
    if (!fs.statSync(full).isFile()) return null;
    return full;
  } catch {
    return null;
  }
}

export function normalizeWorkspaceRelativePath(
  rawPath: string | undefined,
  fallbackName: string
): string {
  const source = (rawPath && rawPath.trim() ? rawPath : fallbackName)
    .replace(/\\/g, "/")
    .replace(/^\/+/, "");
  const cleanSegments = source
    .split("/")
    .map((s) => s.trim())
    .filter((s) => s && s !== "." && s !== "..");
  if (cleanSegments.length === 0) {
    return path.basename(fallbackName || "file.txt").slice(0, 180);
  }
  return cleanSegments.join("/").slice(0, 320);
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

function deleteDiskFileIfUnreferenced(storedFileName: string): void {
  const db = getDb();
  const stillUsed = db
    .select({ id: schema.chatWorkspaceFiles.id })
    .from(schema.chatWorkspaceFiles)
    .where(eq(schema.chatWorkspaceFiles.storedFileName, storedFileName))
    .get();
  if (stillUsed) return;
  const full = resolveWorkspaceStoredFile(storedFileName);
  if (full) {
    try {
      fs.unlinkSync(full);
    } catch {
      // ignore cleanup error
    }
  }
}

async function computeQuickMetadata(
  filePath: string,
  kind: WorkspaceFileKind,
  ext: string,
  originalName: string,
  language?: string
): Promise<WorkspaceFileMetadata> {
  try {
    if (kind === "image" || kind === "audio") return {};
    if (kind === "code" || kind === "data" || (kind === "document" && ext !== "docx" && ext !== "html")) {
      const text = fs.readFileSync(filePath, "utf8");
      return {
        language,
        lineCount: text ? text.split("\n").length : 0,
        charCount: text.length,
      };
    }
    const extracted = await extractWorkspaceFileContent({
      filePath,
      kind,
      ext,
      originalName,
      language,
    });
    return extracted.metadata;
  } catch {
    return language ? { language } : {};
  }
}

export interface IngestWorkspaceFileInput {
  buffer: Buffer;
  originalName: string;
  relativePath?: string;
  mimeType?: string;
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

  // Flatten any ZIP files into individual entries
  const expanded: IngestWorkspaceFileInput[] = [];
  for (const input of opts.files) {
    const rel = normalizeWorkspaceRelativePath(input.relativePath, input.originalName);
    if (isZipFileName(input.originalName, input.mimeType)) {
      try {
        await assertSafeZipArchive(input.buffer, {
          maxEntries: 500,
          maxTotalBytes: 80 * 1024 * 1024,
          maxEntryBytes: MAX_WORKSPACE_FILE_BYTES,
        });
        const zip = await JSZip.loadAsync(input.buffer);
        const zipBase = path.basename(input.originalName, path.extname(input.originalName));
        const entries = Object.values(zip.files).filter((e) => !e.dir);
        for (const entry of entries) {
          const entryRel = normalizeWorkspaceRelativePath(
            entry.name.includes("/") ? entry.name : `${zipBase}/${entry.name}`,
            path.basename(entry.name)
          );
          if (shouldIgnoreWorkspacePath(entryRel)) continue;
          const buf = await entry.async("nodebuffer");
          expanded.push({
            buffer: buf,
            originalName: path.basename(entryRel),
            relativePath: entryRel,
          });
        }
      } catch (err) {
        skipped.push({
          path: rel,
          reason: err instanceof Error ? err.message : "Failed to unpack ZIP",
        });
      }
    } else {
      expanded.push({ ...input, relativePath: rel });
    }
  }

  const dir = getChatWorkspacesDir();
  for (const item of expanded) {
    const rel = normalizeWorkspaceRelativePath(item.relativePath, item.originalName);
    if (shouldIgnoreWorkspacePath(rel)) {
      skipped.push({ path: rel, reason: "Ignored build/system path" });
      continue;
    }
    if (item.buffer.length === 0) {
      skipped.push({ path: rel, reason: "Empty file" });
      continue;
    }
    if (item.buffer.length > MAX_WORKSPACE_FILE_BYTES) {
      skipped.push({ path: rel, reason: "Exceeds 25 MB limit" });
      continue;
    }
    const classified = classifyWorkspaceFile(item.originalName, item.mimeType);
    if (!classified) {
      skipped.push({ path: rel, reason: "Unsupported file format" });
      continue;
    }

    // Check if replacing an existing path in the same scope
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
    const storedFileName = `${id}.${classified.ext}`;
    const fullPath = path.join(dir, storedFileName);
    fs.writeFileSync(fullPath, item.buffer);

    const metadata = await computeQuickMetadata(
      fullPath,
      classified.kind,
      classified.ext,
      item.originalName,
      classified.language
    );
    const now = Date.now();

    if (existing) {
      db.update(schema.chatWorkspaceFiles)
        .set({
          originalName: path.basename(rel).slice(0, 200),
          storedFileName,
          mediaType: classified.mediaType,
          kind: classified.kind,
          size: item.buffer.length,
          metadataJson: JSON.stringify(metadata),
          createdAt: now,
        })
        .where(eq(schema.chatWorkspaceFiles.id, existing.id))
        .run();
      deleteDiskFileIfUnreferenced(existing.storedFileName);
      uploaded.push({
        id: existing.id,
        sessionId: existing.sessionId,
        projectId: existing.projectId,
        scope,
        relativePath: rel,
        originalName: path.basename(rel).slice(0, 200),
        mediaType: classified.mediaType,
        kind: classified.kind,
        size: item.buffer.length,
        metadata,
        url: `/api/chat/workspace-files/${existing.id}`,
        createdAt: now,
      });
    } else {
      remainingSlots -= 1;
      const row = {
        id,
        sessionId: scope === "session" ? sessionId : null,
        projectId: scope === "project" ? projectId : null,
        relativePath: rel,
        originalName: path.basename(rel).slice(0, 200),
        storedFileName,
        mediaType: classified.mediaType,
        kind: classified.kind,
        size: item.buffer.length,
        metadataJson: JSON.stringify(metadata),
        createdAt: now,
      };
      db.insert(schema.chatWorkspaceFiles).values(row).run();
      uploaded.push(rowToItem(row, scope));
    }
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

export function getWorkspaceFileRowById(
  fileId: string
): typeof schema.chatWorkspaceFiles.$inferSelect | undefined {
  return getDb()
    .select()
    .from(schema.chatWorkspaceFiles)
    .where(eq(schema.chatWorkspaceFiles.id, fileId))
    .get();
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
    return rowToItem({ ...existing, storedFileName: row.storedFileName, createdAt: now }, "project");
  }

  const newRow = {
    id: createId("wsf"),
    sessionId: null,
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

function formatBytesShort(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function buildWorkspaceManifestPrompt(
  files: ChatWorkspaceFileItem[],
  locale: "vi" | "en"
): string {
  if (files.length === 0) return "";
  const capped = files.slice(0, 80);
  const lines = capped.map((f) => {
    const metaParts: string[] = [f.kind, formatBytesShort(f.size)];
    if (f.metadata.lineCount) metaParts.push(`${f.metadata.lineCount} lines`);
    if (f.metadata.pageCount) metaParts.push(`${f.metadata.pageCount} pages`);
    if (f.metadata.slideCount) metaParts.push(`${f.metadata.slideCount} slides`);
    if (f.metadata.sheetNames?.length) {
      metaParts.push(`sheets: ${f.metadata.sheetNames.slice(0, 5).join(", ")}`);
    }
    if (f.scope === "project") metaParts.push("project-knowledge");
    return `- ${f.relativePath} (${metaParts.join(" · ")})`;
  });

  if (files.length > capped.length) {
    lines.push(
      locale === "vi"
        ? `- ... và ${files.length - capped.length} tệp khác (dùng list_workspace_files để xem đầy đủ)`
        : `- ... and ${files.length - capped.length} more file(s) (call list_workspace_files to view all)`
    );
  }

  return locale === "vi"
    ? `[WORKSPACE FILES — Tệp & thư mục người dùng đã tải lên (${files.length} tệp)]\n${lines.join("\n")}\n\nQUY TẮC LÀM VIỆC VỚI WORKSPACE FILES:\n- Dùng \`list_workspace_files\`, \`search_workspace_files\`, \`read_workspace_file\`, và \`inspect_spreadsheet\` để đọc/tra cứu nội dung tệp theo nhu cầu thay vì đoán nội dung.\n- Khi trả lời, trích dẫn rõ tên đường dẫn tệp (và số dòng / trang / sheet / slide nếu có).`
    : `[WORKSPACE FILES — User uploaded files & folders (${files.length} files)]\n${lines.join("\n")}\n\nWORKSPACE FILE RULES:\n- Use \`list_workspace_files\`, \`search_workspace_files\`, \`read_workspace_file\`, and \`inspect_spreadsheet\` to inspect file contents on demand instead of guessing.\n- Cite exact file paths (and line/page/sheet/slide numbers where applicable).`;
}

export function buildWorkspaceMediaParts(
  files: ChatWorkspaceFileItem[],
  caps: ModelCapabilities
): ResolvedAttachmentPart[] {
  const parts: ResolvedAttachmentPart[] = [];
  const mediaFiles = files
    .filter((f) => f.kind === "image" || f.kind === "audio")
    .slice(0, 4);

  for (const f of mediaFiles) {
    const row = getWorkspaceFileRowById(f.id);
    if (!row) continue;
    const fullPath = resolveWorkspaceStoredFile(row.storedFileName);
    if (!fullPath) continue;
    if (f.kind === "image" && caps.supportsVision) {
      parts.push({
        type: "image",
        image: fs.readFileSync(fullPath),
        mediaType: f.mediaType,
      });
    } else if (f.kind === "audio" && caps.supportsAudioNative) {
      parts.push({
        type: "file",
        data: fs.readFileSync(fullPath),
        mediaType: f.mediaType,
      });
    }
  }
  return parts;
}
