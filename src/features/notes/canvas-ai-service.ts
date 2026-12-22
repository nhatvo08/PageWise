import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { createInitialFsrsState } from "@/lib/learning/fsrs";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
  getEffectiveMaxTokens,
} from "@/lib/ai/provider-factory";
import {
  getStratifiedDocumentChunks,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import { ApiError } from "@/shared/api/route-handler";
import {
  canvasDiagramOutputSchema,
  canvasExpandOutputSchema,
  canvasSynthesizeOutputSchema,
  noteCardsSchema,
  type CanvasAiInput,
} from "./schemas";
import {
  buildCanvasDiagramPrompt,
  buildCanvasExpandPrompt,
  buildCanvasFlashcardsPrompt,
  buildCanvasSynthesizePrompt,
} from "./prompts";

export async function runCanvasAiAction(
  parsed: CanvasAiInput,
  abortSignal?: AbortSignal
): Promise<{
  status: number;
  body: Record<string, unknown>;
}> {
  const db = getDb();

  // Resolve fresh note contents and document snippets from DB when referenced
  const noteIds = Array.from(
    new Set(
      parsed.cards
        .map((c) => c.noteId)
        .filter((id): id is string => Boolean(id))
    )
  );
  const directDocIds = Array.from(
    new Set(
      parsed.cards
        .map((c) => c.documentId)
        .filter((id): id is string => Boolean(id))
    )
  );

  const dbNotes =
    noteIds.length > 0
      ? db
          .select({
            id: schema.notes.id,
            title: schema.notes.title,
            content: schema.notes.content,
            documentId: schema.notes.documentId,
          })
          .from(schema.notes)
          .where(inArray(schema.notes.id, noteIds))
          .all()
      : [];
  const noteMap = new Map(dbNotes.map((n) => [n.id, n]));

  const allReferencedDocIds = new Set<string>(directDocIds);
  for (const n of dbNotes) {
    if (n.documentId) allReferencedDocIds.add(n.documentId);
  }

  const dbDocs =
    allReferencedDocIds.size > 0
      ? db
          .select({
            id: schema.documents.id,
            title: schema.documents.title,
          })
          .from(schema.documents)
          .where(inArray(schema.documents.id, Array.from(allReferencedDocIds)))
          .all()
      : [];
  const docMap = new Map(dbDocs.map((d) => [d.id, d]));

  const cardSections: string[] = [];
  for (const card of parsed.cards) {
    const linkedNote = card.noteId ? noteMap.get(card.noteId) : undefined;
    const linkedDoc = card.documentId ? docMap.get(card.documentId) : undefined;
    const title =
      linkedNote?.title || linkedDoc?.title || card.title || `Card (${card.type})`;
    let body = linkedNote?.content || card.content || "";
    if (!body.trim() && linkedDoc) {
      const chunks = getStratifiedDocumentChunks(linkedDoc.id, 4);
      body = chunks.map((ch) => ch.content).join("\n\n");
    }
    if (!body.trim() && !title.trim()) continue;
    cardSections.push(
      `### [${card.type.toUpperCase()}] ${title}\n${truncateByBudget(body, 2200)}`
    );
  }

  if (cardSections.length === 0 && parsed.action !== "generate_diagram") {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Các thẻ đã chọn chưa có nội dung để AI phân tích."
        : "Selected cards have no content for AI to analyze."
    );
  }
  if (
    parsed.action === "generate_diagram" &&
    cardSections.length === 0 &&
    !parsed.focusPrompt.trim()
  ) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Hãy nhập mô tả sơ đồ hoặc chọn thẻ nguồn."
        : "Please enter a diagram prompt or select source cards."
    );
  }

  const cardsBlock = truncateByBudget(cardSections.join("\n\n---\n\n"), 14000);
  const profile = getLearnerProfile();
  const profilePrompt = buildLearnerProfilePrompt(profile, parsed.locale);

  const fastProvider = getActiveFastProvider();
  const provider =
    parsed.action === "synthesize" || parsed.action === "generate_diagram"
      ? getActiveChatProvider()
      : fastProvider;
  if (!provider) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI provider. Hãy thiết lập API key trong phần Cài đặt."
        : "No AI provider configured. Please configure an API key in Settings."
    );
  }
  const model = createLanguageModelFromConfig(provider);
  const repairModel =
    fastProvider && fastProvider !== provider
      ? createLanguageModelFromConfig(fastProvider)
      : model;
  const maxOutputTokens = getEffectiveMaxTokens(provider, 2048);

  if (parsed.action === "synthesize") {
    const prompt = buildCanvasSynthesizePrompt({
      locale: parsed.locale,
      canvasTitle: parsed.canvasTitle,
      focusPrompt: parsed.focusPrompt,
      profilePrompt,
      cardsBlock,
    });
    const result = await generateStructuredJson({
      model,
      repairModel,
      providerConfig: provider,
      prompt,
      schema: canvasSynthesizeOutputSchema,
      expectedType: "object",
      maxOutputTokens,
      abortSignal,
    });
    return {
      status: 200,
      body: {
        action: "synthesize",
        title: result.data.title,
        markdown: result.data.markdown,
        edgeLabel:
          result.data.edgeLabel ||
          (parsed.locale === "vi" ? "tổng hợp" : "synthesizes"),
      },
    };
  }

  if (parsed.action === "expand") {
    const prompt = buildCanvasExpandPrompt({
      locale: parsed.locale,
      canvasTitle: parsed.canvasTitle,
      count: Math.min(4, Math.max(2, parsed.count)),
      focusPrompt: parsed.focusPrompt,
      profilePrompt,
      cardsBlock,
    });
    const result = await generateStructuredJson({
      model,
      repairModel,
      providerConfig: provider,
      prompt,
      schema: canvasExpandOutputSchema,
      expectedType: "object",
      maxOutputTokens,
      abortSignal,
    });
    return {
      status: 200,
      body: {
        action: "expand",
        branches: result.data.branches,
      },
    };
  }

  if (parsed.action === "generate_diagram") {
    const prompt = buildCanvasDiagramPrompt({
      locale: parsed.locale,
      canvasTitle: parsed.canvasTitle,
      diagramType: parsed.diagramType,
      focusPrompt: parsed.focusPrompt,
      profilePrompt,
      cardsBlock,
    });
    const result = await generateStructuredJson({
      model,
      repairModel,
      providerConfig: provider,
      prompt,
      schema: canvasDiagramOutputSchema,
      expectedType: "object",
      maxOutputTokens: Math.max(maxOutputTokens, 2500),
      abortSignal,
    });
    return {
      status: 200,
      body: {
        action: "generate_diagram",
        diagramType: parsed.diagramType,
        direction: result.data.direction,
        nodes: result.data.nodes,
        edges: result.data.edges,
      },
    };
  }

  // generate_flashcards -> resolve targetDocumentId
  const resolvedDocId =
    parsed.targetDocumentId || Array.from(allReferencedDocIds)[0] || null;
  if (!resolvedDocId) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Hãy chọn một tài liệu đích để lưu bộ Flashcard FSRS."
        : "Please select a target document to store the generated FSRS flashcards."
    );
  }

  const targetDoc = db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, resolvedDocId))
    .get();
  if (!targetDoc) {
    throw new ApiError(404, "Target document not found");
  }

  const prompt = buildCanvasFlashcardsPrompt({
    locale: parsed.locale,
    canvasTitle: parsed.canvasTitle,
    count: parsed.count,
    focusPrompt: parsed.focusPrompt,
    profilePrompt,
    cardsBlock,
  });

  const generated = await generateStructuredJson({
    model,
    repairModel,
    providerConfig: provider,
    prompt,
    schema: noteCardsSchema,
    expectedType: "array",
    maxOutputTokens,
    abortSignal,
  });

  const now = Date.now();
  const fsrs = createInitialFsrsState(new Date(now));
  const created: Array<{
    id: string;
    front: string;
    back: string;
    cardType: string;
    documentId: string;
  }> = [];

  db.transaction((tx) => {
    for (const item of generated.data.slice(0, parsed.count)) {
      const id = createId("fc");
      const cardType =
        item.cardType === "cloze" || hasClozeSyntax(item.front) ? "cloze" : "qa";
      tx.insert(schema.flashcards)
        .values({
          id,
          documentId: resolvedDocId,
          highlightId: null,
          front: item.front,
          back: item.back,
          cardType,
          unitIndex: 1,
          unitLabel: parsed.canvasTitle || "Canvas",
          stability: fsrs.stability,
          difficulty: fsrs.difficulty,
          scheduledDays: fsrs.scheduledDays,
          reps: fsrs.reps,
          lapses: fsrs.lapses,
          learningSteps: fsrs.learningSteps,
          state: fsrs.state,
          dueAt: fsrs.dueAt,
          lastReviewAt: null,
          createdAt: now,
        })
        .run();
      created.push({
        id,
        front: item.front,
        back: item.back,
        cardType,
        documentId: resolvedDocId,
      });
    }
  });

  return {
    status: 201,
    body: {
      action: "generate_flashcards",
      count: created.length,
      documentId: resolvedDocId,
      flashcards: created,
    },
  };
}
