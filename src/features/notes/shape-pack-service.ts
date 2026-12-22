import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import {
  SHAPE_LIBRARY_GROUPS,
  sanitizeShapeId,
  shapePackFileSchema,
  type ShapeLibraryCatalog,
  type ShapeLibraryGroup,
  type ShapePackFile,
} from "@/lib/shape-library";

const COMPILED_DIR = path.resolve(process.cwd(), "assets", "shape-packs");

let cachedCatalog: { mtimeMs: number; data: ShapeLibraryCatalog } | null = null;
const compiledPackCache = new Map<string, { mtimeMs: number; pack: ShapePackFile }>();

const EMPTY_CATALOG: ShapeLibraryCatalog = {
  version: 2,
  generatedAt: "",
  totalPacks: 0,
  totalShapes: 0,
  packs: [],
};

export function getCompiledShapePacksDir(): string {
  return COMPILED_DIR;
}

export function getCompiledShapeCatalog(): ShapeLibraryCatalog {
  const catalogPath = path.join(COMPILED_DIR, "catalog.json");
  if (!fs.existsSync(catalogPath)) return EMPTY_CATALOG;

  const stat = fs.statSync(catalogPath);
  if (cachedCatalog && cachedCatalog.mtimeMs === stat.mtimeMs) {
    return cachedCatalog.data;
  }

  try {
    const data = JSON.parse(fs.readFileSync(catalogPath, "utf8")) as ShapeLibraryCatalog;
    cachedCatalog = { mtimeMs: stat.mtimeMs, data };
    return data;
  } catch {
    return EMPTY_CATALOG;
  }
}

export function queryCompiledShapeCatalog(opts?: {
  q?: string;
  group?: string;
}): { catalog: ShapeLibraryCatalog; groups: typeof SHAPE_LIBRARY_GROUPS } {
  const full = getCompiledShapeCatalog();
  const q = (opts?.q || "").trim().toLowerCase();
  const group = (opts?.group || "").trim().toLowerCase();

  let packs = full.packs;
  if (group && group !== "all") {
    packs = packs.filter((p) => p.group === (group as ShapeLibraryGroup));
  }
  if (q) {
    packs = packs.filter(
      (p) =>
        p.id.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.labelVi.toLowerCase().includes(q) ||
        p.labelEn.toLowerCase().includes(q) ||
        p.sourcePath.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
    );
  }

  return {
    catalog: {
      ...full,
      totalPacks: packs.length,
      totalShapes: packs.reduce((sum, p) => sum + p.shapeCount, 0),
      packs,
    },
    groups: SHAPE_LIBRARY_GROUPS,
  };
}

export function getCompiledShapePackById(rawId: string): ShapePackFile {
  const safeId = sanitizeShapeId(rawId, "");
  if (!safeId || safeId !== rawId.trim()) {
    throw new ApiError(400, "INVALID_PACK_ID", "Invalid shape pack ID.");
  }

  const gzPath = path.join(COMPILED_DIR, `${safeId}.pack.json.gz`);
  if (!fs.existsSync(gzPath)) {
    throw new ApiError(404, "SHAPE_PACK_NOT_FOUND", `Shape pack "${safeId}" not found.`);
  }

  const stat = fs.statSync(gzPath);
  const cached = compiledPackCache.get(safeId);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return cached.pack;
  }

  const rawJson = zlib.gunzipSync(fs.readFileSync(gzPath)).toString("utf8");
  const pack = JSON.parse(rawJson) as ShapePackFile;

  // Keep memory bounded (LRU-like eviction at 16 packs)
  if (compiledPackCache.size >= 16) {
    const firstKey = compiledPackCache.keys().next().value;
    if (firstKey) compiledPackCache.delete(firstKey);
  }
  compiledPackCache.set(safeId, { mtimeMs: stat.mtimeMs, pack });
  return pack;
}

export function listCustomShapePacks(): ShapePackFile[] {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.customShapePacks)
    .orderBy(desc(schema.customShapePacks.updatedAt))
    .all();

  const packs: ShapePackFile[] = [];
  for (const row of rows) {
    try {
      const parsed = shapePackFileSchema.safeParse(JSON.parse(row.packJson));
      if (parsed.success) packs.push(parsed.data);
    } catch {
      // skip corrupted JSON row
    }
  }
  return packs;
}

export function getCustomShapePackById(id: string): ShapePackFile {
  const db = getDb();
  const row = db
    .select()
    .from(schema.customShapePacks)
    .where(eq(schema.customShapePacks.id, id))
    .get();
  if (!row) {
    throw new ApiError(404, "CUSTOM_PACK_NOT_FOUND", "Custom shape pack not found.");
  }
  const parsed = shapePackFileSchema.safeParse(JSON.parse(row.packJson));
  if (!parsed.success) {
    throw new ApiError(500, "CUSTOM_PACK_CORRUPT", "Stored shape pack failed validation.");
  }
  return parsed.data;
}

export function upsertCustomShapePack(rawPack: unknown): ShapePackFile {
  const parsed = shapePackFileSchema.safeParse(rawPack);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ApiError(
      400,
      "INVALID_SHAPE_PACK",
      `${issue?.path?.length ? `${issue.path.join(".")}: ` : ""}${issue?.message || "Invalid shape pack."}`
    );
  }

  const pack = parsed.data;
  const db = getDb();
  const now = Date.now();
  const existing = db
    .select({ id: schema.customShapePacks.id })
    .from(schema.customShapePacks)
    .where(eq(schema.customShapePacks.id, pack.id))
    .get();

  const payload = {
    name: pack.name,
    groupName: pack.group || "custom",
    shapeCount: pack.shapes.length,
    packJson: JSON.stringify(pack),
    updatedAt: now,
  };

  if (existing) {
    db.update(schema.customShapePacks)
      .set(payload)
      .where(eq(schema.customShapePacks.id, pack.id))
      .run();
  } else {
    db.insert(schema.customShapePacks)
      .values({
        id: pack.id,
        ...payload,
        createdAt: now,
      })
      .run();
  }

  return pack;
}

export function deleteCustomShapePack(id: string): void {
  const db = getDb();
  db.delete(schema.customShapePacks).where(eq(schema.customShapePacks.id, id)).run();
}
