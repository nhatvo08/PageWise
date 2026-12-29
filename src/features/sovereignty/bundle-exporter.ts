import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { sovereigntyExporterRegistry } from "@/core";
import { getDb, resolveUploadFilePath, schema } from "@/db";
import { exportFlashcardsToAnkiTsv } from "@/lib/learning/exporter";
import { safeJsonParse } from "@/lib/utils";
import pkg from "../../../package.json";
import {
  assertSafeBundleDirectory,
  resolveSafeBundleRelPath,
  sanitizeBundleSegment,
  sha256Buffer,
  sha256Text,
} from "./bundle-path";
import { buildPwkbSchemaMarkdown } from "./bundle-schema-doc";
import {
  inferConceptProvenanceOrigin,
  inferNoteProvenanceOrigin,
} from "./provenance";
import type { BundleExportResult, PwkbManifest } from "./schemas";

interface BundleWriter {
  writeText: (relPath: string, content: string) => void;
  copyBinary: (relPath: string, srcPath: string) => void;
  fileChecksums: Record<string, string>;
  getTotalBytes: () => number;
}

function escapeYaml(val: string): string {
  return `"${val.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ")}"`;
}

function createBundleWriter(bundleDir: string): BundleWriter {
  const fileChecksums: Record<string, string> = {};
  let totalBytes = 0;
  return {
    fileChecksums,
    getTotalBytes: () => totalBytes,
    writeText(relPath: string, content: string) {
      const abs = resolveSafeBundleRelPath(bundleDir, relPath);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      const buf = Buffer.from(content, "utf8");
      fs.writeFileSync(abs, buf);
      fileChecksums[relPath] = sha256Buffer(buf);
      totalBytes += buf.byteLength;
    },
    copyBinary(relPath: string, srcPath: string) {
      const abs = resolveSafeBundleRelPath(bundleDir, relPath);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      const buf = fs.readFileSync(srcPath);
      fs.writeFileSync(abs, buf);
      fileChecksums[relPath] = sha256Buffer(buf);
      totalBytes += buf.byteLength;
    },
  };
}

function buildFolderPathMap(
  folders: Array<{ id: string; name: string; parentId: string | null }>
): Map<string, string> {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const cache = new Map<string, string>();
  const resolveFolder = (id: string, seen = new Set<string>()): string => {
    const cached = cache.get(id);
    if (cached !== undefined) return cached;
    if (seen.has(id)) return "";
    seen.add(id);
    const folder = byId.get(id);
    if (!folder) return "";
    const seg = sanitizeBundleSegment(folder.name, "folder");
    const parentPath = folder.parentId ? resolveFolder(folder.parentId, seen) : "";
    const full = parentPath ? `${parentPath}/${seg}` : seg;
    cache.set(id, full);
    return full;
  };
  for (const f of folders) resolveFolder(f.id);
  return cache;
}

function formatNoteMarkdown(note: typeof schema.notes.$inferSelect): string {
  const tags = safeJsonParse<string[]>(note.tagsJson, []);
  const aliases = safeJsonParse<string[]>(note.aliasesJson, []);
  const origin = inferNoteProvenanceOrigin(note.provenanceOrigin, note.sourceType);
  const lines = [
    "---",
    `pw_id: ${escapeYaml(note.id)}`,
    `title: ${escapeYaml(note.title || "Untitled")}`,
    `provenance: ${escapeYaml(origin)}`,
    `privacy: ${escapeYaml(note.privacyMode || "standard")}`,
    `source_type: ${escapeYaml(note.sourceType || "manual")}`,
    `category: ${escapeYaml(note.category || "general")}`,
    ...(note.documentId ? [`document_id: ${escapeYaml(note.documentId)}`] : []),
    ...(note.folderId ? [`folder_id: ${escapeYaml(note.folderId)}`] : []),
    ...(note.unitIndex !== null ? [`unit_index: ${note.unitIndex}`] : []),
    ...(note.unitLabel ? [`unit_label: ${escapeYaml(note.unitLabel)}`] : []),
    ...(note.dailyDate ? [`daily_date: ${escapeYaml(note.dailyDate)}`] : []),
    `pinned: ${note.isPinned === 1 ? "true" : "false"}`,
    `created_at: ${note.createdAt}`,
    `updated_at: ${note.updatedAt}`,
  ];
  if (tags.length > 0) {
    lines.push("tags:", ...tags.map((tg) => `  - ${escapeYaml(tg)}`));
  }
  if (aliases.length > 0) {
    lines.push("aliases:", ...aliases.map((al) => `  - ${escapeYaml(al)}`));
  }
  lines.push("---", "", note.content || "");
  return lines.join("\n");
}

function exportDocumentsSection(writer: BundleWriter, includeRawFiles: boolean) {
  const db = getDb();
  const docs = db.select().from(schema.documents).all();
  let rawFiles = 0;
  const exportedDocs = docs.map((d) => {
    let bundleRawPath: string | null = null;
    if (includeRawFiles) {
      const resolvedSrc = resolveUploadFilePath(d.filePath);
      if (resolvedSrc) {
        const safeName = `${sanitizeBundleSegment(d.id, "doc")}_${sanitizeBundleSegment(d.fileName || path.basename(resolvedSrc), "file")}`;
        bundleRawPath = `documents/files/${safeName}`;
        writer.copyBinary(bundleRawPath, resolvedSrc);
        rawFiles += 1;
      }
    }
    return {
      id: d.id,
      title: d.title,
      author: d.author,
      fileType: d.fileType,
      fileName: d.fileName,
      filePath: d.filePath,
      bundleRawPath,
      fileSize: d.fileSize,
      sourceUrl: d.sourceUrl,
      totalUnits: d.totalUnits,
      currentUnit: d.currentUnit,
      readingProgress: d.readingProgress,
      completedUnitsJson: d.completedUnitsJson,
      learningMode: d.learningMode,
      tocJson: d.tocJson,
      tagsJson: d.tagsJson,
      folder: d.folder,
      privacyMode: d.privacyMode,
      provenanceJson: d.provenanceJson,
      createdAt: d.createdAt,
      lastOpenedAt: d.lastOpenedAt,
    };
  });
  writer.writeText("documents/index.json", JSON.stringify(exportedDocs, null, 2));
  const highlights = db.select().from(schema.highlights).all();
  const bookmarks = db.select().from(schema.bookmarks).all();
  writer.writeText("documents/highlights.json", JSON.stringify(highlights, null, 2));
  writer.writeText("documents/bookmarks.json", JSON.stringify(bookmarks, null, 2));
  return {
    documents: docs.length,
    rawFiles,
    highlights: highlights.length,
    bookmarks: bookmarks.length,
  };
}

function exportNotesAndCanvasesSection(writer: BundleWriter) {
  const db = getDb();
  const folders = db.select().from(schema.noteFolders).all();
  const folderMap = buildFolderPathMap(folders);
  writer.writeText("notes/folders.json", JSON.stringify(folders, null, 2));

  const notes = db.select().from(schema.notes).all();
  const usedPaths = new Set<string>();
  const noteIndex = notes.map((n) => {
    const folderRel = n.folderId ? folderMap.get(n.folderId) ?? "" : "";
    const base = sanitizeBundleSegment(n.title || "Untitled", "Untitled");
    let relPath = folderRel ? `notes/${folderRel}/${base}.md` : `notes/${base}.md`;
    if (usedPaths.has(relPath.toLowerCase())) {
      const shortId = sanitizeBundleSegment(n.id.slice(-8), "id");
      relPath = folderRel
        ? `notes/${folderRel}/${base} (${shortId}).md`
        : `notes/${base} (${shortId}).md`;
    }
    usedPaths.add(relPath.toLowerCase());
    writer.writeText(relPath, formatNoteMarkdown(n));
    return {
      id: n.id,
      relPath,
      propertiesJson: n.propertiesJson,
      provenanceJson: n.provenanceJson,
      folderId: n.folderId,
      documentId: n.documentId,
      privacyMode: n.privacyMode,
      provenanceOrigin: inferNoteProvenanceOrigin(n.provenanceOrigin, n.sourceType),
      updatedAt: n.updatedAt,
    };
  });
  writer.writeText("notes/index.json", JSON.stringify(noteIndex, null, 2));

  const canvases = db.select().from(schema.noteCanvases).all();
  const canvasIndex = canvases.map((cv) => {
    const safeName = `${sanitizeBundleSegment(cv.title, "canvas")}_${sanitizeBundleSegment(cv.id.slice(-8), "id")}.canvas`;
    const relPath = `canvases/${safeName}`;
    writer.writeText(relPath, cv.dataJson);
    return {
      id: cv.id,
      title: cv.title,
      folderId: cv.folderId,
      relPath,
      createdAt: cv.createdAt,
      updatedAt: cv.updatedAt,
    };
  });
  writer.writeText("canvases/index.json", JSON.stringify(canvasIndex, null, 2));

  return {
    noteFolders: folders.length,
    notes: notes.length,
    canvases: canvases.length,
  };
}

function exportLearningAndCoursesSection(writer: BundleWriter) {
  const db = getDb();
  const concepts = db.select().from(schema.concepts).all();
  const conceptEdges = db.select().from(schema.conceptEdges).all();
  const misconceptions = db.select().from(schema.misconceptions).all();
  writer.writeText(
    "knowledge-graph/concepts.jsonld",
    JSON.stringify(
      {
        "@context": {
          "@vocab": "https://pagewise.local/vocab/pwkb-v1#",
          id: "@id",
          title: "http://schema.org/name",
          shortDefinition: "http://schema.org/description",
        },
        "@graph": concepts.map((c) => ({
          ...c,
          provenanceOrigin: inferConceptProvenanceOrigin(
            c.provenanceOrigin,
            c.extractionSource
          ),
        })),
      },
      null,
      2
    )
  );
  writer.writeText("knowledge-graph/edges.json", JSON.stringify(conceptEdges, null, 2));
  writer.writeText(
    "knowledge-graph/misconceptions.json",
    JSON.stringify(misconceptions, null, 2)
  );

  writer.writeText("flashcards/reviews.json", JSON.stringify(db.select().from(schema.flashcardReviews).all()));
  const flashcards = db.select().from(schema.flashcards).all();
  writer.writeText("flashcards/cards.json", JSON.stringify(flashcards, null, 2));
  writer.writeText(
    "flashcards/anki-export.tsv",
    exportFlashcardsToAnkiTsv({
      deckTag: "pagewise_bundle",
      flashcards: flashcards.map((f) => ({
        front: f.front,
        back: f.back,
        unitLabel: f.unitLabel,
      })),
    })
  );

  const events = db.select().from(schema.learningEvidenceEvents).all();
  const eventsJsonl = events.map((ev) => JSON.stringify(ev)).join("\n");
  writer.writeText(
    "learning-ledger/evidence-events.jsonl",
    eventsJsonl ? `${eventsJsonl}\n` : ""
  );

  const courses = db.select().from(schema.courses).all();
  const courseDocs = db.select().from(schema.courseDocuments).all();
  const courseStudio = db.select().from(schema.courseStudioItems).all();
  writer.writeText(
    "courses/courses.json",
    JSON.stringify(
      {
        courses,
        courseDocuments: courseDocs,
        studioItems: courseStudio.map((item) => ({
          ...item,
          provenanceOrigin: "ai_inferred",
        })),
      },
      null,
      2
    )
  );

  return {
    concepts: concepts.length,
    conceptEdges: conceptEdges.length,
    misconceptions: misconceptions.length,
    flashcards: flashcards.length,
    learningEvents: events.length,
    courses: courses.length,
  };
}

function exportExtensionsSection(writer: BundleWriter): number {
  const exporters = [...sovereigntyExporterRegistry.list()].sort(
    (a, b) => (a.order ?? 100) - (b.order ?? 100)
  );
  let count = 0;
  for (const exporter of exporters) {
    const extId = sanitizeBundleSegment(exporter.id, "ext");
    for (const file of exporter.exportFiles()) {
      const cleanRel = file.relPath.replace(/\\/g, "/").replace(/^\/+/, "");
      writer.writeText(`extensions/${extId}/${cleanRel}`, file.content);
      count += 1;
    }
  }
  return count;
}

export function computeBundleAggregateChecksum(
  fileChecksums: Record<string, string>
): string {
  const lines = Object.keys(fileChecksums)
    .sort()
    .map((rel) => `${rel}:${fileChecksums[rel]}`);
  return sha256Text(lines.join("\n"));
}

/**
 * Exports the entire user workspace into an open, self-describing,
 * 20-year-readable `pwkb-v1` directory bundle with zero 64MB HTTP size limits.
 */
export function exportOpenKnowledgeBundle(opts: {
  targetDir: string;
  includeRawFiles?: boolean;
}): BundleExportResult {
  const includeRawFiles = opts.includeRawFiles ?? true;
  const bundleDir = assertSafeBundleDirectory(opts.targetDir);
  fs.mkdirSync(bundleDir, { recursive: true });

  const now = Date.now();
  const exportedAt = new Date(now).toISOString();
  const writer = createBundleWriter(bundleDir);

  const docCounts = exportDocumentsSection(writer, includeRawFiles);
  const noteCounts = exportNotesAndCanvasesSection(writer);
  const learningCounts = exportLearningAndCoursesSection(writer);
  const extensionFiles = exportExtensionsSection(writer);

  writer.writeText(
    "SCHEMA.md",
    buildPwkbSchemaMarkdown({ appVersion: pkg.version, exportedAt })
  );

  const itemCounts: Record<string, number> = {
    ...docCounts,
    ...noteCounts,
    ...learningCounts,
    extensionFiles,
  };

  const manifest: PwkbManifest = {
    formatVersion: "pwkb-v1",
    appVersion: pkg.version,
    exportedAt,
    includeRawFiles,
    itemCounts,
    fileChecksums: writer.fileChecksums,
    bundleChecksumSha256: computeBundleAggregateChecksum(writer.fileChecksums),
  };

  const manifestAbs = resolveSafeBundleRelPath(bundleDir, "manifest.json");
  const manifestBuf = Buffer.from(JSON.stringify(manifest, null, 2), "utf8");
  fs.writeFileSync(manifestAbs, manifestBuf);

  getDb()
    .insert(schema.sovereigntyExports)
    .values({
      id: `sov_exp_${crypto.randomUUID().slice(0, 12)}`,
      formatVersion: manifest.formatVersion,
      targetDir: bundleDir,
      mode: "export",
      itemCountsJson: JSON.stringify(itemCounts),
      checksumSha256: manifest.bundleChecksumSha256,
      status: "ok",
      errorMessage: "",
      createdAt: now,
    })
    .run();

  return {
    action: "export",
    bundleDir,
    manifest,
    fileCount: Object.keys(writer.fileChecksums).length + 1,
    totalBytes: writer.getTotalBytes() + manifestBuf.byteLength,
  };
}
