import fs from "fs";
import JSZip from "jszip";
import { eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type { JsonCanvasData, NoteCategory } from "@/contracts";
import { jsonCanvasDataSchema } from "./schemas";
import { extractInlineTags, normalizeNoteKey } from "./wikilink-parser";
import { rebuildAllNoteLinks } from "./link-index-service";
import { resolveNoteImageAsset, saveNoteImageAsset } from "./asset-service";

const MAX_ZIP_ENTRIES = 2000;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_TEXT_ENTRY_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_IMAGE_ENTRY_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_NOTE_CONTENT_CHARS = 200_000;
const SAFE_YAML_KEY_RE = /^[A-Za-z0-9_-]{1,60}$/;
const SAFE_PW_ID_RE = /^[A-Za-z0-9_-]{3,80}$/;

function sanitizePathSegment(name: string, fallback: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "");
  return (cleaned || fallback).slice(0, 120);
}

function escapeYaml(val: string): string {
  return `"${val.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ")}"`;
}

function safeDecodeUriComponent(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

async function readZipEntryBounded(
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

function unquoteYaml(val: string): string {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  return trimmed;
}

function splitYamlFlowArray(inner: string): string[] {
  const items: string[] = [];
  let cur = "";
  let quote: '"' | "'" | null = null;
  let escape = false;

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (escape) {
      cur += ch;
      escape = false;
      continue;
    }
    if (ch === "\\" && quote === '"') {
      cur += ch;
      escape = true;
      continue;
    }
    if ((ch === '"' || ch === "'") && !quote) {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === quote) {
      quote = null;
      cur += ch;
      continue;
    }
    if (ch === "," && !quote) {
      const cleaned = unquoteYaml(cur).replace(/^#/, "").trim();
      if (cleaned) items.push(cleaned);
      cur = "";
      continue;
    }
    cur += ch;
  }
  const tail = unquoteYaml(cur).replace(/^#/, "").trim();
  if (tail) items.push(tail);
  return items;
}

function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseObsidianFrontmatter(rawInput: string): ParsedFrontmatter {
  const raw = rawInput.replace(/^\uFEFF/, "");
  const result: ParsedFrontmatter = {
    tags: [],
    aliases: [],
    properties: {},
    body: raw,
  };

  // Handle both non-empty and empty YAML frontmatter blocks
  const match = /^---\r?\n(?:([\s\S]*?)\r?\n)?---(?:\r?\n|$)([\s\S]*)$/.exec(raw);
  if (!match) return result;

  const yamlBlock = match[1] || "";
  // Strip at most one blank separator line immediately after closing `---`
  result.body = match[2].replace(/^\r?\n/, "");

  const lines = yamlBlock.split(/\r?\n/);
  let activeListKey: "tags" | "aliases" | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    if (activeListKey && /^-\s+(.+)$/.test(trimmed)) {
      const item = unquoteYaml(trimmed.replace(/^-\s+/, "")).replace(/^#/, "");
      if (item) {
        if (activeListKey === "tags") result.tags.push(item);
        else result.aliases.push(item);
      }
      continue;
    }

    const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(trimmed);
    if (!kv) {
      activeListKey = null;
      continue;
    }

    const key = kv[1];
    const val = kv[2].trim();
    activeListKey = null;

    if (key === "tags" || key === "aliases") {
      if (!val) {
        activeListKey = key;
      } else if (val.startsWith("[") && val.endsWith("]")) {
        const items = splitYamlFlowArray(val.slice(1, -1));
        if (key === "tags") result.tags.push(...items);
        else result.aliases.push(...items);
      } else {
        const single = unquoteYaml(val).replace(/^#/, "");
        if (single) {
          if (key === "tags") result.tags.push(single);
          else result.aliases.push(single);
        }
      }
      continue;
    }

    const unquoted = unquoteYaml(val);
    if (key === "pw_id") {
      if (unquoted) result.pwId = unquoted;
    } else if (key === "title") result.title = unquoted;
    else if (
      key === "category" &&
      ["general", "key_idea", "question", "review"].includes(unquoted)
    ) {
      result.category = unquoted as NoteCategory;
    } else if (key === "pinned") {
      result.isPinned = unquoted.toLowerCase() === "true";
    } else if (key === "daily_date" && isValidCalendarDate(unquoted)) {
      result.dailyDate = unquoted;
    } else if (
      ![
        "pw_id",
        "created",
        "updated",
        "pagewise_document",
        "pagewise_document_id",
        "pagewise_unit",
        "pagewise_unit_label",
      ].includes(key) &&
      SAFE_YAML_KEY_RE.test(key) &&
      unquoted &&
      Object.keys(result.properties).length < 50
    ) {
      result.properties[key] = unquoted.slice(0, 500);
    }
  }

  return result;
}

export interface VaultImportSummary {
  foldersCreated: number;
  notesImported: number;
  notesUpdated: number;
  notesSkipped: number;
  canvasesImported: number;
  warnings: string[];
}

/**
 * Import an Obsidian-compatible .zip archive into the PageWise Vault.
 * Validates archive integrity, enforces decompression caps, and commits DB changes atomically.
 */
export async function importVaultFromZip(
  buffer: Buffer,
  options: { conflictMode?: "skip" | "overwrite" | "duplicate" } = {}
): Promise<VaultImportSummary> {
  const conflictMode = options.conflictMode ?? "skip";
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new ApiError(400, "Invalid or corrupted ZIP archive");
  }

  const allEntries = Object.values(zip.files).filter((e) => !e.dir);
  if (allEntries.length > MAX_ZIP_ENTRIES) {
    throw new ApiError(
      400,
      `ZIP archive has too many files (max ${MAX_ZIP_ENTRIES})`
    );
  }

  const summary: VaultImportSummary = {
    foldersCreated: 0,
    notesImported: 0,
    notesUpdated: 0,
    notesSkipped: 0,
    canvasesImported: 0,
    warnings: [],
  };

  const budget = { remaining: MAX_TOTAL_UNCOMPRESSED_BYTES };
  interface BufferedImage {
    normPath: string;
    fileName: string;
    buf: Buffer;
    savedUrl?: string;
    failed?: boolean;
  }
  const bufferedImagesByKey = new Map<string, BufferedImage>();
  const writtenAssetFilePaths: string[] = [];
  const parsedMarkdownEntries: Array<{
    normPath: string;
    dirParts: string[];
    fileName: string;
    rawText: string;
  }> = [];
  const pendingCanvases: Array<{
    dirParts: string[];
    title: string;
    rawJson: string;
  }> = [];

  // Phase 1: Bounded async extraction in memory (images persisted lazily only if actually referenced by imported notes)
  for (const entry of allEntries) {
    const normPath = entry.name.replace(/\\/g, "/").replace(/^\/+/, "");
    if (
      normPath.startsWith("__MACOSX/") ||
      normPath.split("/").some((seg) => seg.startsWith(".") || seg === "..")
    ) {
      continue;
    }

    const parts = normPath.split("/").filter(Boolean);
    const fileName = parts[parts.length - 1] || "";
    const dirParts = parts.slice(0, -1);

    if (/\.(png|jpe?g|webp|gif)$/i.test(fileName)) {
      try {
        const imgBuf = await readZipEntryBounded(
          entry,
          MAX_IMAGE_ENTRY_BYTES,
          budget
        );
        const item: BufferedImage = { normPath, fileName, buf: imgBuf };
        bufferedImagesByKey.set(normPath.toLowerCase(), item);
        if (!bufferedImagesByKey.has(fileName.toLowerCase())) {
          bufferedImagesByKey.set(fileName.toLowerCase(), item);
        }
      } catch (err) {
        if (err instanceof ApiError && err.message.includes("uncompressed")) {
          throw err;
        }
        summary.warnings.push(`Skipped invalid image "${normPath}"`);
      }
    } else if (fileName.toLowerCase().endsWith(".md")) {
      const buf = await readZipEntryBounded(entry, MAX_TEXT_ENTRY_BYTES, budget);
      parsedMarkdownEntries.push({
        normPath,
        dirParts,
        fileName,
        rawText: buf.toString("utf8"),
      });
    } else if (fileName.toLowerCase().endsWith(".canvas")) {
      const buf = await readZipEntryBounded(entry, MAX_TEXT_ENTRY_BYTES, budget);
      pendingCanvases.push({
        dirParts,
        title: fileName.replace(/\.canvas$/i, "").trim() || "Canvas",
        rawJson: buf.toString("utf8"),
      });
    }
  }

  const persistBufferedImage = (clean: string): string | null => {
    const normClean = clean.replace(/\\/g, "/");
    const direct = bufferedImagesByKey.get(normClean.toLowerCase());
    const base = bufferedImagesByKey.get(
      (normClean.split("/").pop() || "").toLowerCase()
    );
    const item = direct || base;
    if (!item || item.failed) return null;
    if (item.savedUrl) return item.savedUrl;
    try {
      const saved = saveNoteImageAsset(item.buf, item.fileName);
      item.savedUrl = saved.url;
      const resolved = resolveNoteImageAsset(saved.fileName);
      if (resolved) writtenAssetFilePaths.push(resolved.filePath);
      return saved.url;
    } catch {
      item.failed = true;
      summary.warnings.push(`Skipped invalid image "${item.normPath}"`);
      return null;
    }
  };

  const remapImportedImages = (body: string): string => {
    if (bufferedImagesByKey.size === 0) return body;
    // Standard markdown images supporting angle brackets, spaces, and optional title caption:
    // ![alt](<path> "title") or ![alt](path/to/img.png "title") or ![alt](path/to/my img.png)
    let out = body.replace(
      /!\[([^\]]*)\]\((?:<([^>\n]+)>|([^)\n]+?))(?:[ \t]+((?:"[^"\n]*"|'[^'\n]*')))?\)/g,
      (
        full,
        alt: string,
        angleTarget?: string,
        plainTarget?: string,
        titlePart?: string
      ) => {
        const rawTarget = (angleTarget || plainTarget || "").trim();
        if (!rawTarget || /^https?:\/\//i.test(rawTarget)) return full;
        const clean = safeDecodeUriComponent(rawTarget)
          .replace(/\\/g, "/")
          .replace(/^(?:\.\.\/|\.\/)+/, "");
        const mapped = persistBufferedImage(clean);
        if (!mapped) return full;
        return titlePart ? `![${alt}](${mapped} ${titlePart})` : `![${alt}](${mapped})`;
      }
    );
    // Obsidian wiki image embeds ![[foo.png]] or ![[attachments/foo.png]]
    out = out.replace(
      /!\[\[([^\]|\n]+\.(?:png|jpe?g|webp|gif))(?:\|[^\]]*)?\]\]/gi,
      (full, rawTarget: string) => {
        const clean = rawTarget
          .trim()
          .replace(/\\/g, "/")
          .replace(/^(?:\.\.\/|\.\/)+/, "");
        const mapped = persistBufferedImage(clean);
        if (!mapped) return full;
        const alt = (clean.split("/").pop() || "image").replace(/\.[^.]+$/, "");
        return `![${alt}](${mapped})`;
      }
    );
    return out;
  };

  // Phase 2: Commit all folders, notes, canvases, and link index atomically in one SQLite transaction
  const db = getDb();
  const sqlite = getSqlite();

  const commitTx = sqlite.transaction(() => {
    const existingFolders = db.select().from(schema.noteFolders).all();
    const folderKeyToId = new Map<string, string>();
    for (const f of existingFolders) {
      folderKeyToId.set(
        `${f.parentId || "root"}/${f.name.trim().toLowerCase()}`,
        f.id
      );
    }

    const ensureFolderChain = (segments: string[]): string | null => {
      let parentId: string | null = null;
      for (const rawSeg of segments) {
        const seg = rawSeg.trim();
        if (!seg || seg === "." || seg === ".." || seg.startsWith(".")) continue;
        const key = `${parentId || "root"}/${seg.toLowerCase()}`;
        const existingId = folderKeyToId.get(key);
        if (existingId) {
          parentId = existingId;
        } else {
          const now = Date.now();
          const id = createId("nfld");
          db.insert(schema.noteFolders)
            .values({
              id,
              name: seg.slice(0, 120),
              parentId,
              icon: seg.toLowerCase() === "daily" ? "calendar" : "",
              sortOrder: 0,
              createdAt: now,
              updatedAt: now,
            })
            .run();
          folderKeyToId.set(key, id);
          summary.foldersCreated++;
          parentId = id;
        }
      }
      return parentId;
    };

    const existingNotes = db
      .select({ id: schema.notes.id, title: schema.notes.title })
      .from(schema.notes)
      .all();
    const existingNoteIds = new Set(existingNotes.map((n) => n.id));
    const knownNoteIds = new Set(existingNoteIds);
    const noteIdByTitle = new Map<string, string>();
    for (const n of existingNotes) {
      const k = normalizeNoteKey(n.title);
      if (k && !noteIdByTitle.has(k)) noteIdByTitle.set(k, n.id);
    }

    const importedPathToNoteId = new Map<string, string>();

    for (const mdEntry of parsedMarkdownEntries) {
      const fm = parseObsidianFrontmatter(mdEntry.rawText);
      const baseTitle = mdEntry.fileName.replace(/\.md$/i, "").trim();
      let title = (fm.title || baseTitle || "Untitled").slice(0, 300);

      const normTitle = normalizeNoteKey(title);
      const pwId = fm.pwId && SAFE_PW_ID_RE.test(fm.pwId) ? fm.pwId : "";
      const matchedByPwId = Boolean(pwId && knownNoteIds.has(pwId));
      // With a valid pw_id, title collisions with a *different* note must not
      // discard the archive note. Only fall back to title matching for legacy
      // exports that have no pw_id.
      const existingId = matchedByPwId
        ? pwId
        : pwId
          ? undefined
          : normTitle
            ? noteIdByTitle.get(normTitle)
            : undefined;
      const existedBeforeImport = Boolean(existingId && existingNoteIds.has(existingId));
      const canConflictWithExisting = Boolean(
        existingId && (matchedByPwId || existedBeforeImport)
      );
      const now = Date.now();

      if (existingId && canConflictWithExisting && conflictMode === "skip") {
        summary.notesSkipped++;
        importedPathToNoteId.set(mdEntry.normPath, existingId);
        continue;
      }

      const folderId = ensureFolderChain(mdEntry.dirParts);
      const bodyWithImages = remapImportedImages(fm.body)
        .trim()
        .slice(0, MAX_NOTE_CONTENT_CHARS);

      // Case-insensitive tag deduplication
      const inlineTags = extractInlineTags(bodyWithImages);
      const seenTagLower = new Set<string>();
      const mergedTags: string[] = [];
      for (const rawTag of [...fm.tags, ...inlineTags]) {
        const clean = rawTag.trim().replace(/^#/, "").slice(0, 60);
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (!seenTagLower.has(lower)) {
          seenTagLower.add(lower);
          mergedTags.push(clean);
        }
        if (mergedTags.length >= 50) break;
      }

      const cleanAliases = Array.from(
        new Set(fm.aliases.map((a) => a.trim().slice(0, 120)).filter(Boolean))
      ).slice(0, 30);

      if (existingId && canConflictWithExisting && conflictMode === "overwrite") {
        db.update(schema.notes)
          .set({
            title,
            folderId,
            content: bodyWithImages,
            category: fm.category || "general",
            tagsJson: JSON.stringify(mergedTags),
            aliasesJson: JSON.stringify(cleanAliases),
            propertiesJson: JSON.stringify(fm.properties),
            dailyDate: fm.dailyDate ?? null,
            isPinned: fm.isPinned ? 1 : 0,
            updatedAt: now,
          })
          .where(eq(schema.notes.id, existingId))
          .run();
        const nextNormTitle = normalizeNoteKey(title);
        if (nextNormTitle) {
          noteIdByTitle.set(nextNormTitle, existingId);
        }
        summary.notesUpdated++;
        importedPathToNoteId.set(mdEntry.normPath, existingId);
        continue;
      }

      if (existingId && conflictMode === "duplicate") {
        let suffix = 1;
        let candidate = "";
        do {
          const suffixStr =
            suffix === 1 ? " (imported)" : ` (imported ${suffix})`;
          candidate = `${title.slice(0, Math.max(1, 300 - suffixStr.length))}${suffixStr}`;
          suffix++;
        } while (noteIdByTitle.has(normalizeNoteKey(candidate)));
        title = candidate;
      }

      // Preserve the archive's pw_id when it is safe and unused, so backup /
      // restore keeps note identity (canvases, backlinks, references).
      const id =
        pwId && !knownNoteIds.has(pwId) ? pwId : createId("note");
      db.insert(schema.notes)
        .values({
          id,
          documentId: null,
          folderId,
          title,
          content: bodyWithImages,
          category: fm.category || "general",
          tagsJson: JSON.stringify(mergedTags),
          aliasesJson: JSON.stringify(cleanAliases),
          propertiesJson: JSON.stringify(fm.properties),
          dailyDate: fm.dailyDate ?? null,
          unitIndex: null,
          unitLabel: "",
          isPinned: fm.isPinned ? 1 : 0,
          sourceType: "import",
          createdAt: now,
          updatedAt: now,
        })
        .run();

      noteIdByTitle.set(normalizeNoteKey(title), id);
      knownNoteIds.add(id);
      importedPathToNoteId.set(mdEntry.normPath, id);
      summary.notesImported++;
    }

    for (const c of pendingCanvases) {
      try {
        const rawParsed = JSON.parse(c.rawJson) as unknown;
        const validated = jsonCanvasDataSchema.safeParse(rawParsed);
        if (!validated.success) {
          summary.warnings.push(`Skipped invalid canvas "${c.title}.canvas"`);
          continue;
        }
        const folderId = ensureFolderChain(c.dirParts);
        const nodes = validated.data.nodes.map((node) => {
          if (node.type === "file" && node.file) {
            const normFile = node.file.replace(/\\/g, "/").replace(/^\/+/, "");
            const direct = importedPathToNoteId.get(normFile);
            const byName = noteIdByTitle.get(
              normalizeNoteKey(
                normFile
                  .split("/")
                  .pop()
                  ?.replace(/\.md$/i, "") || ""
              )
            );
            const resolved = direct || byName;
            if (resolved) return { ...node, pwNoteId: resolved };
          }
          return node;
        });

        const now = Date.now();
        db.insert(schema.noteCanvases)
          .values({
            id: createId("ncnv"),
            title: c.title.slice(0, 200),
            folderId,
            dataJson: JSON.stringify({ nodes, edges: validated.data.edges }),
            createdAt: now,
            updatedAt: now,
          })
          .run();
        summary.canvasesImported++;
      } catch {
        summary.warnings.push(`Could not parse canvas "${c.title}.canvas"`);
      }
    }

    rebuildAllNoteLinks();
  });

  try {
    commitTx();
  } catch (err) {
    for (const filePath of writtenAssetFilePaths) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // Best-effort asset cleanup on transaction rollback
      }
    }
    throw err;
  }
  return summary;
}
