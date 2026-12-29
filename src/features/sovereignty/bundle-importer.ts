import { importBundleHistory } from "./bundle-history";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDb, getUploadsDir, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import {
  assertSafeBundleDirectory,
  resolveSafeBundleRelPath,
  sanitizeBundleSegment,
} from "./bundle-path";
import { verifyOpenKnowledgeBundle } from "./bundle-verifier";
import type { BundleImportCounts, BundleImportResult } from "./schemas";

interface ImportState {
  bundleDir: string;
  dryRun: boolean;
  includeRawFiles: boolean;
  wouldImport: BundleImportCounts;
  skippedExisting: BundleImportCounts;
  knownDocIds: Set<string>;
  knownCourseIds: Set<string>;
  knownFolderIds: Set<string>;
  knownConceptIds: Set<string>;
}

function emptyCounts(): BundleImportCounts {
  return {
    documents: 0,
    noteFolders: 0,
    notes: 0,
    canvases: 0,
    concepts: 0,
    conceptEdges: 0,
    misconceptions: 0,
    flashcards: 0,
    learningEvents: 0,
    courses: 0,
    rawFilesCopied: 0,
  };
}

function readJsonIfExists<T>(bundleDir: string, relPath: string, fallback: T): T {
  const abs = resolveSafeBundleRelPath(bundleDir, relPath);
  if (!fs.existsSync(abs)) return fallback;
  return JSON.parse(fs.readFileSync(abs, "utf8")) as T;
}

function stripFrontmatter(md: string): {
  meta: Record<string, string>;
  tags: string[];
  aliases: string[];
  body: string;
} {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { meta: {}, tags: [], aliases: [], body: md };
  const rawYaml = match[1];
  const body = match[2].replace(/^\r?\n/, "");
  const meta: Record<string, string> = {};
  const tags: string[] = [];
  const aliases: string[] = [];
  let listKey: "tags" | "aliases" | null = null;

  for (const line of rawYaml.split(/\r?\n/)) {
    const listItem = line.match(/^\s*-\s+(.+)$/);
    if (listItem && listKey) {
      const val = listItem[1].trim().replace(/^"(.*)"$/, "$1");
      if (listKey === "tags") tags.push(val);
      else aliases.push(val);
      continue;
    }
    const kv = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    const [, key, rawVal] = kv;
    const val = rawVal.trim();
    if ((key === "tags" || key === "aliases") && val === "") {
      listKey = key;
      continue;
    }
    listKey = null;
    meta[key] = val.replace(/^"(.*)"$/, "$1").replace(/\\"/g, '"');
  }
  return { meta, tags, aliases, body };
}

function importCoursesAndDocuments(state: ImportState): void {
  const db = getDb();
  const coursesBundle = readJsonIfExists<{
    courses?: Array<typeof schema.courses.$inferInsert>;
    courseDocuments?: Array<typeof schema.courseDocuments.$inferInsert>;
  }>(state.bundleDir, "courses/courses.json", {});

  for (const c of coursesBundle.courses ?? []) {
    if (state.knownCourseIds.has(c.id)) {
      state.skippedExisting.courses += 1;
      continue;
    }
    state.wouldImport.courses += 1;
    state.knownCourseIds.add(c.id);
    if (!state.dryRun) {
      db.insert(schema.courses).values(c).onConflictDoNothing().run();
    }
  }

  type ExportedDoc = typeof schema.documents.$inferInsert & {
    bundleRawPath?: string | null;
  };
  const docs = readJsonIfExists<ExportedDoc[]>(
    state.bundleDir,
    "documents/index.json",
    []
  );
  const uploadsDir = getUploadsDir();

  for (const d of docs) {
    if (state.knownDocIds.has(d.id)) {
      state.skippedExisting.documents += 1;
      continue;
    }
    state.wouldImport.documents += 1;
    state.knownDocIds.add(d.id);
    let storedFilePath = d.filePath;
    if (state.includeRawFiles && d.bundleRawPath) {
      const srcAbs = resolveSafeBundleRelPath(state.bundleDir, d.bundleRawPath);
      if (fs.existsSync(srcAbs)) {
        const destName = sanitizeBundleSegment(
          path.basename(d.filePath || d.fileName || d.id),
          d.id
        );
        storedFilePath = destName;
        state.wouldImport.rawFilesCopied += 1;
        if (!state.dryRun) {
          const destAbs = path.join(uploadsDir, destName);
          if (!fs.existsSync(destAbs)) fs.copyFileSync(srcAbs, destAbs);
        }
      }
    }
    if (!state.dryRun) {
      const { bundleRawPath: _ignored, ...docRow } = d;
      void _ignored;
      db.insert(schema.documents)
        .values({ ...docRow, filePath: storedFilePath })
        .onConflictDoNothing()
        .run();
    }
  }

  if (!state.dryRun) {
    for (const cd of coursesBundle.courseDocuments ?? []) {
      if (state.knownCourseIds.has(cd.courseId) && state.knownDocIds.has(cd.documentId)) {
        db.insert(schema.courseDocuments).values(cd).onConflictDoNothing().run();
      }
    }
  }
}

function importNotesAndCanvases(state: ImportState): void {
  const db = getDb();
  const folders = readJsonIfExists<Array<typeof schema.noteFolders.$inferInsert>>(
    state.bundleDir,
    "notes/folders.json",
    []
  );
  for (const f of folders) {
    if (state.knownFolderIds.has(f.id)) {
      state.skippedExisting.noteFolders += 1;
      continue;
    }
    state.wouldImport.noteFolders += 1;
    state.knownFolderIds.add(f.id);
    if (!state.dryRun) {
      db.insert(schema.noteFolders)
        .values({
          ...f,
          parentId: f.parentId && state.knownFolderIds.has(f.parentId) ? f.parentId : null,
        })
        .onConflictDoNothing()
        .run();
    }
  }

  const existingNotes = new Set(
    db.select({ id: schema.notes.id }).from(schema.notes).all().map((r) => r.id)
  );
  const noteIndex = readJsonIfExists<Array<{ id: string; relPath: string; propertiesJson?: string; provenanceJson?: string }>>(
    state.bundleDir,
    "notes/index.json",
    []
  );
  for (const item of noteIndex) {
    if (existingNotes.has(item.id)) {
      state.skippedExisting.notes += 1;
      continue;
    }
    state.wouldImport.notes += 1;
    if (!state.dryRun) {
      const abs = resolveSafeBundleRelPath(state.bundleDir, item.relPath);
      const parsed = stripFrontmatter(fs.readFileSync(abs, "utf8"));
      const now = Date.now();
      db.insert(schema.notes)
        .values({
          id: item.id,
          documentId:
            parsed.meta.document_id && state.knownDocIds.has(parsed.meta.document_id)
              ? parsed.meta.document_id
              : null,
          folderId:
            parsed.meta.folder_id && state.knownFolderIds.has(parsed.meta.folder_id)
              ? parsed.meta.folder_id
              : null,
          title: parsed.meta.title || "Untitled",
          content: parsed.body,
          propertiesJson: item.propertiesJson ?? "{}",
          provenanceJson: item.provenanceJson ?? "{}",
          category: parsed.meta.category || "general",
          tagsJson: JSON.stringify(parsed.tags),
          aliasesJson: JSON.stringify(parsed.aliases),
          dailyDate: parsed.meta.daily_date || null,
          unitIndex: parsed.meta.unit_index ? Number(parsed.meta.unit_index) : null,
          unitLabel: parsed.meta.unit_label || "",
          isPinned: parsed.meta.pinned === "true" ? 1 : 0,
          sourceType: parsed.meta.source_type || "import",
          privacyMode: parsed.meta.privacy === "local_only" ? "local_only" : "standard",
          provenanceOrigin: parsed.meta.provenance || "human",
          createdAt: Number(parsed.meta.created_at) || now,
          updatedAt: Number(parsed.meta.updated_at) || now,
        })
        .onConflictDoNothing()
        .run();
    }
  }

  const existingCanvases = new Set(
    db.select({ id: schema.noteCanvases.id }).from(schema.noteCanvases).all().map((r) => r.id)
  );
  const canvasIndex = readJsonIfExists<
    Array<{
      id: string;
      title: string;
      folderId: string | null;
      relPath: string;
      createdAt: number;
      updatedAt: number;
    }>
  >(state.bundleDir, "canvases/index.json", []);
  for (const cv of canvasIndex) {
    if (existingCanvases.has(cv.id)) {
      state.skippedExisting.canvases += 1;
      continue;
    }
    state.wouldImport.canvases += 1;
    if (!state.dryRun) {
      const abs = resolveSafeBundleRelPath(state.bundleDir, cv.relPath);
      db.insert(schema.noteCanvases)
        .values({
          id: cv.id,
          title: cv.title,
          folderId: cv.folderId && state.knownFolderIds.has(cv.folderId) ? cv.folderId : null,
          dataJson: fs.readFileSync(abs, "utf8"),
          createdAt: cv.createdAt,
          updatedAt: cv.updatedAt,
        })
        .onConflictDoNothing()
        .run();
    }
  }
}

function importGraphAndLearning(state: ImportState): void {
  const db = getDb();
  const conceptsDoc = readJsonIfExists<{
    "@graph"?: Array<typeof schema.concepts.$inferInsert>;
  }>(state.bundleDir, "knowledge-graph/concepts.jsonld", {});
  for (const concept of conceptsDoc["@graph"] ?? []) {
    if (state.knownConceptIds.has(concept.id)) {
      state.skippedExisting.concepts += 1;
      continue;
    }
    if (!state.knownDocIds.has(concept.documentId)) continue;
    state.wouldImport.concepts += 1;
    state.knownConceptIds.add(concept.id);
    if (!state.dryRun) {
      db.insert(schema.concepts)
        .values({
          ...concept,
          courseId:
            concept.courseId && state.knownCourseIds.has(concept.courseId)
              ? concept.courseId
              : null,
        })
        .onConflictDoNothing()
        .run();
    }
  }

  const existingEdges = new Set(
    db.select({ id: schema.conceptEdges.id }).from(schema.conceptEdges).all().map((r) => r.id)
  );
  for (const edge of readJsonIfExists<Array<typeof schema.conceptEdges.$inferInsert>>(
    state.bundleDir,
    "knowledge-graph/edges.json",
    []
  )) {
    if (existingEdges.has(edge.id)) {
      state.skippedExisting.conceptEdges += 1;
      continue;
    }
    if (
      !state.knownConceptIds.has(edge.sourceConceptId) ||
      !state.knownConceptIds.has(edge.targetConceptId)
    ) {
      continue;
    }
    state.wouldImport.conceptEdges += 1;
    if (!state.dryRun) {
      db.insert(schema.conceptEdges).values(edge).onConflictDoNothing().run();
    }
  }

  const existingMiscs = new Set(
    db.select({ id: schema.misconceptions.id }).from(schema.misconceptions).all().map((r) => r.id)
  );
  for (const m of readJsonIfExists<Array<typeof schema.misconceptions.$inferInsert>>(
    state.bundleDir,
    "knowledge-graph/misconceptions.json",
    []
  )) {
    if (existingMiscs.has(m.id)) {
      state.skippedExisting.misconceptions += 1;
      continue;
    }
    if (!state.knownConceptIds.has(m.conceptId) || !state.knownDocIds.has(m.documentId)) {
      continue;
    }
    state.wouldImport.misconceptions += 1;
    if (!state.dryRun) {
      db.insert(schema.misconceptions).values(m).onConflictDoNothing().run();
    }
  }

  const existingCards = new Set(
    db.select({ id: schema.flashcards.id }).from(schema.flashcards).all().map((r) => r.id)
  );
  for (const card of readJsonIfExists<Array<typeof schema.flashcards.$inferInsert>>(
    state.bundleDir,
    "flashcards/cards.json",
    []
  )) {
    if (existingCards.has(card.id)) {
      state.skippedExisting.flashcards += 1;
      continue;
    }
    if (!state.knownDocIds.has(card.documentId)) continue;
    state.wouldImport.flashcards += 1;
    if (!state.dryRun) {
      db.insert(schema.flashcards).values(card).onConflictDoNothing().run();
    }
  }

  const existingEvents = new Set(
    db
      .select({ id: schema.learningEvidenceEvents.id })
      .from(schema.learningEvidenceEvents)
      .all()
      .map((r) => r.id)
  );
  const eventsAbs = resolveSafeBundleRelPath(
    state.bundleDir,
    "learning-ledger/evidence-events.jsonl"
  );
  if (!fs.existsSync(eventsAbs)) return;
  for (const line of fs.readFileSync(eventsAbs, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const ev = JSON.parse(trimmed) as typeof schema.learningEvidenceEvents.$inferInsert;
    if (existingEvents.has(ev.id)) {
      state.skippedExisting.learningEvents += 1;
      continue;
    }
    if (!state.knownDocIds.has(ev.documentId)) continue;
    state.wouldImport.learningEvents += 1;
    if (!state.dryRun) {
      db.insert(schema.learningEvidenceEvents)
        .values({
          ...ev,
          conceptId:
            ev.conceptId && state.knownConceptIds.has(ev.conceptId) ? ev.conceptId : null,
          courseId:
            ev.courseId && state.knownCourseIds.has(ev.courseId) ? ev.courseId : null,
          sessionId: null,
        })
        .onConflictDoNothing()
        .run();
    }
  }
}

/**
 * Non-destructively imports a verified `pwkb-v1` Open Knowledge Bundle.
 * Always verifies SHA-256 integrity before reading and never overwrites
 * existing records with matching IDs (`onConflictDoNothing`).
 */
export function importOpenKnowledgeBundle(opts: {
  targetDir: string;
  dryRun?: boolean;
  includeRawFiles?: boolean;
}): BundleImportResult {
  const dryRun = opts.dryRun ?? true;
  const includeRawFiles = opts.includeRawFiles ?? true;
  const bundleDir = assertSafeBundleDirectory(opts.targetDir);

  const verification = verifyOpenKnowledgeBundle(bundleDir);
  if (!verification.valid) {
    throw new ApiError(
      400,
      `Bundle integrity verification failed: ${verification.error || "checksum mismatch"}`
    );
  }

  const db = getDb();
  const state: ImportState = {
    bundleDir,
    dryRun,
    includeRawFiles,
    wouldImport: emptyCounts(),
    skippedExisting: emptyCounts(),
    knownDocIds: new Set(
      db.select({ id: schema.documents.id }).from(schema.documents).all().map((r) => r.id)
    ),
    knownCourseIds: new Set(
      db.select({ id: schema.courses.id }).from(schema.courses).all().map((r) => r.id)
    ),
    knownFolderIds: new Set(
      db.select({ id: schema.noteFolders.id }).from(schema.noteFolders).all().map((r) => r.id)
    ),
    knownConceptIds: new Set(
      db.select({ id: schema.concepts.id }).from(schema.concepts).all().map((r) => r.id)
    ),
  };

  db.transaction(() => {
    importCoursesAndDocuments(state);
    importNotesAndCanvases(state);
    importGraphAndLearning(state);
    importBundleHistory(bundleDir, verification.manifest!.fileChecksums, dryRun);
  });

  if (!dryRun) {
    db.insert(schema.sovereigntyExports)
      .values({
        id: `sov_imp_${crypto.randomUUID().slice(0, 12)}`,
        formatVersion: "pwkb-v1",
        targetDir: bundleDir,
        mode: "import",
        itemCountsJson: JSON.stringify(state.wouldImport),
        checksumSha256: verification.manifest?.bundleChecksumSha256 ?? "",
        status: "ok",
        errorMessage: "",
        createdAt: Date.now(),
      })
      .run();
  }

  return {
    action: "import",
    bundleDir,
    dryRun,
    wouldImport: state.wouldImport,
    skippedExisting: state.skippedExisting,
  };
}
