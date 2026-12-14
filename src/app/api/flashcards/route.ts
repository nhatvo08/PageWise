import { NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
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

const createCardSchema = z.object({
  documentId: z.string().min(1),
  highlightId: z.string().optional(),
  front: z.string().min(1).max(2000),
  back: z.string().min(1).max(4000),
  cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
  unitIndex: z.number().int().min(1).optional().default(1),
  unitLabel: z.string().max(100).optional().default(""),
});

const batchCreateSchema = z.object({
  action: z.literal("batch-create"),
  documentId: z.string().min(1),
  cards: z
    .array(
      z.object({
        front: z.string().min(1).max(2000),
        back: z.string().min(1).max(4000),
        cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
        unitIndex: z.number().int().min(1).optional().default(1),
        unitLabel: z.string().max(100).optional().default(""),
      })
    )
    .min(1)
    .max(30),
});

const aiGenerateSchema = z.object({
  action: z.literal("ai-generate"),
  documentId: z.string().min(1),
  source: z
    .enum(["unit", "range", "highlights", "notes"])
    .optional()
    .default("unit"),
  unitIndex: z.number().int().min(1).optional().default(1),
  startUnit: z.number().int().min(1).optional(),
  endUnit: z.number().int().min(1).optional(),
  cardStyle: z.enum(["qa", "cloze", "mixed"]).optional().default("mixed"),
  selectedText: z.string().max(4000).optional(),
  count: z.number().int().min(1).max(12).optional().default(5),
  previewOnly: z.boolean().optional().default(false),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

const generatedCardsSchema = z.array(
  z.object({
    front: z.string().min(3),
    back: z.string().min(1),
    cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
    unitIndex: z.number().int().optional(),
    unitLabel: z.string().optional(),
  })
);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  const dueOnly = searchParams.get("dueOnly") === "true";
  const db = getDb();

  const docs = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .all();
  const docTitleMap = new Map(docs.map((d) => [d.id, d.title]));

  let rows = documentId
    ? db
        .select()
        .from(schema.flashcards)
        .where(eq(schema.flashcards.documentId, documentId))
        .orderBy(desc(schema.flashcards.createdAt))
        .all()
    : db
        .select()
        .from(schema.flashcards)
        .orderBy(asc(schema.flashcards.dueAt))
        .all();

  const now = Date.now();
  if (dueOnly) {
    rows = rows.filter((r) => r.dueAt <= now);
  }

  const cards = rows.map((r) => ({
    ...r,
    documentTitle: docTitleMap.get(r.documentId) || "",
    isDue: r.dueAt <= now,
    nextIntervals: previewNextIntervals(r),
  }));

  return NextResponse.json({
    flashcards: cards,
    dueCount: rows.filter((r) => r.dueAt <= now).length,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    // Batch save user-approved draft cards
    if (body?.action === "batch-create") {
      const parsed = batchCreateSchema.parse(body);
      const db = getDb();
      const now = Date.now();
      const initialFsrs = createInitialFsrsState(new Date(now));
      const inserted = [];

      for (const item of parsed.cards) {
        const cardType =
          item.cardType === "cloze" || hasClozeSyntax(item.front)
            ? "cloze"
            : "qa";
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

      return NextResponse.json({ flashcards: inserted }, { status: 201 });
    }

    // AI batch flashcard generation (supports previewOnly + dedup + Cloze + multi-source)
    if (body?.action === "ai-generate") {
      const parsed = aiGenerateSchema.parse(body);
      const providerCfg = getActiveChatProvider();
      if (!providerCfg) {
        return NextResponse.json(
          { error: "No AI Provider configured. Please add one in Settings." },
          { status: 400 }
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
            return NextResponse.json(
              {
                error:
                  parsed.locale === "vi"
                    ? "Tài liệu chưa có Highlight nào để tạo thẻ."
                    : "No highlights found in this document yet.",
              },
              { status: 400 }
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
            return NextResponse.json(
              {
                error:
                  parsed.locale === "vi"
                    ? "Tài liệu chưa có Ghi chú nào để tạo thẻ."
                    : "No notes found in this document yet.",
              },
              { status: 400 }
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
        return NextResponse.json(
          { error: "No text content available to generate flashcards" },
          { status: 400 }
        );
      }

      const existingCards = db
        .select({ front: schema.flashcards.front })
        .from(schema.flashcards)
        .where(eq(schema.flashcards.documentId, parsed.documentId))
        .all();
      const existingFronts = existingCards.map((c) => c.front);

      const styleInstruction =
        parsed.cardStyle === "cloze"
          ? 'ALL cards must have "cardType": "cloze" using Anki Cloze syntax {{c1::key term}} (or {{c1::key term::optional hint}}) in "front", and a concise explanation/context in "back".'
          : parsed.cardStyle === "qa"
            ? 'ALL cards must have "cardType": "qa" with a sharp conceptual question in "front" and a concise accurate answer in "back".'
            : 'Mix "qa" (conceptual question/answer) and "cloze" (using {{c1::key term}} in "front" and brief explanation in "back").';

      const lang =
        parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
      const profilePrompt = buildLearnerProfilePrompt(
        getLearnerProfile(),
        parsed.locale
      );

      const existingAvoidBlock =
        existingFronts.length > 0
          ? `\nEXISTING CARDS TO AVOID DUPLICATING:\n${existingFronts
              .slice(0, 15)
              .map((f) => `- ${f.slice(0, 120)}`)
              .join("\n")}\n`
          : "";

      const fastCfg = getActiveFastProvider();
      const model = createLanguageModelFromConfig(providerCfg);
      const repairModel = fastCfg
        ? createLanguageModelFromConfig(fastCfg)
        : model;

      const { data: generated } = await generateStructuredJson({
        model,
        repairModel,
        schema: generatedCardsSchema,
        expectedType: "array",
        temperature: 0.35,
        maxOutputTokens: 2000,
        prompt: `Create ${parsed.count} atomic, high-yield Active Recall flashcards in ${lang} from the study content below.
${styleInstruction}
${profilePrompt}
${existingAvoidBlock}
Rules:
- One atomic concept per card. Markdown and $LaTeX$ are supported.
- Avoid trivial copy-paste or duplicate questions.
- Return ONLY a valid JSON array:
[{"front":"...","back":"...","cardType":"qa","unitIndex":1,"unitLabel":"Trang 1"}]

CONTENT:
${contextText}`,
      });

      const drafts = generated.map((item) => {
        const cardType: "qa" | "cloze" =
          item.cardType === "cloze" || hasClozeSyntax(item.front)
            ? "cloze"
            : "qa";
        const uIdx = item.unitIndex || defaultUnit;
        const uLbl = item.unitLabel || defaultLabel;
        return {
          front: item.front.trim(),
          back: item.back.trim(),
          cardType,
          unitIndex: uIdx,
          unitLabel: uLbl,
          isDuplicate: isDuplicateCard(item.front, existingFronts),
        };
      });

      if (parsed.previewOnly) {
        return NextResponse.json({ drafts });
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

      return NextResponse.json({ flashcards: inserted }, { status: 201 });
    }

    // Manual single flashcard creation
    const parsed = createCardSchema.parse(body);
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
    return NextResponse.json({ flashcard: record }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create flashcard";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
