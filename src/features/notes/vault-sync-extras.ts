import fs from "fs";
import path from "path";
import { isNull } from "drizzle-orm";
import { getDb, getNoteAssetsDir, getNoteAttachmentsDir, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import type { JsonCanvasData } from "@/contracts";
import type { VaultSyncMode } from "@/features/settings/domain-settings-types";
import {
  assertPathWithinVault,
  sanitizeSegment,
} from "./vault-sync-helpers";

const ASSETS_SUBDIR = "_assets";
const MAX_SYNC_BINARY_BYTES = 50 * 1024 * 1024;
const SAFE_BASENAME_RE = /^[A-Za-z0-9._-]{1,180}$/;

function copyFileSafe(src: string, dest: string, realVaultDir: string): void {
  assertPathWithinVault(dest, realVaultDir);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

export function syncVaultAttachmentsWithFolder(
  dir: string,
  dryRun: boolean,
  mode: VaultSyncMode
): { attachmentsPushed: number; attachmentsPulled: number } {
  let attachmentsPushed = 0;
  let attachmentsPulled = 0;

  const db = getDb();
  const realVaultDir = fs.existsSync(dir) ? fs.realpathSync(dir) : path.resolve(dir);
  const diskAssetsDir = path.join(realVaultDir, ASSETS_SUBDIR);

  const noteAssetsDir = getNoteAssetsDir();
  const noteAttachmentsDir = getNoteAttachmentsDir();

  // 1. Push active DB attachments + note-assets images -> <syncDir>/_assets/
  if (mode === "two_way" || mode === "push_only") {
    const activeAttachments = db
      .select({
        id: schema.noteAttachments.id,
        storedName: schema.noteAttachments.storedName,
        fileSize: schema.noteAttachments.fileSize,
      })
      .from(schema.noteAttachments)
      .where(isNull(schema.noteAttachments.deletedAt))
      .all();

    for (const att of activeAttachments) {
      if (!SAFE_BASENAME_RE.test(att.storedName)) continue;
      if (att.fileSize > MAX_SYNC_BINARY_BYTES) continue;
      const src = path.join(noteAttachmentsDir, att.storedName);
      if (!fs.existsSync(src)) continue;
      const dest = path.join(diskAssetsDir, att.storedName);
      let needsCopy = true;
      try {
        const destStat = fs.statSync(dest);
        const srcStat = fs.statSync(src);
        if (destStat.size === srcStat.size) needsCopy = false;
      } catch {
        needsCopy = true;
      }
      if (needsCopy) {
        if (!dryRun) copyFileSafe(src, dest, realVaultDir);
        attachmentsPushed += 1;
      }
    }

    if (fs.existsSync(noteAssetsDir)) {
      for (const entry of fs.readdirSync(noteAssetsDir, { withFileTypes: true })) {
        if (!entry.isFile() || !SAFE_BASENAME_RE.test(entry.name)) continue;
        const src = path.join(noteAssetsDir, entry.name);
        const srcStat = fs.statSync(src);
        if (srcStat.size > MAX_SYNC_BINARY_BYTES) continue;
        const dest = path.join(diskAssetsDir, entry.name);
        let needsCopy = true;
        try {
          if (fs.statSync(dest).size === srcStat.size) needsCopy = false;
        } catch {
          needsCopy = true;
        }
        if (needsCopy) {
          if (!dryRun) copyFileSafe(src, dest, realVaultDir);
          attachmentsPushed += 1;
        }
      }
    }
  }

  // 2. Pull disk _assets image/attachment files missing locally
  if ((mode === "two_way" || mode === "pull_only") && fs.existsSync(diskAssetsDir)) {
    for (const entry of fs.readdirSync(diskAssetsDir, { withFileTypes: true })) {
      if (!entry.isFile() || !SAFE_BASENAME_RE.test(entry.name)) continue;
      const src = path.join(diskAssetsDir, entry.name);
      const srcStat = fs.statSync(src);
      if (srcStat.size > MAX_SYNC_BINARY_BYTES) continue;

      if (/^img_[A-Za-z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/i.test(entry.name)) {
        const dest = path.join(noteAssetsDir, entry.name);
        if (!fs.existsSync(dest)) {
          if (!dryRun) fs.copyFileSync(src, dest);
          attachmentsPulled += 1;
        }
      } else if (/^att_[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/i.test(entry.name)) {
        const dest = path.join(noteAttachmentsDir, entry.name);
        if (!fs.existsSync(dest)) {
          if (!dryRun) fs.copyFileSync(src, dest);
          attachmentsPulled += 1;
        }
      }
    }
  }

  return { attachmentsPushed, attachmentsPulled };
}

function walkCanvasFiles(rootDir: string, limit = 300): string[] {
  const results: string[] = [];
  const walk = (cur: string) => {
    if (results.length >= limit) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= limit) return;
      if (entry.name.startsWith(".") || entry.name === ASSETS_SUBDIR) continue;
      const abs = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
      } else if (entry.isFile() && /\.canvas$/i.test(entry.name)) {
        results.push(path.relative(rootDir, abs).replace(/\\/g, "/"));
      }
    }
  };
  if (fs.existsSync(rootDir)) walk(rootDir);
  return results;
}

export function syncVaultCanvasesWithFolder(
  dir: string,
  dryRun: boolean,
  mode: VaultSyncMode,
  folderPathById: Map<string, string>,
  ensureFolderChain: (relFolderPath: string) => string | null
): { canvasesPushed: number; canvasesPulled: number } {
  let canvasesPushed = 0;
  let canvasesPulled = 0;

  const db = getDb();
  const realVaultDir = fs.existsSync(dir) ? fs.realpathSync(dir) : path.resolve(dir);
  const activeCanvases = db
    .select()
    .from(schema.noteCanvases)
    .where(isNull(schema.noteCanvases.deletedAt))
    .all();

  const canvasTitleSet = new Set<string>();

  if (mode === "two_way" || mode === "push_only") {
    for (const c of activeCanvases) {
      const folderRel = c.folderId ? folderPathById.get(c.folderId) || "" : "";
      const safeName = sanitizeSegment(c.title || "Untitled", "Untitled");
      const relPath = folderRel ? `${folderRel}/${safeName}.canvas` : `${safeName}.canvas`;
      canvasTitleSet.add(relPath.toLowerCase());
      const absPath = path.join(realVaultDir, relPath);

      let existingRaw = "";
      try {
        if (fs.existsSync(absPath)) existingRaw = fs.readFileSync(absPath, "utf8");
      } catch {
        existingRaw = "";
      }

      const parsed = safeJsonParse<JsonCanvasData>(c.dataJson, { nodes: [], edges: [] });
      const formatted = JSON.stringify(parsed, null, 2);
      if (existingRaw.trim() !== formatted.trim()) {
        if (!dryRun) {
          assertPathWithinVault(absPath, realVaultDir);
          fs.mkdirSync(path.dirname(absPath), { recursive: true });
          fs.writeFileSync(absPath, formatted, "utf8");
        }
        canvasesPushed += 1;
      }
    }
  } else {
    for (const c of activeCanvases) {
      const folderRel = c.folderId ? folderPathById.get(c.folderId) || "" : "";
      const safeName = sanitizeSegment(c.title || "Untitled", "Untitled");
      const relPath = folderRel ? `${folderRel}/${safeName}.canvas` : `${safeName}.canvas`;
      canvasTitleSet.add(relPath.toLowerCase());
    }
  }

  if (mode === "two_way" || mode === "pull_only") {
    const diskCanvases = walkCanvasFiles(realVaultDir);
    const now = Date.now();
    for (const relPath of diskCanvases) {
      if (canvasTitleSet.has(relPath.toLowerCase())) continue;
      const absPath = path.join(realVaultDir, relPath);
      try {
        const raw = fs.readFileSync(absPath, "utf8");
        const parsed = JSON.parse(raw) as Partial<JsonCanvasData>;
        if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) continue;
        const folderRel = path.posix.dirname(relPath);
        const folderId = folderRel === "." ? null : ensureFolderChain(folderRel);
        const title = path.posix.basename(relPath, ".canvas").trim() || "Canvas";
        if (!dryRun) {
          db.insert(schema.noteCanvases)
            .values({
              id: createId("ncnv"),
              title,
              folderId,
              dataJson: JSON.stringify(parsed),
              deletedAt: null,
              deletedOriginalFolderId: null,
              deletedBatchId: null,
              createdAt: now,
              updatedAt: now,
            })
            .run();
        }
        canvasesPulled += 1;
      } catch {
        // skip invalid .canvas JSON
      }
    }
  }

  return { canvasesPushed, canvasesPulled };
}
