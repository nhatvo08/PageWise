import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { createInitialFsrsState } from "@/lib/learning/fsrs";
import { hasClozeSyntax } from "@/lib/learning/cloze";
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
import {
  collectCanvasCardContext,
  resolveCanvasAiModels,
  type CanvasAiDb,
  type CanvasAiModel,
  type CanvasAiProviderConfig,
  type CanvasAiResponse,
} from "./canvas-ai-serviceHelpers";

interface CanvasAiActionContext {
  db: CanvasAiDb;
  parsed: CanvasAiInput;
  cardsBlock: string;
  profilePrompt: string;
  allReferencedDocIds: Set<string>;
  provider: CanvasAiProviderConfig;
  model: CanvasAiModel;
  repairModel: CanvasAiModel;
  maxOutputTokens: number;
  abortSignal?: AbortSignal;
}

async function runSynthesizeAction(
  ctx: CanvasAiActionContext
): Promise<CanvasAiResponse> {
  const { parsed, profilePrompt, cardsBlock, model, repairModel, provider, maxOutputTokens, abortSignal } = ctx;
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

async function runExpandAction(
  ctx: CanvasAiActionContext
): Promise<CanvasAiResponse> {
  const { parsed, profilePrompt, cardsBlock, model, repairModel, provider, maxOutputTokens, abortSignal } = ctx;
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

async function runGenerateDiagramAction(
  ctx: CanvasAiActionContext
): Promise<CanvasAiResponse> {
  const { parsed, profilePrompt, cardsBlock, model, repairModel, provider, maxOutputTokens, abortSignal } = ctx;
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

async function runGenerateFlashcardsAction(
  ctx: CanvasAiActionContext
): Promise<CanvasAiResponse> {
  const { db, parsed, allReferencedDocIds, profilePrompt, cardsBlock, model, repairModel, provider, maxOutputTokens, abortSignal } = ctx;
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

const CANVAS_AI_HANDLERS: Record<
  CanvasAiInput["action"],
  (ctx: CanvasAiActionContext) => Promise<CanvasAiResponse>
> = {
  synthesize: runSynthesizeAction,
  expand: runExpandAction,
  generate_diagram: runGenerateDiagramAction,
  generate_flashcards: runGenerateFlashcardsAction,
};

export async function runCanvasAiAction(
  parsed: CanvasAiInput,
  abortSignal?: AbortSignal
): Promise<CanvasAiResponse> {
  const db = getDb();
  const { cardsBlock, directDocIds, allReferencedDocIds } =
    collectCanvasCardContext(db, parsed);
  const profile = getLearnerProfile();
  const profilePrompt = buildLearnerProfilePrompt(profile, parsed.locale);
  const { provider, model, repairModel, maxOutputTokens } =
    resolveCanvasAiModels(directDocIds, parsed.locale);

  const handler = CANVAS_AI_HANDLERS[parsed.action];
  return handler({
    db,
    parsed,
    cardsBlock,
    profilePrompt,
    allReferencedDocIds,
    provider,
    model,
    repairModel,
    maxOutputTokens,
    abortSignal,
  });
}
