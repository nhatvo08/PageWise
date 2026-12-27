import { resolveAiTaskRuntime } from "@/features/settings/server";
import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
} from "@/lib/ai/provider-factory";
import {
  getStratifiedDocumentChunks,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { ApiError } from "@/shared/api/route-handler";
import type { CanvasAiInput } from "./schemas";

export type CanvasAiDb = ReturnType<typeof getDb>;
export type CanvasAiResponse = { status: number; body: Record<string, unknown> };
export type CanvasAiProviderConfig = NonNullable<
  ReturnType<typeof resolveAiTaskRuntime>["config"]
>;
export type CanvasAiModel = ReturnType<typeof createLanguageModelFromConfig>;

export function collectCanvasCardContext(
  db: CanvasAiDb,
  parsed: CanvasAiInput
) {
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
  return { cardsBlock, directDocIds, allReferencedDocIds };
}

export function resolveCanvasAiModels(
  directDocIds: string[],
  locale: CanvasAiInput["locale"]
) {
  const { config: provider, repairConfig: fastProvider } = resolveAiTaskRuntime(
    "canvasAi",
    {
      documentId: directDocIds.length === 1 ? directDocIds[0] : undefined,
      locale,
    }
  );
  if (!provider) {
    throw new ApiError(
      400,
      locale === "vi"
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
  return { provider, model, repairModel, maxOutputTokens };
}
