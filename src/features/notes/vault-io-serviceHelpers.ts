import fs from "fs";
import type JSZip from "jszip";
import { eq } from "drizzle-orm";
import { type getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import {
  jsonCanvasDataSchema,
  NOTE_MAX_CONTENT_BYTES,
  truncateUtf8Bytes,
} from "./schemas";
import { extractInlineTags, normalizeNoteKey } from "@/lib/notes/wikilink-parser";
import { resolveNoteImageAsset, saveNoteImageAsset } from "./asset-service";
import {
  MAX_IMAGE_ENTRY_BYTES,
  MAX_TEXT_ENTRY_BYTES,
  readZipEntryBounded,
  safeDecodeUriComponent,
} from "./vault-export-service";
import { parseObsidianFrontmatter } from "./vault-frontmatter";

const SAFE_PW_ID_RE = /^[A-Za-z0-9_-]{3,80}$/;

export interface VaultImportSummary {
  foldersCreated: number;
  notesImported: number;
  notesUpdated: number;
  notesSkipped: number;
  canvasesImported: number;
  warnings: string[];
}

interface BufferedImage {
  normPath: string;
  fileName: string;
  buf: Buffer;
  savedUrl?: string;
  failed?: boolean;
}

interface ParsedMarkdownEntry {
  normPath: string;
  dirParts: string[];
  fileName: string;
  rawText: string;
}

interface PendingCanvasEntry {
  dirParts: string[];
  title: string;
  rawJson: string;
}

export async function extractZipVaultEntries(
  allEntries: JSZip.JSZipObject[],
  budget: { remaining: number },
  summary: VaultImportSummary
): Promise<{
  bufferedImagesByKey: Map<string, BufferedImage>;
  parsedMarkdownEntries: ParsedMarkdownEntry[];
  pendingCanvases: PendingCanvasEntry[];
}> {
  const bufferedImagesByKey = new Map<string, BufferedImage>();
  const parsedMarkdownEntries: ParsedMarkdownEntry[] = [];
  const pendingCanvases: PendingCanvasEntry[] = [];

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
        const imgBuf = await readZipEntryBounded(entry, MAX_IMAGE_ENTRY_BYTES, budget);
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

  return { bufferedImagesByKey, parsedMarkdownEntries, pendingCanvases };
}

export function createImageRemapper(
  bufferedImagesByKey: Map<string, BufferedImage>,
  writtenAssetFilePaths: string[],
  summary: VaultImportSummary
): (body: string) => string {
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

  return (body: string): string => {
    if (bufferedImagesByKey.size === 0) return body;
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
}

type NotesDb = ReturnType<typeof getDb>;

export function createFolderChainEnsurer(db: NotesDb, summary: VaultImportSummary) {
  const existingFolders = db.select().from(schema.noteFolders).all();
  const folderKeyToId = new Map<string, string>();
  for (const f of existingFolders) {
    folderKeyToId.set(`${f.parentId || "root"}/${f.name.trim().toLowerCase()}`, f.id);
  }

  return (segments: string[]): string | null => {
    let parentId: string | null = null;
    for (const rawSeg of segments) {
      const seg = rawSeg.trim();
      if (!seg || seg === "." || seg === ".." || seg.startsWith(".")) continue;
      const key = `${parentId || "root"}/${seg.toLowerCase()}`;
      const existingId = folderKeyToId.get(key);
      if (existingId) {
        parentId = existingId;
        continue;
      }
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
    return parentId;
  };
}

function mergeImportedTags(fmTags: string[], bodyWithImages: string): string[] {
  const inlineTags = extractInlineTags(bodyWithImages);
  const seenTagLower = new Set<string>();
  const mergedTags: string[] = [];
  for (const rawTag of [...fmTags, ...inlineTags]) {
    const clean = rawTag.trim().replace(/^#/, "").slice(0, 60);
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (!seenTagLower.has(lower)) {
      seenTagLower.add(lower);
      mergedTags.push(clean);
    }
    if (mergedTags.length >= 50) break;
  }
  return mergedTags;
}

function resolveDuplicateTitle(title: string, noteIdByTitle: Map<string, string>): string {
  let suffix = 1;
  let candidate = "";
  do {
    const suffixStr = suffix === 1 ? " (imported)" : ` (imported ${suffix})`;
    candidate = `${title.slice(0, Math.max(1, 300 - suffixStr.length))}${suffixStr}`;
    suffix++;
  } while (noteIdByTitle.has(normalizeNoteKey(candidate)));
  return candidate;
}

interface NoteImportTxContext {
  db: NotesDb;
  conflictMode: "skip" | "overwrite" | "duplicate";
  summary: VaultImportSummary;
  ensureFolderChain: (segments: string[]) => string | null;
  remapImportedImages: (body: string) => string;
  existingNoteIds: Set<string>;
  knownNoteIds: Set<string>;
  noteIdByTitle: Map<string, string>;
  importedPathToNoteId: Map<string, string>;
}

export function importMarkdownNoteEntry(
  ctx: NoteImportTxContext,
  mdEntry: ParsedMarkdownEntry
): void {
  const {
    db, conflictMode, summary, ensureFolderChain, remapImportedImages,
    existingNoteIds, knownNoteIds, noteIdByTitle, importedPathToNoteId,
  } = ctx;

  const fm = parseObsidianFrontmatter(mdEntry.rawText);
  const baseTitle = mdEntry.fileName.replace(/\.md$/i, "").trim();
  let title = (fm.title || baseTitle || "Untitled").slice(0, 300);

  const normTitle = normalizeNoteKey(title);
  const pwId = fm.pwId && SAFE_PW_ID_RE.test(fm.pwId) ? fm.pwId : "";
  const matchedByPwId = Boolean(pwId && knownNoteIds.has(pwId));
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
    return;
  }

  const folderId = ensureFolderChain(mdEntry.dirParts);
  const bodyWithImages = truncateUtf8Bytes(
    remapImportedImages(fm.body).trim(),
    NOTE_MAX_CONTENT_BYTES
  );
  const mergedTags = mergeImportedTags(fm.tags, bodyWithImages);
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
    if (nextNormTitle) noteIdByTitle.set(nextNormTitle, existingId);
    summary.notesUpdated++;
    importedPathToNoteId.set(mdEntry.normPath, existingId);
    return;
  }

  if (existingId && conflictMode === "duplicate") {
    title = resolveDuplicateTitle(title, noteIdByTitle);
  }

  const id = pwId && !knownNoteIds.has(pwId) ? pwId : createId("note");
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

export function importPendingCanvases(
  ctx: Pick<
    NoteImportTxContext,
    "db" | "summary" | "ensureFolderChain" | "importedPathToNoteId" | "noteIdByTitle"
  >,
  pendingCanvases: PendingCanvasEntry[]
): void {
  const { db, summary, ensureFolderChain, importedPathToNoteId, noteIdByTitle } = ctx;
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
            normalizeNoteKey(normFile.split("/").pop()?.replace(/\.md$/i, "") || "")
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
}

export function cleanupWrittenAssets(writtenAssetFilePaths: string[]): void {
  for (const filePath of writtenAssetFilePaths) {
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // Best-effort asset cleanup on transaction rollback
    }
  }
}
