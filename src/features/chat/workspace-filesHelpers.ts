import fs from "fs";
import path from "path";
import JSZip from "jszip";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { assertSafeZipArchive } from "@/lib/adapters/zip-safety";
import {
  classifyWorkspaceFile,
  extractWorkspaceFileContent,
  isZipFileName,
  shouldIgnoreWorkspacePath,
  type WorkspaceFileKind,
  type WorkspaceFileMetadata,
} from "./workspace-file-parsers";
import { resolveWorkspaceStoredFile } from "@/lib/chat-files/workspace-file-storage";
import type { IngestWorkspaceFileInput } from "./workspace-files";

const MAX_WORKSPACE_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_WORKSPACE_FILES_PER_SCOPE = 150;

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

export function deleteDiskFileIfUnreferenced(storedFileName: string): void {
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

export async function computeQuickMetadata(
  filePath: string,
  kind: WorkspaceFileKind,
  ext: string,
  originalName: string,
  language?: string
): Promise<WorkspaceFileMetadata> {
  try {
    if (kind === "image" || kind === "audio") return {};
    if (
      kind === "code" ||
      kind === "data" ||
      (kind === "document" && ext !== "docx" && ext !== "html")
    ) {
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

export async function expandWorkspaceIngestInputs(
  files: IngestWorkspaceFileInput[],
  skipped: Array<{ path: string; reason: string }>
): Promise<IngestWorkspaceFileInput[]> {
  const expanded: IngestWorkspaceFileInput[] = [];
  for (const input of files) {
    const rel = normalizeWorkspaceRelativePath(
      input.relativePath,
      input.originalName
    );
    if (!isZipFileName(input.originalName, input.mimeType)) {
      expanded.push({ ...input, relativePath: rel });
      continue;
    }
    try {
      await assertSafeZipArchive(input.buffer, {
        maxEntries: 500,
        maxTotalBytes: 80 * 1024 * 1024,
        maxEntryBytes: MAX_WORKSPACE_FILE_BYTES,
      });
      const zip = await JSZip.loadAsync(input.buffer);
      const zipBase = path.basename(
        input.originalName,
        path.extname(input.originalName)
      );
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
  }
  return expanded;
}

export function validateWorkspaceIngestItem(
  item: IngestWorkspaceFileInput,
  rel: string
):
  | {
      ok: true;
      classified: NonNullable<ReturnType<typeof classifyWorkspaceFile>>;
    }
  | { ok: false; reason: string } {
  if (shouldIgnoreWorkspacePath(rel)) {
    return { ok: false, reason: "Ignored build/system path" };
  }
  if (item.buffer.length === 0) {
    return { ok: false, reason: "Empty file" };
  }
  if (item.buffer.length > MAX_WORKSPACE_FILE_BYTES) {
    return { ok: false, reason: "Exceeds 25 MB limit" };
  }
  const classified = classifyWorkspaceFile(item.originalName, item.mimeType);
  if (!classified) {
    return { ok: false, reason: "Unsupported file format" };
  }
  return { ok: true, classified };
}
