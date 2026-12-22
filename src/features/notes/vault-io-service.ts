import fs from "fs";
import JSZip from "jszip";
import { eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type { JsonCanvasData, NoteCategory } from "@/contracts";
import {
  jsonCanvasDataSchema,
  NOTE_MAX_CONTENT_BYTES,
  truncateUtf8Bytes,
} from "./schemas";
import { extractInlineTags, normalizeNoteKey } from "./wikilink-parser";
import { rebuildAllNoteLinks } from "./link-index-service";
import { resolveNoteImageAsset, saveNoteImageAsset } from "./asset-service";
import {
  exportVaultToZip,
  MAX_IMAGE_ENTRY_BYTES,
  MAX_TEXT_ENTRY_BYTES,
  MAX_TOTAL_UNCOMPRESSED_BYTES,
  MAX_ZIP_ENTRIES,
  readZipEntryBounded,
  safeDecodeUriComponent,
} from "./vault-export-service";
import { parseObsidianFrontmatter } from "./vault-frontmatter";

const SAFE_PW_ID_RE = /^[A-Za-z0-9_-]{3,80}$/;

export { exportVaultToZip, parseObsidianFrontmatter };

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
      const bodyWithImages = truncateUtf8Bytes(
        remapImportedImages(fm.body).trim(),
        NOTE_MAX_CONTENT_BYTES
      );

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
