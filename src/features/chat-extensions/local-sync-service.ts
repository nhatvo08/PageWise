import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { getDataDir } from "@/db/data-dir";
import { isLocalStdioMcpAllowed } from "@/lib/security/local-tools";
import { ApiError } from "@/shared/api/route-handler";
import { manifestSchema } from "./schemas";
import { getPreferences, saveItem } from "./service";

function pluginRoot() {
  if (!isLocalStdioMcpAllowed()) throw new ApiError(403, "Local filesystem disabled");
  const project = getPreferences().folder === "project";
  let root = project ? process.cwd() : getDataDir();
  fs.mkdirSync(root, { recursive: true });
  for (const segment of project ? [".pagewise", "plugins"] : ["plugins"]) {
    root = path.join(root, segment);
    if (!fs.existsSync(root)) fs.mkdirSync(root);
    if (!fs.lstatSync(root).isDirectory()) throw new ApiError(400, "Invalid plugin directory");
  }
  return root;
}
function read(file: string) {
  const info = fs.lstatSync(file);
  if (!info.isFile() || info.size > 524288) throw new ApiError(400, "Invalid or oversized file");
  return fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
}

function loadFolder(dir: string) {
  const raw = JSON.parse(read(path.join(dir, "plugin.json")));
  for (const [key, ext] of [["skills",".md"],["tools",".js"]] as const) {
    const folder = path.join(dir, key);
    if (!fs.existsSync(folder)) continue;
    if (!fs.lstatSync(folder).isDirectory()) throw new ApiError(400, "Invalid plugin subdirectory");
    raw[key] ??= [];
    for (const file of fs.readdirSync(folder).filter(f => f.endsWith(ext))) {
      const slug = path.basename(file, ext);
      const body = read(path.join(folder, file));
      const index = raw[key].findIndex((s: {slug: string}) => s.slug === slug);
      const spec = raw[key][index] ?? { slug, name: slug };
      if (key === "skills") spec.instructionsMarkdown = body;
      else {
        spec.kind = "js_sandbox";
        spec.config = { ...spec.config, code: body };
      }
      if (index < 0) raw[key].push(spec);
    }
  }
  return manifestSchema.parse(raw);
}

export function importPlugins() {
  const root = pluginRoot();
  const found = new Set<string>();
  const files = fs.readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(root, entry.name);
    const folder = entry.isDirectory() && fs.existsSync(path.join(file, "plugin.json"));
    if (!folder && !(entry.isFile() && entry.name.endsWith(".pagewise.json"))) return [];
    try {
      const manifest = folder ? loadFolder(file) : manifestSchema.parse(JSON.parse(read(file)));
      if (found.has(manifest.id)) throw new Error();
      found.add(manifest.id);
      return [{ manifest, sourcePath: entry.name }];
    } catch { throw new ApiError(400, "Invalid or duplicate plugin: " + entry.name); }
  });
  const db = getDb();
  const table = schema.chatPlugins;
  return getSqlite().transaction(() => {
    let count = 0;
    for (const { manifest, sourcePath } of files) {
      const current = db.select().from(table).where(eq(table.id, manifest.id)).get();
      if (current && current.schemaVersion !== manifest.schemaVersion) throw new ApiError(409, "Plugin version conflict");
      const manifestJson = JSON.stringify(manifest);
      if (current?.manifestJson === manifestJson) continue;
      // A changed package always goes back to review, including nested workflow dependencies.
      if (manifest.schemaVersion === 2) saveItem("plugins", manifest, false, current?.id, sourcePath);
      else {
        const set = { source: "local_fs", sourcePath, manifestJson, enabled: 0, updatedAt: Date.now() };
        db.insert(table).values({ id: manifest.id, ...set }).onConflictDoUpdate({ target: table.id, set }).run();
      }
      count++;
    }
    return { count };
  }).immediate();
}

function write(file: string, content: string) {
  if (fs.existsSync(file) && !fs.lstatSync(file).isFile()) throw new ApiError(400, "Invalid file");
  const temp = file + "." + crypto.randomUUID() + ".tmp";
  fs.writeFileSync(temp, content, { flag: "wx" });
  fs.renameSync(temp, file);
}
export function exportPlugins() {
  const root = pluginRoot();
  const rows = getDb().select().from(schema.chatPlugins).all();
  for (const row of rows) {
    const spec = manifestSchema.parse(JSON.parse(row.manifestJson));
    const source = row.sourcePath && /^[\w.-]+$/.test(row.sourcePath) && !row.sourcePath.startsWith(".")
      ? row.sourcePath : spec.id + ".pagewise.json";
    const target = path.join(root, source);
    const json = JSON.stringify(spec, null, 2) + "\n";
    if (source.endsWith(".pagewise.json")) write(target, json);
    else {
      if (!fs.existsSync(target)) fs.mkdirSync(target);
      if (!fs.lstatSync(target).isDirectory()) throw new ApiError(400,"Invalid plugin folder");
      write(path.join(target,"plugin.json"),json);
      if (spec.schemaVersion !== 2) continue;
      for (const [key, ext] of [["skills",".md"],["tools",".js"]] as const) {
        const folder = path.join(target,key);
        if (!fs.existsSync(folder)) fs.mkdirSync(folder);
        if (!fs.lstatSync(folder).isDirectory()) throw new ApiError(400,"Invalid folder");
        for (const item of spec[key]) {
          const content = "instructionsMarkdown" in item ? item.instructionsMarkdown :
            item.kind === "js_sandbox" ? item.config.code : undefined;
          if (content !== undefined) write(path.join(folder, item.slug + ext), content);
        }
      }
    }
  }
  return { count: rows.length };
}
