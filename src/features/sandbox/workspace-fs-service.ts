import fs from "fs";
import path from "path";
import JSZip from "jszip";
import { and, asc, eq, isNull, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  getChatWorkspacesDir,
  resolveWorkspaceStoredFile,
} from "@/lib/chat-files/workspace-file-storage";
import { createId } from "@/lib/utils";
import type { SandboxFileEntry } from "./schemas";
import {
  mirrorSingleFileDelete,
  mirrorSingleFileRename,
  mirrorSingleFileWrite,
} from "./workspace-mirror-fs";

const MAX_SANDBOX_FILES_PER_SCOPE = 80;
const MAX_TEXT_WRITE_BYTES = 4 * 1024 * 1024;
const MAX_READ_TEXT_BYTES = 2 * 1024 * 1024;

const TEXT_EXTENSIONS = new Set([
  "txt", "md", "markdown", "json", "jsonl", "csv", "tsv", "xml", "yaml", "yml",
  "html", "htm", "css", "scss", "less", "svg", "sql", "py", "js", "mjs", "cjs",
  "ts", "mts", "cts", "jsx", "tsx", "sh", "bash", "ps1", "bat", "toml", "ini",
  "env", "gitignore", "dockerfile", "r", "rb", "go", "rs", "java", "c", "h",
  "cpp", "hpp", "cs", "php", "tex", "bib",
]);

const EXT_MEDIA_TYPES: Record<string, { mediaType: string; kind: string }> = {
  py: { mediaType: "text/x-python", kind: "code" },
  js: { mediaType: "text/javascript", kind: "code" },
  mjs: { mediaType: "text/javascript", kind: "code" },
  ts: { mediaType: "text/typescript", kind: "code" },
  jsx: { mediaType: "text/jsx", kind: "code" },
  tsx: { mediaType: "text/tsx", kind: "code" },
  html: { mediaType: "text/html", kind: "code" },
  css: { mediaType: "text/css", kind: "code" },
  svg: { mediaType: "image/svg+xml", kind: "image" },
  sql: { mediaType: "application/sql", kind: "code" },
  json: { mediaType: "application/json", kind: "data" },
  jsonl: { mediaType: "application/x-ndjson", kind: "data" },
  csv: { mediaType: "text/csv", kind: "data" },
  tsv: { mediaType: "text/tab-separated-values", kind: "data" },
  yaml: { mediaType: "text/yaml", kind: "data" },
  yml: { mediaType: "text/yaml", kind: "data" },
  xml: { mediaType: "application/xml", kind: "data" },
  md: { mediaType: "text/markdown", kind: "document" },
  txt: { mediaType: "text/plain", kind: "document" },
  png: { mediaType: "image/png", kind: "image" },
  jpg: { mediaType: "image/jpeg", kind: "image" },
  jpeg: { mediaType: "image/jpeg", kind: "image" },
  webp: { mediaType: "image/webp", kind: "image" },
  pdf: { mediaType: "application/pdf", kind: "pdf" },
  xlsx: { mediaType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", kind: "spreadsheet" },
  sqlite: { mediaType: "application/vnd.sqlite3", kind: "data" },
  db: { mediaType: "application/vnd.sqlite3", kind: "data" },
};

export interface SandboxScope {
  sessionId: string;
  projectId?: string | null;
}

export function normalizeSandboxRelativePath(rawPath: string): string {
  const cleaned = rawPath
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+/g, "/");
  if (!cleaned) {
    throw new Error("File path must not be empty.");
  }
  const segments = cleaned.split("/");
  const safeSegments: string[] = [];
  for (const seg of segments) {
    if (!seg || seg === ".") continue;
    if (seg === ".." || seg.includes("\0") || seg.includes(":")) {
      throw new Error(`Invalid sandbox path segment: "${rawPath}"`);
    }
    safeSegments.push(seg.slice(0, 120));
  }
  if (safeSegments.length === 0) {
    throw new Error(`Invalid sandbox path: "${rawPath}"`);
  }
  const joined = safeSegments.join("/");
  if (joined.length > 240) {
    throw new Error("File path is too long (max 240 chars).");
  }
  return joined;
}

export function classifySandboxFile(relPath: string): {
  ext: string;
  mediaType: string;
  kind: string;
  isText: boolean;
} {
  const base = path.posix.basename(relPath).toLowerCase();
  const ext = base.includes(".") ? base.split(".").pop() ?? "txt" : "txt";
  const mapped = EXT_MEDIA_TYPES[ext];
  const isText = TEXT_EXTENSIONS.has(ext) || mapped?.mediaType.startsWith("text/") || false;
  return {
    ext: ext.replace(/[^a-z0-9]/g, "") || "txt",
    mediaType: mapped?.mediaType ?? (isText ? "text/plain" : "application/octet-stream"),
    kind: mapped?.kind ?? (isText ? "code" : "document"),
    isText,
  };
}

function resolveSessionColumn(sessionId: string): "sessionId" | "courseSessionId" {
  const db = getDb();
  const chatRow = db
    .select({ id: schema.chatSessions.id })
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, sessionId))
    .get();
  if (chatRow) return "sessionId";

  const courseRow = db
    .select({ id: schema.courseChatSessions.id })
    .from(schema.courseChatSessions)
    .where(eq(schema.courseChatSessions.id, sessionId))
    .get();
  if (courseRow) return "courseSessionId";

  throw new Error(`Chat session not found: ${sessionId}`);
}

function rowToSandboxFile(
  row: typeof schema.chatWorkspaceFiles.$inferSelect,
  scope: "session" | "project"
): SandboxFileEntry {
  const { isText } = classifySandboxFile(row.relativePath);
  return {
    id: row.id,
    sessionId: row.sessionId ?? null,
    courseSessionId: row.courseSessionId ?? null,
    projectId: row.projectId ?? null,
    scope,
    relativePath: row.relativePath,
    originalName: row.originalName,
    mediaType: row.mediaType,
    kind: row.kind,
    size: row.size,
    isText,
    url: `/api/chat/workspace-files/${row.id}`,
    createdAt: row.createdAt,
  };
}

function deleteDiskIfUnreferenced(storedFileName: string, excludeRowId?: string): void {
  const db = getDb();
  const other = db
    .select({ id: schema.chatWorkspaceFiles.id })
    .from(schema.chatWorkspaceFiles)
    .where(
      excludeRowId
        ? and(
            eq(schema.chatWorkspaceFiles.storedFileName, storedFileName),
            ne(schema.chatWorkspaceFiles.id, excludeRowId)
          )
        : eq(schema.chatWorkspaceFiles.storedFileName, storedFileName)
    )
    .get();
  if (other) return;
  const fullPath = resolveWorkspaceStoredFile(storedFileName);
  if (fullPath && fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // non-fatal
    }
  }
}

export function listSandboxFiles(scope: SandboxScope): SandboxFileEntry[] {
  const db = getDb();
  const byPath = new Map<string, SandboxFileEntry>();

  if (scope.projectId) {
    const projRows = db
      .select()
      .from(schema.chatWorkspaceFiles)
      .where(
        and(
          eq(schema.chatWorkspaceFiles.projectId, scope.projectId),
          isNull(schema.chatWorkspaceFiles.sessionId),
          isNull(schema.chatWorkspaceFiles.courseSessionId)
        )
      )
      .orderBy(asc(schema.chatWorkspaceFiles.relativePath))
      .all();
    for (const r of projRows) {
      byPath.set(r.relativePath, rowToSandboxFile(r, "project"));
    }
  }

  const sessRows = db
    .select()
    .from(schema.chatWorkspaceFiles)
    .where(
      and(
        eq(schema.chatWorkspaceFiles.sessionId, scope.sessionId),
        isNull(schema.chatWorkspaceFiles.projectId)
      )
    )
    .orderBy(asc(schema.chatWorkspaceFiles.relativePath))
    .all();
  for (const r of sessRows) {
    byPath.set(r.relativePath, rowToSandboxFile(r, "session"));
  }

  const courseRows = db
    .select()
    .from(schema.chatWorkspaceFiles)
    .where(
      and(
        eq(schema.chatWorkspaceFiles.courseSessionId, scope.sessionId),
        isNull(schema.chatWorkspaceFiles.projectId)
      )
    )
    .orderBy(asc(schema.chatWorkspaceFiles.relativePath))
    .all();
  for (const r of courseRows) {
    byPath.set(r.relativePath, rowToSandboxFile(r, "session"));
  }

  return Array.from(byPath.values()).sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath)
  );
}

export function resolveSandboxFileRecord(
  scope: SandboxScope,
  targetPath: string
): { entry: SandboxFileEntry; fullPath: string; storedFileName: string } | null {
  const norm = normalizeSandboxRelativePath(targetPath);
  const files = listSandboxFiles(scope);
  const found =
    files.find((f) => f.relativePath === norm) ??
    files.find((f) => f.relativePath.toLowerCase() === norm.toLowerCase());
  if (!found) return null;

  const db = getDb();
  const row = db
    .select()
    .from(schema.chatWorkspaceFiles)
    .where(eq(schema.chatWorkspaceFiles.id, found.id))
    .get();
  if (!row) return null;
  const fullPath = resolveWorkspaceStoredFile(row.storedFileName);
  if (!fullPath) return null;
  return { entry: found, fullPath, storedFileName: row.storedFileName };
}

export function readSandboxFileText(
  scope: SandboxScope,
  targetPath: string,
  maxBytes = MAX_READ_TEXT_BYTES
): { file: SandboxFileEntry; content: string; truncated: boolean } {
  const resolved = resolveSandboxFileRecord(scope, targetPath);
  if (!resolved) {
    throw new Error(`Sandbox file not found: ${targetPath}`);
  }
  const stat = fs.statSync(resolved.fullPath);
  if (!resolved.entry.isText) {
    throw new Error(`File "${resolved.entry.relativePath}" is binary (${resolved.entry.mediaType}).`);
  }
  const truncated = stat.size > maxBytes;
  const fd = fs.openSync(resolved.fullPath, "r");
  try {
    const readLen = Math.min(stat.size, maxBytes);
    const buf = Buffer.alloc(readLen);
    fs.readSync(fd, buf, 0, readLen, 0);
    return {
      file: resolved.entry,
      content: buf.toString("utf8"),
      truncated,
    };
  } finally {
    fs.closeSync(fd);
  }
}

export function writeSandboxFileBuffer(args: {
  scope: SandboxScope;
  relativePath: string;
  buffer: Buffer;
  skipMirrorWrite?: boolean;
}): SandboxFileEntry {
  const norm = normalizeSandboxRelativePath(args.relativePath);
  if (args.buffer.byteLength > MAX_TEXT_WRITE_BYTES) {
    throw new Error(`File exceeds 4 MB sandbox write limit: ${norm}`);
  }

  const col = resolveSessionColumn(args.scope.sessionId);
  const db = getDb();
  const scopeWhere =
    col === "sessionId"
      ? and(
          eq(schema.chatWorkspaceFiles.sessionId, args.scope.sessionId),
          isNull(schema.chatWorkspaceFiles.projectId)
        )
      : and(
          eq(schema.chatWorkspaceFiles.courseSessionId, args.scope.sessionId),
          isNull(schema.chatWorkspaceFiles.projectId)
        );

  const existing = db
    .select()
    .from(schema.chatWorkspaceFiles)
    .where(and(scopeWhere, eq(schema.chatWorkspaceFiles.relativePath, norm)))
    .get();

  if (!existing) {
    const count = db
      .select({ id: schema.chatWorkspaceFiles.id })
      .from(schema.chatWorkspaceFiles)
      .where(scopeWhere)
      .all().length;
    if (count >= MAX_SANDBOX_FILES_PER_SCOPE) {
      throw new Error(`Sandbox workspace limit (${MAX_SANDBOX_FILES_PER_SCOPE} files) reached.`);
    }
  }

  const classified = classifySandboxFile(norm);
  const id = existing?.id ?? createId("wsf");
  const storedFileName = `${createId("sbf")}.${classified.ext}`;
  const fullPath = path.join(getChatWorkspacesDir(), storedFileName);
  fs.writeFileSync(fullPath, args.buffer);

  const now = Date.now();
  const originalName = path.posix.basename(norm).slice(0, 200);
  const metadataJson = JSON.stringify({
    ...(classified.isText ? { lines: args.buffer.toString("utf8").split("\n").length } : {}),
    language: classified.ext,
  });

  if (existing) {
    db.update(schema.chatWorkspaceFiles)
      .set({
        originalName,
        storedFileName,
        mediaType: classified.mediaType,
        kind: classified.kind,
        size: args.buffer.byteLength,
        metadataJson,
        createdAt: now,
      })
      .where(eq(schema.chatWorkspaceFiles.id, existing.id))
      .run();
    deleteDiskIfUnreferenced(existing.storedFileName, existing.id);
    const updated = db
      .select()
      .from(schema.chatWorkspaceFiles)
      .where(eq(schema.chatWorkspaceFiles.id, existing.id))
      .get()!;
    if (!args.skipMirrorWrite) {
      mirrorSingleFileWrite(args.scope.sessionId, norm, args.buffer);
    }
    return rowToSandboxFile(updated, "session");
  }

  const row = {
    id,
    sessionId: col === "sessionId" ? args.scope.sessionId : null,
    courseSessionId: col === "courseSessionId" ? args.scope.sessionId : null,
    projectId: null,
    relativePath: norm,
    originalName,
    storedFileName,
    mediaType: classified.mediaType,
    kind: classified.kind,
    size: args.buffer.byteLength,
    metadataJson,
    createdAt: now,
  };
  db.insert(schema.chatWorkspaceFiles).values(row).run();
  if (!args.skipMirrorWrite) {
    mirrorSingleFileWrite(args.scope.sessionId, norm, args.buffer);
  }
  return rowToSandboxFile(row, "session");
}

export function writeSandboxFileText(args: {
  scope: SandboxScope;
  relativePath: string;
  content: string;
}): SandboxFileEntry {
  return writeSandboxFileBuffer({
    scope: args.scope,
    relativePath: args.relativePath,
    buffer: Buffer.from(args.content, "utf8"),
  });
}

export function patchSandboxFileText(args: {
  scope: SandboxScope;
  relativePath: string;
  edits: Array<{ find: string; replace: string }>;
}): SandboxFileEntry {
  const { file, content } = readSandboxFileText(args.scope, args.relativePath);
  let next = content;
  for (const { find, replace } of args.edits) {
    const idx = next.indexOf(find);
    if (idx < 0 || idx !== next.lastIndexOf(find)) {
      throw new Error(
        `Patch target must match exactly once in "${file.relativePath}". Read the latest content and provide more surrounding context.`
      );
    }
    next = next.slice(0, idx) + replace + next.slice(idx + find.length);
  }
  return writeSandboxFileText({
    scope: args.scope,
    relativePath: file.relativePath,
    content: next,
  });
}

export function renameSandboxFile(args: {
  scope: SandboxScope;
  oldPath: string;
  newPath: string;
}): SandboxFileEntry {
  const resolved = resolveSandboxFileRecord(args.scope, args.oldPath);
  if (!resolved) {
    throw new Error(`Sandbox file not found: ${args.oldPath}`);
  }
  const nextRel = normalizeSandboxRelativePath(args.newPath);
  if (resolved.entry.scope === "project") {
    const buf = fs.readFileSync(resolved.fullPath);
    return writeSandboxFileBuffer({ scope: args.scope, relativePath: nextRel, buffer: buf });
  }

  const classified = classifySandboxFile(nextRel);
  const db = getDb();
  db.update(schema.chatWorkspaceFiles)
    .set({
      relativePath: nextRel,
      originalName: path.posix.basename(nextRel).slice(0, 200),
      mediaType: classified.mediaType,
      kind: classified.kind,
    })
    .where(eq(schema.chatWorkspaceFiles.id, resolved.entry.id))
    .run();
  const updated = db
    .select()
    .from(schema.chatWorkspaceFiles)
    .where(eq(schema.chatWorkspaceFiles.id, resolved.entry.id))
    .get()!;
  mirrorSingleFileRename(args.scope.sessionId, resolved.entry.relativePath, nextRel);
  return rowToSandboxFile(updated, "session");
}

export function deleteSandboxFile(scope: SandboxScope, targetPath: string): boolean {
  const resolved = resolveSandboxFileRecord(scope, targetPath);
  if (!resolved || resolved.entry.scope === "project") return false;
  const db = getDb();
  db.delete(schema.chatWorkspaceFiles)
    .where(eq(schema.chatWorkspaceFiles.id, resolved.entry.id))
    .run();
  deleteDiskIfUnreferenced(resolved.storedFileName);
  mirrorSingleFileDelete(scope.sessionId, resolved.entry.relativePath);
  return true;
}

export async function exportSandboxZipBuffer(scope: SandboxScope): Promise<Buffer> {
  const files = listSandboxFiles(scope);
  const zip = new JSZip();
  for (const file of files) {
    const resolved = resolveSandboxFileRecord(scope, file.relativePath);
    if (!resolved) continue;
    zip.file(file.relativePath, fs.readFileSync(resolved.fullPath));
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
