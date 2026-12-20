import fs from "fs";
import JSZip from "jszip";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type { JsonCanvasData, NoteCategory } from "@/contracts";
import { resolveNoteImageAsset } from "./asset-service";

export const MAX_ZIP_ENTRIES = 2000;
export const MAX_TOTAL_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;
export const MAX_TEXT_ENTRY_BYTES = 2 * 1024 * 1024;
export const MAX_IMAGE_ENTRY_BYTES = 10 * 1024 * 1024;
export const MAX_NOTE_CONTENT_CHARS = 200_000;
const SAFE_YAML_KEY_RE = /^[A-Za-z0-9_-]{1,60}$/;

export function sanitizePathSegment(name: string, fallback: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "");
  return (cleaned || fallback).slice(0, 120);
}

export function escapeYaml(val: string): string {
  return `"${val.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ")}"`;
}

export function safeDecodeUriComponent(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function readZipEntryBounded(
  entry: JSZip.JSZipObject,
  maxBytes: number,
  budget: { remaining: number }
): Promise<Buffer> {
  const limit = Math.min(maxBytes, budget.remaining);
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    const stream = entry.nodeStream("nodebuffer");

    stream.on("data", (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > limit) {
        settled = true;
        if ("destroy" in stream && typeof stream.destroy === "function") {
          stream.destroy();
        }
        reject(
          new ApiError(
            400,
            "ZIP archive exceeds safe uncompressed size limits"
          )
        );
        return;
      }
      chunks.push(chunk);
    });
    stream.on("end", () => {
      if (settled) return;
      settled = true;
      budget.remaining -= total;
      resolve(Buffer.concat(chunks, total));
    });
    stream.on("error", (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function buildFolderPathMap(
  folders: Array<{ id: string; name: string; parentId: string | null }>
): Map<string, string> {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const cache = new Map<string, string>();

  const resolvePath = (id: string, stack = new Set<string>()): string => {
    const cached = cache.get(id);
    if (cached !== undefined) return cached;
    if (stack.has(id)) return "";
    stack.add(id);

    const folder = byId.get(id);
    if (!folder) return "";
    const seg = sanitizePathSegment(folder.name, "Folder");
    const parentPath = folder.parentId ? resolvePath(folder.parentId, stack) : "";
    const full = parentPath ? `${parentPath}/${seg}` : seg;
    cache.set(id, full);
    return full;
  };

  for (const f of folders) {
    resolvePath(f.id);
  }
  return cache;
}

/**
 * Export the entire PageWise Notes Vault into an Obsidian-compatible .zip archive
 * preserving nested folder hierarchy, Markdown notes with YAML frontmatter,
 * [[wikilinks]], ![[embeds]], image attachments, and JSON Canvas 1.0 .canvas files.
 */
export async function exportVaultToZip(): Promise<Buffer> {
  const db = getDb();
  const folders = db.select().from(schema.noteFolders).all();
  const notes = db.select().from(schema.notes).all();
  const canvases = db.select().from(schema.noteCanvases).all();
  const docs = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .all();

  const docTitleMap = new Map(docs.map((d) => [d.id, d.title]));
  const folderPaths = buildFolderPathMap(folders);

  const zip = new JSZip();
  const usedPaths = new Set<string>();

  const uniqueZipPath = (dir: string, base: string, ext: string): string => {
    const prefix = dir ? `${dir}/` : "";
    let candidate = `${prefix}${base}${ext}`;
    let counter = 2;
    while (usedPaths.has(candidate.toLowerCase())) {
      candidate = `${prefix}${base} (${counter})${ext}`;
      counter++;
    }
    usedPaths.add(candidate.toLowerCase());
    return candidate;
  };

  for (const [, folderPath] of folderPaths) {
    if (folderPath) {
      zip.folder(folderPath);
    }
  }

  const noteFilePathById = new Map<string, string>();
  const bundledAssets = new Set<string>();
  const assetUrlRe = /\/api\/notes\/assets\/([A-Za-z0-9_-]+\.(?:png|jpg|jpeg|webp|gif))/gi;

  for (const note of notes) {
    const dir = note.folderId ? folderPaths.get(note.folderId) || "" : "";
    const base = sanitizePathSegment(note.title || "Untitled", "Untitled");
    const filePath = uniqueZipPath(dir, base, ".md");
    noteFilePathById.set(note.id, filePath);

    const depth = dir ? dir.split("/").filter(Boolean).length : 0;
    const relativePrefix = depth > 0 ? "../".repeat(depth) : "";

    const tags = safeJsonParse<string[]>(note.tagsJson, []);
    const aliases = safeJsonParse<string[]>(note.aliasesJson, []);
    const properties = safeJsonParse<Record<string, string>>(note.propertiesJson, {});

    const fm: string[] = ["---"];
    fm.push(`pw_id: ${escapeYaml(note.id)}`);
    fm.push(`title: ${escapeYaml(note.title || base)}`);
    if (aliases.length > 0) {
      fm.push("aliases:");
      for (const a of aliases) fm.push(`  - ${escapeYaml(a)}`);
    }
    if (tags.length > 0) {
      fm.push("tags:");
      for (const tg of tags) fm.push(`  - ${escapeYaml(tg)}`);
    }
    if (note.category && note.category !== "general") {
      fm.push(`category: ${note.category}`);
    }
    if (note.isPinned) fm.push("pinned: true");
    if (note.dailyDate) fm.push(`daily_date: ${note.dailyDate}`);
    if (note.documentId) {
      const docTitle = docTitleMap.get(note.documentId) || note.documentId;
      fm.push(`pagewise_document: ${escapeYaml(docTitle)}`);
      fm.push(`pagewise_document_id: ${escapeYaml(note.documentId)}`);
    }
    if (note.unitIndex !== null) {
      fm.push(`pagewise_unit: ${note.unitIndex}`);
      if (note.unitLabel) fm.push(`pagewise_unit_label: ${escapeYaml(note.unitLabel)}`);
    }
    for (const [k, v] of Object.entries(properties)) {
      if (
        !SAFE_YAML_KEY_RE.test(k) ||
        [
          "pw_id",
          "title",
          "aliases",
          "tags",
          "category",
          "pinned",
          "daily_date",
          "pagewise_document",
          "pagewise_document_id",
          "pagewise_unit",
          "pagewise_unit_label",
          "created",
          "updated",
        ].includes(k)
      ) {
        continue;
      }
      fm.push(`${k}: ${escapeYaml(String(v))}`);
    }
    fm.push(`created: ${new Date(note.createdAt).toISOString()}`);
    fm.push(`updated: ${new Date(note.updatedAt).toISOString()}`);
    fm.push("---");
    fm.push("");

    const body = (note.content || "").replace(assetUrlRe, (full, assetName: string) => {
      const resolved = resolveNoteImageAsset(assetName);
      if (!resolved) return full;
      if (!bundledAssets.has(assetName)) {
        bundledAssets.add(assetName);
        zip.file(`attachments/${assetName}`, fs.readFileSync(resolved.filePath));
      }
      return `${relativePrefix}attachments/${assetName}`;
    });
    zip.file(filePath, `${fm.join("\n")}${body}${body.endsWith("\n") ? "" : "\n"}`);
  }

  for (const canvas of canvases) {
    const dir = canvas.folderId ? folderPaths.get(canvas.folderId) || "" : "";
    const base = sanitizePathSegment(canvas.title || "Canvas", "Canvas");
    const filePath = uniqueZipPath(dir, base, ".canvas");

    const parsed = safeJsonParse<JsonCanvasData>(canvas.dataJson, {
      nodes: [],
      edges: [],
    });

    const normalizedNodes = (parsed.nodes || []).map((node) => {
      if (node.type === "file" && node.pwNoteId) {
        const mappedPath = noteFilePathById.get(node.pwNoteId);
        if (mappedPath) {
          return { ...node, file: mappedPath };
        }
      }
      return node;
    });

    zip.file(
      filePath,
      JSON.stringify(
        { nodes: normalizedNodes, edges: parsed.edges || [] },
        null,
        2
      )
    );
  }

  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}

interface ParsedFrontmatter {
  pwId?: string;
  title?: string;
  tags: string[];
  aliases: string[];
  category?: NoteCategory;
  isPinned?: boolean;
  dailyDate?: string | null;
  properties: Record<string, string>;
  body: string;
}

