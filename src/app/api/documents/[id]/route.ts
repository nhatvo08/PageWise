import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import fs from "fs";
import path from "path";
import { z } from "zod";
import { getDb, getSqlite, getUploadsDir, resolveUploadFilePath, schema } from "@/db";
import { deleteVecChunksForDocument } from "@/db/vec";
import { safeJsonParse } from "@/lib/utils";
import type { RenderedSection, TocItem } from "@/lib/adapters/types";
import {
  computeMonotonicReadingProgress,
  normalizeCompletedUnits,
  parseLearningMode,
} from "@/lib/learning/retention";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";

const patchDocSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  author: z.string().max(200).optional(),
  duration:z.number().positive().finite().max(31536000).optional(),
  currentUnit: z.number().int().min(1).optional(),
  readingProgress: z.number().min(0).max(100).optional(),
  completedUnits: z.array(z.number().int().min(1)).max(5000).optional(),
  toggleUnitCompleted: z.number().int().min(1).optional(),
  learningMode: z.enum(["deep_mastery", "exam_cram"]).nullable().optional(),
  folder: z.string().max(100).optional(),
  tags: z.array(z.string()).optional(),
});

export const GET = withApiHandler(async (
  _req: Request,
  context: { params: Promise<{ id: string }> }
) => {
  const { id } = await context.params;
  const db = getDb();
  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, id))
    .get();

  if (!doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  db.update(schema.documents)
    .set({ lastOpenedAt: Date.now() })
    .where(eq(schema.documents.id, id))
    .run();

  const rawSections = safeJsonParse<RenderedSection[]>(doc.renderedJson, []);
  // Strip plainText (already indexed in document_chunks) to cut JSON payload size in half
  const slimSections = rawSections.map((s) => ({
    unitIndex: s.unitIndex,
    unitLabel: s.unitLabel,
    heading: s.heading,
    content: s.content,
    notes: s.notes,
    plainText: "",
  }));

  return NextResponse.json({
    document: {
      id: doc.id,
      title: doc.title,
      author: doc.author,
      fileType: doc.fileType,
      fileName: doc.fileName,
      mediaMeta: safeJsonParse(doc.mediaMetaJson, {}),
      fileSize: doc.fileSize,
      sourceUrl: doc.sourceUrl,
      totalUnits: doc.totalUnits,
      currentUnit: doc.currentUnit,
      readingProgress: doc.readingProgress,
      completedUnits: normalizeCompletedUnits(
        safeJsonParse<number[]>(doc.completedUnitsJson, []),
        doc.totalUnits
      ),
      learningMode: parseLearningMode(doc.learningMode),
      toc: safeJsonParse<TocItem[]>(doc.tocJson, []),
      sections: slimSections,
      tags: safeJsonParse<string[]>(doc.tagsJson, []),
      folder: doc.folder,
      ocrStatus: doc.ocrStatus,
      scannedPages: safeJsonParse<number[]>(doc.scannedPagesJson, []),
      createdAt: doc.createdAt,
      lastOpenedAt: doc.lastOpenedAt,
    },
  });
});

export const PATCH = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchDocSchema.parse(body);
    const db = getDb();

    const doc = db
      .select({
        id: schema.documents.id,
        fileType: schema.documents.fileType,
        totalUnits: schema.documents.totalUnits,
        currentUnit: schema.documents.currentUnit,
        readingProgress: schema.documents.readingProgress,
        completedUnitsJson: schema.documents.completedUnitsJson,
        learningMode: schema.documents.learningMode,
        mediaMetaJson: schema.documents.mediaMetaJson,
      })
      .from(schema.documents)
      .where(eq(schema.documents.id, id))
      .get();
    if (!doc) {
      throw new ApiError(404, "Document not found");
    }

    const existingCompleted = normalizeCompletedUnits(
      safeJsonParse<number[]>(doc.completedUnitsJson, []),
      doc.totalUnits
    );
    let nextCompleted = existingCompleted;
    let completedChanged = false;

    if (parsed.completedUnits !== undefined) {
      nextCompleted = normalizeCompletedUnits(parsed.completedUnits, doc.totalUnits);
      completedChanged = true;
    } else if (parsed.toggleUnitCompleted !== undefined) {
      const targetUnit = Math.min(
        Math.max(1, parsed.toggleUnitCompleted),
        Math.max(1, doc.totalUnits)
      );
      const set = new Set(existingCompleted);
      if (set.has(targetUnit)) set.delete(targetUnit);
      else set.add(targetUnit);
      nextCompleted = Array.from(set).sort((a, b) => a - b);
      completedChanged = true;
    }

    const updateValues: Partial<typeof schema.documents.$inferInsert> = {
      lastOpenedAt: Date.now(),
    };
    if(parsed.duration&&["audio","video"].includes(doc.fileType))updateValues.mediaMetaJson=JSON.stringify({...safeJsonParse(doc.mediaMetaJson,{}),duration:parsed.duration});
    if (parsed.title !== undefined) updateValues.title = parsed.title.trim();
    if (parsed.author !== undefined) updateValues.author = parsed.author.trim();
    if (parsed.learningMode !== undefined) {
      updateValues.learningMode = parsed.learningMode;
    }
    if (completedChanged) {
      updateValues.completedUnitsJson = JSON.stringify(nextCompleted);
    }

    const nextCurrentUnit =
      parsed.currentUnit !== undefined
        ? Math.min(Math.max(1, parsed.currentUnit), Math.max(1, doc.totalUnits))
        : doc.currentUnit;
    if (parsed.currentUnit !== undefined) {
      updateValues.currentUnit = nextCurrentUnit;
    }

    if (parsed.readingProgress !== undefined) {
      updateValues.readingProgress = parsed.readingProgress;
    } else if (completedChanged) {
      updateValues.readingProgress = Math.min(
        100,
        Math.round((nextCompleted.length / Math.max(1, doc.totalUnits)) * 100)
      );
    } else if (parsed.currentUnit !== undefined) {
      updateValues.readingProgress = computeMonotonicReadingProgress({
        currentUnit: nextCurrentUnit,
        totalUnits: doc.totalUnits,
        existingProgress: doc.readingProgress,
        completedUnits: nextCompleted,
      });
    }

    if (parsed.folder !== undefined) updateValues.folder = parsed.folder.trim();
    if (parsed.tags !== undefined) {
      updateValues.tagsJson = JSON.stringify(parsed.tags);
    }

    db.update(schema.documents)
      .set(updateValues)
      .where(eq(schema.documents.id, id))
      .run();

    return NextResponse.json({
      ok: true,
      completedUnits: nextCompleted,
      readingProgress: updateValues.readingProgress ?? doc.readingProgress,
      learningMode:
        parsed.learningMode !== undefined
          ? parsed.learningMode
          : parseLearningMode(doc.learningMode),
    });
  }
);

export const DELETE = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const db = getDb();
    const sqlite = getSqlite();
    const doc = db
      .select({
        id: schema.documents.id,
        filePath: schema.documents.filePath,
      })
      .from(schema.documents)
      .where(eq(schema.documents.id, id))
      .get();

    if (!doc) {
      throw new ApiError(404, "Document not found");
    }

    // Clear document-specific unit locators on notes before ON DELETE SET NULL converts them to standalone Vault notes
    const deleteTx = sqlite.transaction(() => {
      db.update(schema.notes)
        .set({ unitIndex: null, unitLabel: "" })
        .where(eq(schema.notes.documentId, id))
        .run();
      db.delete(schema.documents).where(eq(schema.documents.id, id)).run();
      deleteVecChunksForDocument(sqlite, id);
    });
    deleteTx();

    const resolvedPath = resolveUploadFilePath(doc.filePath);
    if (resolvedPath) {
      try {
        fs.unlinkSync(resolvedPath);
      } catch {
        // ignore fs cleanup error
      }
    }

    try {
      const mediaDir = path.join(getUploadsDir(), `${doc.id}_media`);
      if (fs.existsSync(mediaDir)) {
        fs.rmSync(mediaDir, { recursive: true, force: true });
      }
    } catch {
      // ignore media dir cleanup error
    }

    return NextResponse.json({ ok: true });
  }
);
