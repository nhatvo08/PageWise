import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { pipeline } from "node:stream/promises";
import JSZip from "jszip";
import { crc32 } from "node:zlib";
import { z } from "zod";
import { getDataDir, getSqlite, closeDbConnection } from "@/db";
import { clearEncryptionKeyCache } from "@/lib/crypto";
import { ApiError } from "@/shared/api/route-handler";
import { MAX_REQUEST_BODY_BYTES } from "@/lib/security/body-limits";
import pkg from "../../../package.json";

const folders = ["uploads", "note-assets", "course-audio"];
const database = "pagewise.db";
const maxBytes = 256 * 1024 * 1024;
export const zipLimit = MAX_REQUEST_BODY_BYTES - 65536;
const manifestSchema = z.object({
  version: z.literal(1), timestamp: z.string().datetime(), appVersion: z.string().min(1),
  schemaCount: z.number().int().positive(), hasSecret: z.boolean(),
});

function invalid(): never { throw new ApiError(400, "Invalid PageWise backup"); }
function checkSize(bytes: number, limit = maxBytes) {
  if (bytes > limit) throw new ApiError(413, "Backup size limit exceeded");
}

function* assets(dir: string): Generator<string> {
  const root = path.join(getDataDir(), dir);
  if (!fs.existsSync(root) || !fs.lstatSync(root).isDirectory()) return;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (/^~|(?:\.tmp|\.part|\.crdownload)$/i.test(entry.name)) continue;
    const name = dir + "/" + entry.name;
    if (entry.isDirectory()) yield* assets(name);
    if (entry.isFile()) yield name;
  }
}

function size(name: string) {
  return fs.lstatSync(path.join(getDataDir(), name), { throwIfNoEntry: false })?.size ?? 0;
}

export function backupStats() {
  return Object.fromEntries([
    [database, size(database) + size(database + "-wal")],
    ...folders.map(dir => [dir, [...assets(dir)].reduce((n, f) => n + size(f), 0)]),
  ]);
}

const state = globalThis as typeof globalThis & { pagewiseBackupBusy?: boolean };
async function exclusive<T>(work: () => Promise<T>) {
  if (state.pagewiseBackupBusy) throw new ApiError(409, "Backup in progress");
  state.pagewiseBackupBusy = true;
  try { return await work(); } finally { state.pagewiseBackupBusy = false; }
}

function migrationCount(db: Database.Database) {
  return db.prepare("SELECT count(*) FROM __drizzle_migrations").pluck().get() as number;
}

export function createDataBackupZip({ includeSecret = false } = {}) {
  return exclusive(async () => {
    const db = getSqlite();
    const root = getDataDir();
    const tmp = fs.mkdtempSync(path.join(root, ".backup-"));
    try {
      const snapshot = path.join(tmp, database);
      await db.backup(snapshot);
      const zip = new JSZip();
      const secret = path.join(root, ".secret");
      const hasSecret = !!(includeSecret && fs.lstatSync(secret, { throwIfNoEntry: false })?.isFile());
      const manifest = { version: 1, timestamp: new Date().toISOString(), appVersion: pkg.version,
        schemaCount: migrationCount(db), hasSecret };
      const metadata = JSON.stringify(manifest);
      const names = new Set(["manifest.json"]);
      let bytes = Buffer.byteLength(metadata);
      function add(name: string, file: string) {
        checkSize(bytes += fs.statSync(file).size);
        validateName(name);
        if (names.has(name.toLowerCase())) invalid();
        names.add(name.toLowerCase());
        checkSize(names.size, 10000);
        const data = fs.readFileSync(file);
        if (name === ".secret" && data.toString("utf8").trim().length < 32) invalid();
        zip.file(name, data, { createFolders: false });
      }
      zip.file("manifest.json", metadata);
      add(database, snapshot);
      if (hasSecret) add(".secret", secret);
      for (const dir of folders) for (const name of assets(dir)) add(name, path.join(root, name));
      const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
      checkSize(buffer.length, zipLimit);
      return buffer;
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
}

function validateName(name: string) {
  const clean = name.replace(/\/$/, "");
  const parts = clean.split("/");
  if (name.includes("..") || /[\\:\x00-\x1f]/.test(name) ||
      parts.some(p => !p || /[. ]$/.test(p) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p))) invalid();
  if (folders.includes(parts[0]) && (parts.length > 1 || name.endsWith("/"))) return;
  if (!["manifest.json", database, ".secret"].includes(name)) invalid();
}

// Check original directory names before JSZip normalizes paths or merges duplicates.
function directory(buffer: Buffer) {
  checkSize(buffer.length, zipLimit);
  const end = buffer.lastIndexOf(Buffer.from([80, 75, 5, 6]));
  if (end < 0 || end + 22 > buffer.length) invalid();
  const count = buffer.readUInt16LE(end + 10);
  checkSize(count, 10000);
  let offset = buffer.readUInt32LE(end + 16);
  const entries = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) invalid();
    const len = buffer.readUInt16LE(offset + 28);
    const name = buffer.toString("utf8", offset + 46, offset + 46 + len);
    validateName(name);
    if (entries.has(name.toLowerCase())) invalid();
    entries.set(name.toLowerCase(), buffer.readUInt32LE(offset + 16));
    offset += 46 + len + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32);
  }
  if (offset !== end) invalid();
  return entries;
}

async function unpack(buffer: Buffer, tmp: string) {
  try {
    const entries = directory(buffer);
    const zip = await JSZip.loadAsync(buffer);
    const files: string[] = [];
    let bytes = 0;
    for (const item of Object.values(zip.files)) {
      const name = item.name;
      validateName(name);
      if (!entries.has(name.toLowerCase())) invalid();
      if (item.dir) continue;
      if (item.unsafeOriginalName !== name) invalid();
      const file = path.join(tmp, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const fd = fs.openSync(file, "wx", 0o600);
      let crc = 0;
      try {
        await pipeline(item.nodeStream("nodebuffer"), async (chunks) => {
          for await (const chunk of chunks) {
            checkSize(bytes += chunk.length);
            crc = crc32(chunk, crc);
            fs.writeFileSync(fd, chunk);
          }
        });
      } finally { fs.closeSync(fd); }
      if (crc !== entries.get(name.toLowerCase())) invalid();
      files.push(name);
    }
    const read = (name: string) => fs.readFileSync(path.join(tmp, name), "utf8");
    const manifest = manifestSchema.parse(JSON.parse(read("manifest.json")));
    if (manifest.hasSecret !== files.includes(".secret") ||
      (manifest.hasSecret && read(".secret").trim().length < 32)) invalid();
    const file = path.join(tmp, database);
    const fd = fs.openSync(file, "r");
    const header = Buffer.alloc(16);
    try { fs.readSync(fd, header); } finally { fs.closeSync(fd); }
    if (header.toString() !== "SQLite format 3\0") invalid();
    const db = new Database(file, { readonly: true });
    try {
      if (db.pragma("quick_check", { simple: true }) !== "ok" ||
        migrationCount(db) !== manifest.schemaCount) invalid();
      db.prepare("SELECT id FROM documents LIMIT 1").get();
      db.prepare("SELECT id FROM notes LIMIT 1").get();
    } finally { db.close(); }
    return { manifest, files, bytes };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    invalid();
  }
}

function processBackup(buffer: Buffer, restore: boolean) {
  return exclusive(async () => {
    const root = getDataDir();
    fs.mkdirSync(root, { recursive: true });
    const tmp = fs.mkdtempSync(path.join(root, ".inspect-"));
    try {
      const info = await unpack(buffer, tmp);
      if (info.manifest.schemaCount > migrationCount(getSqlite())) invalid();
      if (!restore) return info;
      const safety = fs.mkdtempSync(path.join(root, ".restore-safety-" + Date.now() + "-"));
      const names = [database, database + "-wal", database + "-shm", ...folders];
      if (info.manifest.hasSecret) names.push(".secret");
      else if (fs.lstatSync(path.join(root, ".secret"), { throwIfNoEntry: false })?.isFile()) {
        fs.copyFileSync(path.join(root, ".secret"), path.join(safety, ".secret"));
      }
      const moved: string[] = [];
      const installed: string[] = [];
      // Keep the synchronous swap free of await points while the connection is closed.
      closeDbConnection();
      try {
        for (const name of names) {
          if (!fs.existsSync(path.join(root, name))) continue;
          fs.renameSync(path.join(root, name), path.join(safety, name));
          moved.push(name);
        }
        for (const name of names) {
          if (name.endsWith("-wal") || name.endsWith("-shm") || !fs.existsSync(path.join(tmp, name))) continue;
          fs.renameSync(path.join(tmp, name), path.join(root, name));
          installed.push(name);
        }
        clearEncryptionKeyCache();
        const restored = getSqlite();
        // Exercise the tables needed to serve the workspace before committing the swap.
        restored.prepare("SELECT id, title, current_unit FROM documents LIMIT 1").get();
        restored.prepare("SELECT id, content FROM notes LIMIT 1").get();
        restored.prepare("SELECT key, value FROM app_settings LIMIT 1").get();
      } catch (error) {
        closeDbConnection();
        if (installed.includes(database)) installed.push(database + "-wal", database + "-shm");
        for (const name of installed) fs.rmSync(path.join(root, name), { recursive: true, force: true });
        for (const name of moved) fs.renameSync(path.join(safety, name), path.join(root, name));
        clearEncryptionKeyCache();
        getSqlite();
        throw error;
      }
      return { ...info, safety: path.basename(safety) };
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
}

export const inspectBackupZip = (buffer: Buffer) => processBackup(buffer, false);
export const restoreDataBackupZip = (buffer: Buffer) => processBackup(buffer, true);
