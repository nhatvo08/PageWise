import fs from "node:fs";
import path from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";

const database = "pagewise.db";
const maxBytes = 96 * 1024 ** 2;
const directories = ["uploads", "note-assets", "chat-attachments", "course-audio"];
const checksum = (content: Buffer) => createHash("sha256").update(content).digest("hex");
export class WorkspaceFull extends Error {}

// Most requests only need the database. Hydrate asset families only where
// existing synchronous services can read or remove their files.
function prefixes(url: string) {
  const result: string[] = [];
  if (/^\/api\/documents\//.test(url)) result.push("uploads/");
  if (/^\/api\/(notes\/(assets|vault)|flashcards|export)/.test(url)) result.push("note-assets/");
  if (/^\/api\/(ai|chat)\//.test(url)) result.push("chat-attachments/");
  if (/^\/api\/courses\//.test(url)) result.push("course-audio/");
  return result;
}

function target(dir: string, key: string) {
  const parts = key.split("/");
  if (key !== database && (!directories.includes(parts[0]) || parts.length < 2 ||
      parts.some(p => !p || p === "." || p === ".." || /[\\:\0]/.test(p)))) {
    throw new Error("Invalid stored file path");
  }
  return path.join(dir, ...parts);
}

type FileRow = { name: string; size: number; content: Buffer | null };

export async function restoreFiles(db: PoolClient, owner: string, dir: string, url: string) {
  const hashes = new Map<string, string>();
  const sizes = new Map<string, number>();
  const { rows } = await db.query<FileRow>(
    `SELECT name, size, CASE WHEN name = 'pagewise.db' OR name LIKE ANY($2::text[])
     THEN content END AS content FROM pw_files WHERE owner = $1`,
    [owner, prefixes(url).map(p => p + "%")]);
  for (const row of rows) {
    sizes.set(row.name, row.size);
    if (!row.content) continue;
    const file = target(dir, row.name);
    const data = row.name === database
      ? gunzipSync(row.content, { maxOutputLength: maxBytes }) : Buffer.from(row.content);
    if (data.length !== row.size) throw new Error("Invalid stored file length");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
    hashes.set(row.name, checksum(data));
  }

  // Called only after closing the last SQLite handle, which checkpoints WAL.
  return async function persist() {
    if (fs.existsSync(path.join(dir, database + "-wal"))) throw new Error("Uncheckpointed SQLite WAL");
    const changed: string[] = [];
    for (const rel of fs.readdirSync(dir, { recursive: true, encoding: "utf8" })) {
      const key = rel.split(path.sep).join("/");
      const stat = fs.lstatSync(path.join(dir, rel));
      if (stat.isDirectory()) continue;
      if (!stat.isFile()) throw new Error("Unexpected workspace entry");
      const file = target(dir, key);
      if (stat.size > maxBytes) throw new WorkspaceFull();
      sizes.set(key, stat.size);
      if (checksum(fs.readFileSync(file)) !== hashes.get(key)) changed.push(key);
      hashes.delete(key);
    }
    for (const name of hashes.keys()) {
      if (name === database) throw new Error("Missing SQLite workspace");
      sizes.delete(name);
      await db.query("DELETE FROM pw_files WHERE owner = $1 AND name = $2", [owner, name]);
    }
    if ([...sizes.values()].reduce((a, b) => a + b, 0) > maxBytes) throw new WorkspaceFull();
    for (const key of changed) {
      const content = fs.readFileSync(target(dir, key));
      await db.query(
        `INSERT INTO pw_files (owner, name, content, size) VALUES ($1,$2,$3,$4)
         ON CONFLICT (owner, name) DO UPDATE SET content = EXCLUDED.content, size = EXCLUDED.size`,
        [owner, key, key === database ? gzipSync(content, { level: 3 }) : content, content.length]);
    }
  };
}
