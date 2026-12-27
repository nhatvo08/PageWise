import fs from "fs";
import os from "os";
import path from "path";
import Database from "better-sqlite3";
import JSZip from "jszip";
import type { ApkgFlashcardInput } from "./anki-models";
import {
  ANKI_COLLECTION_SCHEMA_SQL,
  createAssetRegistry,
  insertAnkiCollectionRow,
  insertFlashcardsIntoSqlite,
} from "./anki-apkgHelpers";
export { type ApkgFlashcardInput, formatTextForAnkiHtml } from "./anki-models";

const DECK_BASE_ID = 1710000001001;

/**
 * Generates a valid Anki `.apkg` archive (`collection.anki21` + `media` JSON + embedded media blobs)
 * supporting Basic Q&A, Cloze, MathJax LaTeX, and Image Occlusion flashcards.
 */
export async function exportFlashcardsToAnkiApkg(params: {
  deckName: string;
  flashcards: ApkgFlashcardInput[];
  assetsDir?: string;
}): Promise<Buffer> {
  const deckName = params.deckName.trim() || "PageWise";
  const deckId = DECK_BASE_ID;
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-apkg-"));
  const dbFile = path.join(tmpDir, "collection.anki21");
  const { mediaFiles, registerAsset } = createAssetRegistry(params.assetsDir);

  try {
    const sqlite = new Database(dbFile);
    try {
      sqlite.exec(ANKI_COLLECTION_SCHEMA_SQL);
      insertAnkiCollectionRow(sqlite, { deckId, deckName, nowMs, nowSec });
      insertFlashcardsIntoSqlite(sqlite, {
        deckId,
        deckName,
        nowMs,
        nowSec,
        flashcards: params.flashcards,
        registerAsset,
      });
    } finally {
      sqlite.close();
    }

    const dbBytes = fs.readFileSync(dbFile);
    const zip = new JSZip();
    zip.file("collection.anki21", dbBytes);

    const mediaManifest: Record<string, string> = {};
    for (const m of mediaFiles) {
      mediaManifest[String(m.index)] = m.fileName;
      zip.file(String(m.index), m.buffer);
    }
    zip.file("media", JSON.stringify(mediaManifest));

    return await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup error
    }
  }
}
