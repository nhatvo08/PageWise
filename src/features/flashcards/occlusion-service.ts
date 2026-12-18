import fs from "fs";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, getNoteAssetsDir, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import { createInitialFsrsState } from "@/lib/learning/fsrs";
import { ApiError } from "@/shared/api/route-handler";
import type { ImageOcclusionData } from "@/contracts";
import type { CreateOcclusionFlashcardsInput } from "./schemas";

function mediaTypeToExt(mediaType: string): string {
  switch (mediaType) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    default:
      return "jpg";
  }
}

/**
 * Stores a single cropped diagram image safely in `data/note-assets/` and creates
 * N independent FSRS Image Occlusion flashcards (one per mask) sharing one `siblingGroupId`.
 */
export function createOcclusionFlashcards(
  parsed: CreateOcclusionFlashcardsInput
) {
  const db = getDb();
  const sqlite = getSqlite();

  const doc = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const image = parseAndValidateImageDataUrl(parsed.imageDataUrl, parsed.locale);
  const ext = mediaTypeToExt(image.mediaType);
  const fileName = `${createId("occ")}.${ext}`;
  const filePath = path.join(getNoteAssetsDir(), fileName);
  fs.writeFileSync(filePath, image.buffer);

  const imageAssetUrl = `/api/notes/assets/${fileName}`;
  const siblingGroupId = createId("occgrp");
  const now = Date.now();
  const initialFsrs = createInitialFsrsState(new Date(now));
  const unitLabel =
    parsed.unitLabel.trim() ||
    (parsed.locale === "vi"
      ? `Mục ${parsed.unitIndex}`
      : `Unit ${parsed.unitIndex}`);
  const deckTitle = parsed.title.trim() || doc.title;

  const normalizedMasks = parsed.masks.map((m, idx) => {
    const x = Math.max(0, Math.min(0.995, Number(m.x.toFixed(5))));
    const y = Math.max(0, Math.min(0.995, Number(m.y.toFixed(5))));
    const w = Math.max(
      0.005,
      Math.min(Number((1 - x).toFixed(5)), Number(m.w.toFixed(5)))
    );
    const h = Math.max(
      0.005,
      Math.min(Number((1 - y).toFixed(5)), Number(m.h.toFixed(5)))
    );
    return {
      id: m.id,
      x,
      y,
      w,
      h,
      label: m.label?.trim() || `${idx + 1}`,
    };
  });

  const inserted: Array<typeof schema.flashcards.$inferInsert> = [];

  try {
    const tx = sqlite.transaction(() => {
      for (let i = 0; i < normalizedMasks.length; i++) {
        const mask = normalizedMasks[i];
        const occlusionPayload: ImageOcclusionData = {
          version: 1,
          imageAssetUrl,
          masks: normalizedMasks,
          activeMaskId: mask.id,
          hideMode: parsed.hideMode,
        };

        const front =
          parsed.locale === "vi"
            ? `[Che ảnh #${i + 1}/${normalizedMasks.length}] ${deckTitle} (${unitLabel})`
            : `[Image Occlusion #${i + 1}/${normalizedMasks.length}] ${deckTitle} (${unitLabel})`;
        const back =
          mask.label && mask.label !== String(i + 1)
            ? mask.label
            : parsed.locale === "vi"
              ? `Vùng che #${i + 1} (${unitLabel})`
              : `Occluded region #${i + 1} (${unitLabel})`;

        const record = {
          id: createId("card"),
          documentId: parsed.documentId,
          highlightId: null,
          siblingGroupId,
          sourceQuizAttemptId: null,
          front: front.slice(0, 2000),
          back: back.slice(0, 4000),
          cardType: "image_occlusion",
          occlusionJson: JSON.stringify(occlusionPayload),
          unitIndex: parsed.unitIndex,
          unitLabel,
          ...initialFsrs,
          buriedUntil: null,
          isSuspended: 0,
          isLeech: 0,
          createdAt: now + i,
        };
        db.insert(schema.flashcards).values(record).run();
        inserted.push(record);
      }
    });
    tx();
  } catch (err) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }

  return {
    flashcards: inserted,
    imageAssetUrl,
    siblingGroupId,
  };
}
