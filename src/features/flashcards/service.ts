import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import {
  createInitialFsrsState,
  previewNextIntervals,
} from "@/lib/learning/fsrs";
import { hasClozeSyntax, isDuplicateCard } from "@/lib/learning/cloze";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
} from "@/lib/ai/provider-factory";
import {
  getChunksForUnit,
  getChunksForUnitRange,
  hybridRetrieve,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import { ApiError } from "@/shared/api/route-handler";
import {
  generatedFlashcardsArraySchema,
  type AiGenerateFlashcardsInput,
  type BatchCreateFlashcardsInput,
  type CreateFlashcardInput,
} from "./schemas";
import { buildGenerateFlashcardsPrompt } from "./prompts";

export function listFlashcards(opts: {
  documentId?: string | null;
  dueOnly?: boolean;
}) {
  const db = getDb();
  const docs = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .all();
  const docTitleMap = new Map(docs.map((d) => [d.id, d.title]));

  let rows = opts.documentId
    ? db
        .select()
        .from(schema.flashcards)
        .where(eq(schema.flashcards.documentId, opts.documentId))
        .orderBy(desc(schema.flashcards.createdAt))
        .all()
    : db
        .select()
        .from(schema.flashcards)
        .orderBy(asc(schema.flashcards.dueAt))
        .all();

  const now = Date.now();
  if (opts.dueOnly) {
    rows = rows.filter((r) => r.dueAt <= now);
  }

  const flashcards = rows.map((r) => ({
    ...r,
    documentTitle: docTitleMap.get(r.documentId) || "",
    isDue: r.dueAt <= now,
    nextIntervals: previewNextIntervals(r),
  }));

  return {
    flashcards,
    dueCount: rows.filter((r) => r.dueAt <= now).length,
  };
}

export function createFlashcard(parsed: CreateFlashcardInput) {
  const db = getDb();
  const now = Date.now();
  const initialFsrs = createInitialFsrsState(new Date(now));
  const cardType =
    parsed.cardType === "cloze" || hasClozeSyntax(parsed.front)
      ? "cloze"
      : "qa";

  const record = {
    id: createId("card"),
    documentId: parsed.documentId,
    highlightId: parsed.highlightId || null,
    front: parsed.front.trim(),
    back: parsed.back.trim(),
    cardType,
    unitIndex: parsed.unitIndex,
    unitLabel: parsed.unitLabel || `Mục ${parsed.unitIndex}`,
    ...initialFsrs,
    createdAt: now,
  };

  db.insert(schema.flashcards).values(record).run();
  return record;
}

export function batchCreateFlashcards(parsed: BatchCreateFlashcardsInput) {
  const db = getDb();
  const now = Date.now();
  const initialFsrs = createInitialFsrsState(new Date(now));
  const inserted = [];

  for (const item of parsed.cards) {
    const cardType =
      item.cardType === "cloze" || hasClozeSyntax(item.front) ? "cloze" : "qa";
    const record = {
      id: createId("card"),
      documentId: parsed.documentId,
      highlightId: null,
      front: item.front.trim(),
      back: item.back.trim(),
      cardType,
      unitIndex: item.unitIndex,
      unitLabel: item.unitLabel || `Mục ${item.unitIndex}`,
      ...initialFsrs,
      createdAt: now,
    };
    db.insert(schema.flashcards).values(record).run();
    inserted.push(record);
  }

  return inserted;
}

export async function generateAiFlashcards(parsed: AiGenerateFlashcardsInput) {
  const providerCfg = getActiveChatProvider();
  if (!providerCfg) {
    throw new ApiError(
      400,
      "No AI Provider configured. Please add one in Settings."
    );
  }

  const db = getDb();
  let contextText = parsed.selectedText?.trim() || "";
  let defaultUnit = parsed.startUnit ?? parsed.unitIndex;
  let defaultLabel = `Mục ${defaultUnit}`;

  if (!contextText) {
    if (parsed.source === "highlights") {
      const hls = db
        .select()
        .from(schema.highlights)
        .where(eq(schema.highlights.documentId, parsed.documentId))
        .orderBy(desc(schema.highlights.updatedAt))
        .all()
        .slice(0, 20);
      if (hls.length === 0) {
        throw new ApiError(
          400,
          parsed.locale === "vi"
            ? "Tài liệu chưa có Highlight nào để tạo thẻ."
            : "No highlights found in this document yet."
        );
      }
      defaultUnit = hls[0].unitIndex;
      defaultLabel = hls[0].unitLabel || defaultLabel;
      contextText = hls
        .map(
          (h) =>
            `[${h.unitLabel || `Mục ${h.unitIndex}`} | unitIndex=${h.unitIndex}]\n"${h.selectedText}"${h.note ? `\nNote: ${h.note}` : ""}`
        )
        .join("\n\n")
        .slice(0, 10000);
    } else if (parsed.source === "notes") {
      const noteRows = db
        .select()
        .from(schema.notes)
        .where(eq(schema.notes.documentId, parsed.documentId))
        .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
        .all()
        .slice(0, 12);
      if (noteRows.length === 0) {
        throw new ApiError(
          400,
          parsed.locale === "vi"
            ? "Tài liệu chưa có Ghi chú nào để tạo thẻ."
            : "No notes found in this document yet."
        );
      }
      defaultUnit = noteRows[0].unitIndex || 1;
      defaultLabel = noteRows[0].unitLabel || defaultLabel;
      contextText = noteRows
        .map(
          (n) =>
            `[Note: ${n.title || "Untitled"} | ${n.unitLabel || `Mục ${n.unitIndex || 1}`} | unitIndex=${n.unitIndex || 1}]\n${n.content}`
        )
        .join("\n\n")
        .slice(0, 10000);
    } else if (parsed.source === "range") {
      const s = parsed.startUnit ?? parsed.unitIndex;
      const e = Math.max(s, parsed.endUnit ?? s);
      const chunks = getChunksForUnitRange(parsed.documentId, s, e, 10);
      defaultUnit = s;
      defaultLabel = chunks[0]?.unitLabel || `Mục ${s}`;
      contextText = chunks
        .map(
          (c) => `[${c.unitLabel} | unitIndex=${c.unitIndex}]\n${c.content}`
        )
        .join("\n\n")
        .slice(0, 10000);
    } else {
      let chunks = getChunksForUnit(parsed.documentId, parsed.unitIndex);
      if (chunks.length === 0) {
        chunks = await hybridRetrieve(parsed.documentId, "key concepts", 4);
      }
      defaultLabel = chunks[0]?.unitLabel || defaultLabel;
      contextText = chunks
        .map(
          (c) => `[${c.unitLabel} | unitIndex=${c.unitIndex}]\n${c.content}`
        )
        .join("\n\n")
        .slice(0, 9000);
    }
  }

  if (!contextText) {
    throw new ApiError(400, "No text content available to generate flashcards");
  }

  const existingFronts = db
    .select({ front: schema.flashcards.front })
    .from(schema.flashcards)
    .where(eq(schema.flashcards.documentId, parsed.documentId))
    .all()
    .map((c) => c.front);

  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );
  const fastCfg = getActiveFastProvider();
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

  const { data: generated } = await generateStructuredJson({
    model,
    repairModel,
    schema: generatedFlashcardsArraySchema,
    expectedType: "array",
    temperature: 0.35,
    maxOutputTokens: 2000,
    prompt: buildGenerateFlashcardsPrompt({
      count: parsed.count,
      locale: parsed.locale,
      cardStyle: parsed.cardStyle,
      profilePrompt,
      existingFronts,
      contextText,
    }),
  });

  const drafts = generated.map((item) => {
    const cardType: "qa" | "cloze" =
      item.cardType === "cloze" || hasClozeSyntax(item.front) ? "cloze" : "qa";
    return {
      front: item.front.trim(),
      back: item.back.trim(),
      cardType,
      unitIndex: item.unitIndex || defaultUnit,
      unitLabel: item.unitLabel || defaultLabel,
      isDuplicate: isDuplicateCard(item.front, existingFronts),
    };
  });

  if (parsed.previewOnly) {
    return { status: 200, body: { drafts } };
  }

  const now = Date.now();
  const initialFsrs = createInitialFsrsState(new Date(now));
  const inserted = [];
  for (const item of drafts.filter((d) => !d.isDuplicate)) {
    const record = {
      id: createId("card"),
      documentId: parsed.documentId,
      highlightId: null,
      front: item.front,
      back: item.back,
      cardType: item.cardType,
      unitIndex: item.unitIndex,
      unitLabel: item.unitLabel,
      ...initialFsrs,
      createdAt: now,
    };
    db.insert(schema.flashcards).values(record).run();
    inserted.push(record);
  }

  return { status: 201, body: { flashcards: inserted } };
}
