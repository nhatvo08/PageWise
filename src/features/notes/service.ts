import { and, desc, eq } from "drizzle-orm";
import { generateText } from "ai";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { serializeNoteRow } from "@/lib/learning/note-templates";
import { createInitialFsrsState } from "@/lib/learning/fsrs";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
} from "@/lib/ai/provider-factory";
import {
  getChunksForUnit,
  hybridRetrieve,
  type RetrievedChunk,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import { ApiError } from "@/shared/api/route-handler";
import type { HighlightColor, HighlightItem, NoteItem } from "@/contracts";
import {
  feynmanSchema,
  noteCardsSchema,
  type CreateNoteInput,
  type NoteAiInput,
  type UpdateNoteInput,
} from "./schemas";
import {
  buildDraftFromUnitPrompt,
  buildFeynmanCheckPrompt,
  buildGenerateNoteFlashcardsPrompt,
  buildRefineOrSummarizePrompt,
} from "./prompts";

export interface ListNotesFilter {
  documentId?: string | null;
  q?: string;
  category?: string;
  tag?: string;
  pinnedOnly?: boolean;
  includeHighlights?: boolean;
}

export function listNotesAndHighlights(filter: ListNotesFilter): {
  notes: NoteItem[];
  highlights?: HighlightItem[];
  documents?: Array<{ id: string; title: string }>;
} {
  const q = (filter.q || "").trim().toLowerCase();
  const category = filter.category || "all";
  const tag = (filter.tag || "").trim().toLowerCase();

  const db = getDb();
  const docs = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .all();
  const docTitleMap = new Map(docs.map((d) => [d.id, d.title]));

  const rawNotes = filter.documentId
    ? db
        .select()
        .from(schema.notes)
        .where(eq(schema.notes.documentId, filter.documentId))
        .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
        .all()
    : db
        .select()
        .from(schema.notes)
        .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
        .all();

  let notes = rawNotes.map((r) =>
    serializeNoteRow(r, docTitleMap.get(r.documentId) || "")
  );

  if (category && category !== "all") {
    notes = notes.filter((n) => n.category === category);
  }
  if (tag) {
    notes = notes.filter((n) => n.tags.some((t) => t.toLowerCase() === tag));
  }
  if (filter.pinnedOnly) {
    notes = notes.filter((n) => n.isPinned);
  }
  if (q) {
    notes = notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q)) ||
        (n.documentTitle || "").toLowerCase().includes(q)
    );
  }

  if (!filter.includeHighlights) {
    return { notes };
  }

  const rawHighlights = filter.documentId
    ? db
        .select()
        .from(schema.highlights)
        .where(eq(schema.highlights.documentId, filter.documentId))
        .orderBy(desc(schema.highlights.createdAt))
        .all()
    : db
        .select()
        .from(schema.highlights)
        .orderBy(desc(schema.highlights.createdAt))
        .all();

  let highlights: HighlightItem[] = rawHighlights.map((h) => ({
    ...h,
    color: h.color as HighlightColor,
    documentTitle: docTitleMap.get(h.documentId) || "",
  }));

  if (q) {
    highlights = highlights.filter(
      (h) =>
        h.selectedText.toLowerCase().includes(q) ||
        h.note.toLowerCase().includes(q) ||
        (h.documentTitle || "").toLowerCase().includes(q)
    );
  }

  return { notes, highlights, documents: docs };
}

export function createNote(input: CreateNoteInput): NoteItem {
  const db = getDb();
  const doc = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .where(eq(schema.documents.id, input.documentId))
    .get();

  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const now = Date.now();
  const id = createId("note");
  const uniqueTags = Array.from(
    new Set(input.tags.map((t) => t.trim()).filter(Boolean))
  );

  const record = {
    id,
    documentId: input.documentId,
    title: input.title.trim(),
    content: input.content,
    category: input.category,
    tagsJson: JSON.stringify(uniqueTags),
    unitIndex: input.unitIndex,
    unitLabel:
      input.unitIndex !== null
        ? input.unitLabel || `Mục ${input.unitIndex}`
        : "",
    isPinned: input.isPinned ? 1 : 0,
    sourceType: input.sourceType,
    createdAt: now,
    updatedAt: now,
  };

  db.insert(schema.notes).values(record).run();
  return serializeNoteRow(record, doc.title);
}

export function getNoteById(id: string): NoteItem {
  const db = getDb();
  const row = db
    .select()
    .from(schema.notes)
    .where(eq(schema.notes.id, id))
    .get();
  if (!row) {
    throw new ApiError(404, "Note not found");
  }
  return serializeNoteRow(row);
}

export function updateNote(id: string, input: UpdateNoteInput): NoteItem | null {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.notes)
    .where(eq(schema.notes.id, id))
    .get();

  if (!existing) {
    throw new ApiError(404, "Note not found");
  }

  const updates: Partial<typeof schema.notes.$inferInsert> = {
    updatedAt: Date.now(),
  };

  if (input.title !== undefined) updates.title = input.title.trim();
  if (input.content !== undefined) updates.content = input.content;
  if (input.category !== undefined) updates.category = input.category;
  if (input.tags !== undefined) {
    const uniqueTags = Array.from(
      new Set(input.tags.map((t) => t.trim()).filter(Boolean))
    );
    updates.tagsJson = JSON.stringify(uniqueTags);
  }
  if (input.unitIndex !== undefined) {
    updates.unitIndex = input.unitIndex;
    if (input.unitIndex === null) {
      updates.unitLabel = "";
    } else if (input.unitLabel !== undefined) {
      updates.unitLabel = input.unitLabel || `Mục ${input.unitIndex}`;
    } else if (!existing.unitLabel) {
      updates.unitLabel = `Mục ${input.unitIndex}`;
    }
  } else if (input.unitLabel !== undefined) {
    updates.unitLabel = input.unitLabel;
  }
  if (input.isPinned !== undefined) {
    updates.isPinned = input.isPinned ? 1 : 0;
  }

  db.update(schema.notes).set(updates).where(eq(schema.notes.id, id)).run();

  const updated = db
    .select()
    .from(schema.notes)
    .where(eq(schema.notes.id, id))
    .get();

  return updated ? serializeNoteRow(updated) : null;
}

export function deleteNote(id: string): void {
  const db = getDb();
  db.delete(schema.notes).where(eq(schema.notes.id, id)).run();
}

export async function runNoteAiAction(parsed: NoteAiInput): Promise<{
  status: number;
  body: Record<string, unknown>;
}> {
  if (parsed.action !== "draft_from_unit" && !parsed.content.trim()) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Hãy viết nội dung ghi chú trước khi chạy hành động này."
        : "Write some note content before running this action."
    );
  }

  const providerCfg = getActiveChatProvider();
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key hoặc Custom Base URL."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const db = getDb();
  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();

  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const fastCfg = getActiveFastProvider();
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;
  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );
  const noteText =
    `${parsed.title ? `# ${parsed.title}\n\n` : ""}${parsed.content}`.trim();

  if (parsed.action === "draft_from_unit") {
    const targetUnit = parsed.unitIndex ?? 1;
    let chunks = getChunksForUnit(doc.id, targetUnit);
    if (chunks.length === 0) {
      chunks = await hybridRetrieve(doc.id, doc.title, 4);
    }
    const unitHighlights = db
      .select()
      .from(schema.highlights)
      .where(
        and(
          eq(schema.highlights.documentId, doc.id),
          eq(schema.highlights.unitIndex, targetUnit)
        )
      )
      .orderBy(desc(schema.highlights.updatedAt))
      .all()
      .slice(0, 10);

    const sourceBlock = chunks
      .map(
        (c) =>
          `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
      )
      .join("\n\n")
      .slice(0, 10000);

    const hlBlock =
      unitHighlights.length > 0
        ? `\nHIGHLIGHTS CỦA NGƯỜI HỌC TẠI MỤC NÀY:\n${unitHighlights
            .map(
              (h) =>
                `- "${h.selectedText.slice(0, 220)}"${h.note ? ` (Ghi chú: ${h.note})` : ""}`
            )
            .join("\n")}`
        : "";

    const prompt = buildDraftFromUnitPrompt({
      locale: parsed.locale,
      docTitle: doc.title,
      unitDisplay:
        parsed.unitLabel ||
        (parsed.locale === "vi" ? `Mục ${targetUnit}` : `Section ${targetUnit}`),
      profilePrompt,
      sourceBlock,
      hlBlock,
    });

    const result = await generateText({
      model,
      prompt,
      temperature: 0.3,
      maxOutputTokens: 2048,
    });

    return {
      status: 200,
      body: { action: "draft_from_unit", markdown: result.text.trim() },
    };
  }

  if (parsed.action === "refine" || parsed.action === "summarize") {
    const prompt = buildRefineOrSummarizePrompt({
      action: parsed.action,
      locale: parsed.locale,
      docTitle: doc.title,
      profilePrompt,
      noteText,
    });

    const result = await generateText({
      model,
      prompt,
      temperature: 0.3,
      maxOutputTokens: 2048,
    });

    return {
      status: 200,
      body: { action: parsed.action, markdown: result.text.trim() },
    };
  }

  if (parsed.action === "feynman_check") {
    const chunkMap = new Map<number, RetrievedChunk>();
    if (parsed.unitIndex) {
      for (const c of getChunksForUnit(doc.id, parsed.unitIndex).slice(0, 4)) {
        chunkMap.set(c.id, c);
      }
    }
    const queryText = `${parsed.title} ${parsed.content.slice(0, 400)}`.trim();
    const retrieved = await hybridRetrieve(doc.id, queryText, 5, {
      expandNeighbors: true,
      maxWithNeighbors: 7,
    });
    for (const c of retrieved) {
      if (!chunkMap.has(c.id)) {
        chunkMap.set(c.id, c);
      }
    }
    const contextChunks = Array.from(chunkMap.values()).slice(0, 7);
    const contextBlock = contextChunks
      .map(
        (c) =>
          `--- [${c.unitLabel}] (unitIndex=${c.unitIndex}${c.heading ? `, heading="${c.heading}"` : ""}) ---\n${c.content}`
      )
      .join("\n\n")
      .slice(0, 11000);

    const prompt = buildFeynmanCheckPrompt({
      locale: parsed.locale,
      docTitle: doc.title,
      profilePrompt,
      contextBlock,
      noteText,
    });

    const { data: parsedEval } = await generateStructuredJson({
      model,
      repairModel,
      prompt,
      schema: feynmanSchema,
      expectedType: "object",
      temperature: 0.3,
      maxOutputTokens: 2048,
    });

    const finalScore = Math.round(parsedEval.score);

    db.insert(schema.feynmanChecks)
      .values({
        id: createId("feyn"),
        documentId: doc.id,
        noteId: parsed.noteId || null,
        unitIndex: parsed.unitIndex ?? contextChunks[0]?.unitIndex ?? null,
        unitLabel:
          parsed.unitLabel ||
          contextChunks[0]?.unitLabel ||
          (parsed.unitIndex ? `Mục ${parsed.unitIndex}` : ""),
        score: finalScore,
        verdict: parsedEval.verdict,
        feedbackMarkdown: parsedEval.feedbackMarkdown.trim(),
        createdAt: Date.now(),
      })
      .run();

    return {
      status: 200,
      body: {
        action: "feynman_check",
        score: finalScore,
        verdict: parsedEval.verdict,
        markdown: parsedEval.feedbackMarkdown.trim(),
      },
    };
  }

  // action === "generate_flashcards"
  const prompt = buildGenerateNoteFlashcardsPrompt({
    locale: parsed.locale,
    count: parsed.count,
    profilePrompt,
    noteText,
  });

  const { data: generated } = await generateStructuredJson({
    model,
    repairModel,
    prompt,
    schema: noteCardsSchema,
    expectedType: "array",
    temperature: 0.3,
    maxOutputTokens: 1600,
  });

  const now = Date.now();
  const initialFsrs = createInitialFsrsState(new Date(now));
  const unitIndex = parsed.unitIndex ?? 1;
  const unitLabel =
    parsed.unitLabel ||
    (parsed.unitIndex
      ? `Mục ${parsed.unitIndex}`
      : parsed.locale === "vi"
        ? "Ghi chú bài học"
        : "Lesson Note");

  const inserted = [];
  for (const item of generated) {
    const cardType =
      item.cardType === "cloze" || hasClozeSyntax(item.front) ? "cloze" : "qa";
    const record = {
      id: createId("card"),
      documentId: parsed.documentId,
      highlightId: null,
      front: item.front.trim(),
      back: item.back.trim(),
      cardType,
      unitIndex,
      unitLabel,
      ...initialFsrs,
      createdAt: now,
    };
    db.insert(schema.flashcards).values(record).run();
    inserted.push(record);
  }

  return {
    status: 201,
    body: { action: "generate_flashcards", flashcards: inserted },
  };
}
