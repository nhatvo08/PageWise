import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {
  SHAPE_PACK_FORMAT,
  SHAPE_PACK_VERSION,
  sanitizeShapeId,
  shapePackFileSchema,
  type ShapePackFile,
  type ShapePackShapeEntry,
} from "./schema";
import {
  classifyLibsPath,
  type ShapeLibraryCatalog,
  type ShapeLibraryCatalogEntry,
  type ShapeLibraryGroup,
} from "./catalog-meta";
import {
  compileMxLibraryXmlToPack,
  exportShapePackToMxLibraryXml,
} from "./mxlibrary-codec";
import { sanitizeAndOptimizeSvg } from "./svg-sanitizer";

/**
 * Synchronous Node.js raw-deflate decoder for draw.io compressed `<mxlibrary>` entries.
 */
export function inflateDrawioXmlNode(base64Deflated: string): string | null {
  try {
    const buf = Buffer.from(base64Deflated.replace(/\s+/g, ""), "base64");
    const inflated = zlib.inflateRawSync(buf).toString("utf8");
    try {
      return decodeURIComponent(inflated);
    } catch {
      return inflated;
    }
  } catch {
    return null;
  }
}

function readNearestLicense(filePath: string, rootDir: string): string | undefined {
  let dir = path.dirname(filePath);
  while (dir.startsWith(rootDir)) {
    const licPath = path.join(dir, "LICENSE");
    if (fs.existsSync(licPath)) {
      const firstLine = fs
        .readFileSync(licPath, "utf8")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.length > 0);
      if (firstLine) return firstLine.slice(0, 78);
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return undefined;
}

function walkFiles(dir: string, ext: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, ext, out);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(ext)) {
      out.push(full);
    }
  }
  return out;
}

function detectPackColorSummary(pack: ShapePackFile): "preserve" | "tintable" | "mixed" {
  let preserve = 0;
  let tintable = 0;
  for (const s of pack.shapes) {
    if (s.colorMode === "preserve") preserve++;
    else tintable++;
  }
  if (preserve > 0 && tintable > 0) return "mixed";
  return preserve > 0 ? "preserve" : "tintable";
}

export function compileSvgDirectoryToPack(opts: {
  dirPath: string;
  packId: string;
  name: string;
  labelVi: string;
  labelEn: string;
  group?: ShapeLibraryGroup;
  license?: string;
}): ShapePackFile | null {
  const svgFiles = walkFiles(opts.dirPath, ".svg").sort();
  if (svgFiles.length === 0) return null;

  const shapes: ShapePackShapeEntry[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < svgFiles.length; i++) {
    const file = svgFiles[i];
    const raw = fs.readFileSync(file, "utf8");
    const sanitized = sanitizeAndOptimizeSvg(raw);
    if (!sanitized) continue;
    const base = path.basename(file, ".svg");
    let id = `${opts.packId}:${sanitizeShapeId(base, `svg-${i}`)}`;
    while (seen.has(id)) id = `${id}x`;
    seen.add(id);

    shapes.push({
      id,
      labelVi: base,
      labelEn: base,
      defaultW: Math.max(48, Math.min(240, sanitized.width)),
      defaultH: Math.max(48, Math.min(240, sanitized.height)),
      keepAspect: true,
      viewBox: sanitized.viewBox,
      svgBody: sanitized.svgBody,
      colorMode: sanitized.colorMode,
      tags: base
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 2)
        .slice(0, 10),
    });
  }

  if (shapes.length === 0) return null;
  return {
    format: SHAPE_PACK_FORMAT,
    version: SHAPE_PACK_VERSION,
    id: opts.packId,
    name: opts.name,
    group: opts.group ?? "general",
    license: opts.license,
    category: {
      id: `pack_${opts.packId.replace(/[^a-z0-9_-]+/gi, "_")}`,
      labelVi: opts.labelVi,
      labelEn: opts.labelEn,
      order: 310,
    },
    shapes,
  };
}

export interface CompileAllResult {
  catalog: ShapeLibraryCatalog;
  compiledCount: number;
  failedFiles: Array<{ file: string; reason: string }>;
  totalGzipBytes: number;
}

/**
 * Compile all `.xml` `<mxlibrary>` files (and standalone SVG subdirectories) under `libsDir`
 * into standardized gzipped PageWise Shape Pack v2 files + `catalog.json` inside `outDir`.
 */
export function compileAllLibsToDir(libsDir: string, outDir: string): CompileAllResult {
  const absLibs = path.resolve(libsDir);
  const absOut = path.resolve(outDir);
  fs.mkdirSync(absOut, { recursive: true });

  const xmlFiles = walkFiles(absLibs, ".xml").sort();
  const catalogEntries: ShapeLibraryCatalogEntry[] = [];
  const failedFiles: Array<{ file: string; reason: string }> = [];
  let totalGzipBytes = 0;

  for (const absFile of xmlFiles) {
    const relPath = path.relative(absLibs, absFile).replace(/\\/g, "/");
    const meta = classifyLibsPath(relPath);
    const license = readNearestLicense(absFile, absLibs);
    const rawXml = fs.readFileSync(absFile, "utf8");

    const { pack, error } = compileMxLibraryXmlToPack(rawXml, {
      packId: meta.id,
      name: meta.labelEn,
      labelVi: meta.labelVi,
      labelEn: meta.labelEn,
      group: meta.group,
      license,
      sourceUrl: `libs/${relPath}`,
      inflateRaw: inflateDrawioXmlNode,
    });

    if (!pack) {
      failedFiles.push({ file: relPath, reason: error || "No valid shapes extracted" });
      continue;
    }

    const validated = shapePackFileSchema.safeParse(pack);
    if (!validated.success) {
      failedFiles.push({
        file: relPath,
        reason: validated.error.issues[0]?.message || "Schema validation failed",
      });
      continue;
    }

    const jsonBuf = Buffer.from(JSON.stringify(validated.data), "utf8");
    const gzBuf = zlib.gzipSync(jsonBuf, { level: 9 });
    fs.writeFileSync(path.join(absOut, `${pack.id}.pack.json.gz`), gzBuf);
    totalGzipBytes += gzBuf.length;

    const firstShape = validated.data.shapes[0];
    catalogEntries.push({
      id: pack.id,
      sourcePath: relPath,
      name: pack.name,
      labelVi: meta.labelVi,
      labelEn: meta.labelEn,
      group: meta.group,
      shapeCount: validated.data.shapes.length,
      gzipBytes: gzBuf.length,
      colorMode: detectPackColorSummary(validated.data),
      license,
      tags: meta.tags,
      previewSvg: firstShape?.svgBody
        ? {
            viewBox: firstShape.viewBox,
            svgBody:
              firstShape.svgBody.length <= 16_000 ? firstShape.svgBody : undefined,
            colorMode: firstShape.colorMode,
          }
        : undefined,
    });
  }

  // Also compile any subdirectory containing standalone `.svg` files (e.g., `libs/arista/*.svg`)
  for (const entry of fs.readdirSync(absLibs, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const subDir = path.join(absLibs, entry.name);
    const directSvgs = fs
      .readdirSync(subDir)
      .filter((f) => f.toLowerCase().endsWith(".svg"));
    if (directSvgs.length === 0) continue;

    const packId = `pwlib-${sanitizeShapeId(entry.name)}-svg`;
    const meta = classifyLibsPath(`${entry.name}/${entry.name}.xml`);
    const license = readNearestLicense(path.join(subDir, directSvgs[0]), absLibs);
    const pack = compileSvgDirectoryToPack({
      dirPath: subDir,
      packId,
      name: `${meta.labelEn} (SVG Hardware)`,
      labelVi: `${meta.labelVi} (SVG)`,
      labelEn: `${meta.labelEn} (SVG)`,
      group: meta.group,
      license,
    });
    if (!pack) continue;

    const validated = shapePackFileSchema.safeParse(pack);
    if (!validated.success) continue;

    const jsonBuf = Buffer.from(JSON.stringify(validated.data), "utf8");
    const gzBuf = zlib.gzipSync(jsonBuf, { level: 9 });
    fs.writeFileSync(path.join(absOut, `${pack.id}.pack.json.gz`), gzBuf);
    totalGzipBytes += gzBuf.length;

    const firstShape = validated.data.shapes[0];
    catalogEntries.push({
      id: pack.id,
      sourcePath: `${entry.name}/*.svg`,
      name: pack.name,
      labelVi: pack.category.labelVi,
      labelEn: pack.category.labelEn,
      group: meta.group,
      shapeCount: validated.data.shapes.length,
      gzipBytes: gzBuf.length,
      colorMode: detectPackColorSummary(validated.data),
      license,
      tags: [...meta.tags, "svg"],
      previewSvg: firstShape?.svgBody
        ? {
            viewBox: firstShape.viewBox,
            svgBody:
              firstShape.svgBody.length <= 16_000 ? firstShape.svgBody : undefined,
            colorMode: firstShape.colorMode,
          }
        : undefined,
    });
  }

  catalogEntries.sort((a, b) => a.group.localeCompare(b.group) || a.labelEn.localeCompare(b.labelEn));

  const catalog: ShapeLibraryCatalog = {
    version: SHAPE_PACK_VERSION,
    generatedAt: new Date().toISOString(),
    totalPacks: catalogEntries.length,
    totalShapes: catalogEntries.reduce((sum, e) => sum + e.shapeCount, 0),
    packs: catalogEntries,
  };

  fs.writeFileSync(
    path.join(absOut, "catalog.json"),
    JSON.stringify(catalog, null, 2),
    "utf8"
  );

  return {
    catalog,
    compiledCount: catalogEntries.length,
    failedFiles,
    totalGzipBytes,
  };
}

export function loadCompiledPackFromDir(outDir: string, packId: string): ShapePackFile | null {
  const safeId = sanitizeShapeId(packId, "");
  if (!safeId) return null;
  const gzPath = path.join(path.resolve(outDir), `${safeId}.pack.json.gz`);
  if (!fs.existsSync(gzPath)) return null;
  const gz = fs.readFileSync(gzPath);
  const raw = zlib.gunzipSync(gz).toString("utf8");
  return JSON.parse(raw) as ShapePackFile;
}

export function validateCompiledDir(outDir: string): {
  ok: boolean;
  checked: number;
  errors: string[];
} {
  const absOut = path.resolve(outDir);
  const catalogPath = path.join(absOut, "catalog.json");
  if (!fs.existsSync(catalogPath)) {
    return { ok: false, checked: 0, errors: ["catalog.json not found"] };
  }
  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8")) as ShapeLibraryCatalog;
  const errors: string[] = [];
  let checked = 0;

  for (const entry of catalog.packs) {
    try {
      const pack = loadCompiledPackFromDir(absOut, entry.id);
      if (!pack) {
        errors.push(`Missing pack file for ${entry.id}`);
        continue;
      }
      const parsed = shapePackFileSchema.safeParse(pack);
      if (!parsed.success) {
        errors.push(`${entry.id}: ${parsed.error.issues[0]?.message}`);
        continue;
      }
      checked++;
    } catch (err) {
      errors.push(`${entry.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return { ok: errors.length === 0, checked, errors };
}

export function exportCompiledPackToMxLibraryFile(
  packSource: string,
  outXmlPath: string,
  compiledDir = "assets/shape-packs"
): { shapes: number; outPath: string } {
  let pack: ShapePackFile | null = null;
  if (fs.existsSync(packSource)) {
    const raw = packSource.endsWith(".gz")
      ? zlib.gunzipSync(fs.readFileSync(packSource)).toString("utf8")
      : fs.readFileSync(packSource, "utf8");
    pack = shapePackFileSchema.parse(JSON.parse(raw));
  } else {
    pack = loadCompiledPackFromDir(compiledDir, packSource);
  }
  if (!pack) {
    throw new Error(`Pack "${packSource}" not found.`);
  }
  const xml = exportShapePackToMxLibraryXml(pack);
  fs.mkdirSync(path.dirname(path.resolve(outXmlPath)), { recursive: true });
  fs.writeFileSync(outXmlPath, xml, "utf8");
  return { shapes: pack.shapes.length, outPath: path.resolve(outXmlPath) };
}
