import { resolveAiTaskRuntime } from "@/features/settings/server";
import { desc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { createInitialFsrsState } from "@/lib/learning/fsrs";
import { hasClozeSyntax, isDuplicateCard } from "@/lib/learning/cloze";
import {
  createLanguageModelFromConfig, } from "@/lib/ai/provider-factory";
import { getChunksForUnit, getChunksForUnitRange, hybridRetrieve } from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import { ApiError } from "@/shared/api/route-handler";
import { generatedFlashcardsArraySchema, type AiGenerateFlashcardsInput } from "./schemas";
import { buildGenerateFlashcardsPrompt } from "./prompts";

export async function generateAiFlashcards(parsed: AiGenerateFlashcardsInput) {
  const aiTask = resolveAiTaskRuntime("flashcards", { documentId: parsed.documentId, locale: parsed.locale });
  const providerCfg = aiTask.config;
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

  const allExistingCards = db
    .select({
      front: schema.flashcards.front,
      unitIndex: schema.flashcards.unitIndex,
    })
    .from(schema.flashcards)
    .where(eq(schema.flashcards.documentId, parsed.documentId))
    .all();

  // Prioritize existing cards from the target unit/range first so prompt dedup stays relevant on large books
  const targetStart = parsed.startUnit ?? parsed.unitIndex;
  const targetEnd = Math.max(targetStart, parsed.endUnit ?? targetStart);
  const existingFronts = [
    ...allExistingCards
      .filter((c) => c.unitIndex >= targetStart && c.unitIndex <= targetEnd)
      .map((c) => c.front),
    ...allExistingCards
      .filter((c) => c.unitIndex < targetStart || c.unitIndex > targetEnd)
      .map((c) => c.front),
  ];

  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );
  const fastCfg = aiTask.repairConfig;
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

  const { data: generated } = await generateStructuredJson({
    model,
    repairModel,
    providerConfig: providerCfg,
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

  // Deduplicate both against existing DB cards AND earlier drafts in this same AI batch
  const seenFronts = [...existingFronts];
  const drafts = generated.slice(0, parsed.count).map((item) => {
    const cleanFront = item.front.trim().slice(0, 2000);
    const cleanBack = item.back.trim().slice(0, 4000);
    const cardType: "qa" | "cloze" = hasClozeSyntax(cleanFront)
      ? "cloze"
      : "qa";
    const dup = isDuplicateCard(cleanFront, seenFronts);
    if (!dup) seenFronts.push(cleanFront);
    const safeUnit = Math.max(1, item.unitIndex || defaultUnit);
    return {
      front: cleanFront,
      back: cleanBack,
      cardType,
      unitIndex: safeUnit,
      unitLabel: (item.unitLabel || defaultLabel).slice(0, 100),
      isDuplicate: dup,
    };
  });

  if (parsed.previewOnly) {
    return { status: 200, body: { drafts } };
  }

  const now = Date.now();
  const initialFsrs = createInitialFsrsState(new Date(now));
  const sqlite = getSqlite();
  const toInsert = drafts.filter((d) => !d.isDuplicate);
  const clozeCountByUnit = new Map<number, number>();
  for (const item of toInsert) {
    if (item.cardType === "cloze") {
      clozeCountByUnit.set(
        item.unitIndex,
        (clozeCountByUnit.get(item.unitIndex) || 0) + 1
      );
    }
  }
  const autoGroupByUnit = new Map<number, string>();
  for (const [unitIdx, count] of clozeCountByUnit.entries()) {
    if (count >= 2) autoGroupByUnit.set(unitIdx, createId("sib"));
  }
  const inserted: Array<typeof schema.flashcards.$inferInsert> = [];
  const insertTx = sqlite.transaction(() => {
    for (const item of toInsert) {
      const record = {
        id: createId("card"),
        documentId: parsed.documentId,
        highlightId: null,
        siblingGroupId:
          item.cardType === "cloze"
            ? autoGroupByUnit.get(item.unitIndex) || null
            : null,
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
  });
  insertTx();

  return { status: 201, body: { flashcards: inserted } };
}
