import { resolveAiTaskRuntime } from "@/features/settings/server";
import { desc, inArray } from "drizzle-orm";
import { generateText } from "ai";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { createInitialFsrsState } from "@/lib/learning/fsrs";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import {
  createLanguageModelFromConfig,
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
  crossDocCardsSchema,
  type CrossDocAiInput,
} from "./schemas";
import {
  buildCrossDocFlashcardsPrompt,
  buildCrossDocSynthesizePrompt,
} from "./prompts";

type DbClient = ReturnType<typeof getDb>;
type SelectedNoteRow = typeof schema.notes.$inferSelect;
type ModelInstance = ReturnType<typeof createLanguageModelFromConfig>;
type ProviderConfig = NonNullable<
  ReturnType<typeof resolveAiTaskRuntime>["config"]
>;

interface CrossDocDocRow {
  id: string;
  title: string;
  totalUnits: number;
}

function loadCrossDocSources(db: DbClient, parsed: CrossDocAiInput) {
  const uniqueNoteIds = Array.from(new Set(parsed.noteIds));
  const uniqueDocIds = Array.from(new Set(parsed.documentIds));

  const selectedNotes =
    uniqueNoteIds.length > 0
      ? db
          .select()
          .from(schema.notes)
          .where(inArray(schema.notes.id, uniqueNoteIds))
          .orderBy(desc(schema.notes.updatedAt))
          .all()
      : [];

  const referencedDocIds = new Set<string>(uniqueDocIds);
  for (const n of selectedNotes) {
    if (n.documentId) {
      referencedDocIds.add(n.documentId);
    }
  }

  const docs: CrossDocDocRow[] =
    referencedDocIds.size > 0
      ? db
          .select({
            id: schema.documents.id,
            title: schema.documents.title,
            totalUnits: schema.documents.totalUnits,
          })
          .from(schema.documents)
          .where(inArray(schema.documents.id, Array.from(referencedDocIds)))
          .all()
      : [];

  const docMap = new Map(docs.map((d) => [d.id, d]));
  const nonEmptyNotes = selectedNotes.filter((n) => n.content.trim().length > 0);
  const validDirectDocCount = uniqueDocIds.filter((id) => docMap.has(id)).length;

  if (
    nonEmptyNotes.length + validDirectDocCount < 2 ||
    (parsed.action === "interleaved_flashcards" && docs.length === 0)
  ) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Cần chọn ít nhất 2 ghi chú (có nội dung) hoặc tài liệu hợp lệ (tạo Flashcard cần ít nhất 1 tài liệu liên kết)."
        : "Please select at least 2 valid non-empty notes or documents (flashcards require at least 1 linked document)."
    );
  }

  return { docs, docMap, nonEmptyNotes, uniqueDocIds };
}

function buildCrossDocSourceBlocks(
  nonEmptyNotes: SelectedNoteRow[],
  uniqueDocIds: string[],
  docMap: Map<string, CrossDocDocRow>,
  locale: CrossDocAiInput["locale"]
): string[] {
  const sourceBlocks: string[] = [];

  for (const note of nonEmptyNotes) {
    const docTitle = note.documentId
      ? docMap.get(note.documentId)?.title || note.documentId
      : locale === "vi"
        ? "Ghi chú độc lập (Vault)"
        : "Standalone Vault Note";
    const loc = note.unitLabel
      ? `${note.unitLabel} (unitIndex=${note.unitIndex ?? 1})`
      : locale === "vi"
        ? "Ghi chú Vault"
        : "Vault Note";
    sourceBlocks.push(
      `=== NOTE [${docTitle}${note.documentId ? ` | documentId=${note.documentId}` : ""} | ${loc}]${note.title ? ` — ${note.title}` : ""} ===\n${note.content.slice(0, 2200)}`
    );
  }

  for (const docId of uniqueDocIds) {
    const doc = docMap.get(docId);
    if (!doc) continue;
    const chunks = getStratifiedDocumentChunks(docId, 5);
    if (chunks.length === 0) continue;
    const excerpt = chunks
      .map(
        (c) =>
          `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content.slice(0, 750)}`
      )
      .join("\n\n");
    sourceBlocks.push(
      `=== DOCUMENT EXCERPTS [${doc.title} | documentId=${doc.id}] ===\n${excerpt}`
    );
  }

  if (sourceBlocks.length === 0) {
    throw new ApiError(
      400,
      locale === "vi"
        ? "Không tìm thấy nội dung từ các ghi chú/tài liệu đã chọn."
        : "No readable content found in the selected notes or documents."
    );
  }

  return sourceBlocks;
}

async function runCompareSynthesizeAction(params: {
  parsed: CrossDocAiInput;
  profilePrompt: string;
  sourcesBlock: string;
  sourceCount: number;
  documentCount: number;
  model: ModelInstance;
  providerCfg: ProviderConfig;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const prompt = buildCrossDocSynthesizePrompt({
    locale: params.parsed.locale,
    focusTopic: params.parsed.focusTopic,
    profilePrompt: params.profilePrompt,
    sourcesBlock: params.sourcesBlock,
  });

  const result = await generateText({
    maxRetries: 0,
    model: params.model,
    prompt,
    temperature: 0.35,
    maxOutputTokens: getEffectiveMaxTokens(params.providerCfg, 2800),
  });

  return {
    status: 200,
    body: {
      action: "compare_synthesize",
      markdown: result.text.trim(),
      sourceCount: params.sourceCount,
      documentCount: params.documentCount,
    },
  };
}

async function runInterleavedFlashcardsAction(params: {
  db: DbClient;
  parsed: CrossDocAiInput;
  docs: CrossDocDocRow[];
  docMap: Map<string, CrossDocDocRow>;
  profilePrompt: string;
  sourcesBlock: string;
  model: ModelInstance;
  repairModel: ModelInstance;
  providerCfg: ProviderConfig;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const { db, parsed, docs, docMap, profilePrompt, sourcesBlock, model, repairModel, providerCfg } =
    params;
  const docCatalog = docs
    .map((d) => `- ${d.id}: "${d.title}" (1..${Math.max(1, d.totalUnits)})`)
    .join("\n");

  const prompt = buildCrossDocFlashcardsPrompt({
    locale: parsed.locale,
    count: parsed.count,
    focusTopic: parsed.focusTopic,
    profilePrompt,
    docCatalog,
    sourcesBlock,
  });

  const { data: generated } = await generateStructuredJson({
    model,
    repairModel,
    providerConfig: providerCfg,
    prompt,
    schema: crossDocCardsSchema,
    expectedType: "array",
    temperature: 0.35,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 2400),
  });

  const now = Date.now();
  const initialFsrs = createInitialFsrsState(new Date(now));
  const fallbackDoc = docs[0];
  const inserted = [];
  const seenFronts = new Set<string>();

  for (const item of generated.slice(0, parsed.count)) {
    const normFront = item.front.trim().toLowerCase();
    if (!normFront || seenFronts.has(normFront)) continue;
    seenFronts.add(normFront);

    const targetDoc =
      (item.documentId && docMap.get(item.documentId)) || fallbackDoc;
    const unitIndex = Math.max(
      1,
      Math.min(Math.max(1, targetDoc.totalUnits), item.unitIndex || 1)
    );
    const unitLabel =
      item.unitLabel.trim() ||
      (parsed.locale === "vi" ? `Mục ${unitIndex}` : `Unit ${unitIndex}`);
    const cardType =
      item.cardType === "cloze" || hasClozeSyntax(item.front) ? "cloze" : "qa";

    const record = {
      id: createId("card"),
      documentId: targetDoc.id,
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
    body: {
      action: "interleaved_flashcards",
      flashcards: inserted,
      documentCount: docs.length,
    },
  };
}

export async function runCrossDocAiAction(parsed: CrossDocAiInput): Promise<{
  status: number;
  body: Record<string, unknown>;
}> {
  const db = getDb();
  const { docs, docMap, nonEmptyNotes, uniqueDocIds } = loadCrossDocSources(
    db,
    parsed
  );

  const aiTask = resolveAiTaskRuntime("crossDocSynthesis", { locale: parsed.locale });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key hoặc Custom Base URL."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const sourceBlocks = buildCrossDocSourceBlocks(
    nonEmptyNotes,
    uniqueDocIds,
    docMap,
    parsed.locale
  );

  const sourcesBlock = truncateByBudget(sourceBlocks.join("\n\n"), 18_000);
  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );
  const model = createLanguageModelFromConfig(providerCfg);
  const fastCfg = aiTask.repairConfig;
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

  if (parsed.action === "compare_synthesize") {
    return runCompareSynthesizeAction({
      parsed,
      profilePrompt,
      sourcesBlock,
      sourceCount: sourceBlocks.length,
      documentCount: docs.length,
      model,
      providerCfg,
    });
  }

  return runInterleavedFlashcardsAction({
    db,
    parsed,
    docs,
    docMap,
    profilePrompt,
    sourcesBlock,
    model,
    repairModel,
    providerCfg,
  });
}
