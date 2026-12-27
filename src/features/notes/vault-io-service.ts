import JSZip from "jszip";
import { getDb, getSqlite, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { normalizeNoteKey } from "@/lib/notes/wikilink-parser";
import { rebuildAllNoteLinks } from "./link-index-service";
import {
  exportVaultToZip,
  MAX_TOTAL_UNCOMPRESSED_BYTES,
  MAX_ZIP_ENTRIES,
} from "./vault-export-service";
import { parseObsidianFrontmatter } from "./vault-frontmatter";
import {
  cleanupWrittenAssets,
  createFolderChainEnsurer,
  createImageRemapper,
  extractZipVaultEntries,
  importMarkdownNoteEntry,
  importPendingCanvases,
  type VaultImportSummary,
} from "./vault-io-serviceHelpers";

export { exportVaultToZip, parseObsidianFrontmatter, type VaultImportSummary };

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
    throw new ApiError(400, `ZIP archive has too many files (max ${MAX_ZIP_ENTRIES})`);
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
  const writtenAssetFilePaths: string[] = [];

  // Phase 1: Bounded async extraction in memory (images persisted lazily only if actually referenced by imported notes)
  const { bufferedImagesByKey, parsedMarkdownEntries, pendingCanvases } =
    await extractZipVaultEntries(allEntries, budget, summary);
  const remapImportedImages = createImageRemapper(
    bufferedImagesByKey,
    writtenAssetFilePaths,
    summary
  );

  // Phase 2: Commit all folders, notes, canvases, and link index atomically in one SQLite transaction
  const db = getDb();
  const sqlite = getSqlite();

  const commitTx = sqlite.transaction(() => {
    const ensureFolderChain = createFolderChainEnsurer(db, summary);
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

    const txCtx = {
      db,
      conflictMode,
      summary,
      ensureFolderChain,
      remapImportedImages,
      existingNoteIds,
      knownNoteIds,
      noteIdByTitle,
      importedPathToNoteId,
    };

    for (const mdEntry of parsedMarkdownEntries) {
      importMarkdownNoteEntry(txCtx, mdEntry);
    }
    importPendingCanvases(txCtx, pendingCanvases);
    rebuildAllNoteLinks();
  });

  try {
    commitTx();
  } catch (err) {
    cleanupWrittenAssets(writtenAssetFilePaths);
    throw err;
  }
  return summary;
}
