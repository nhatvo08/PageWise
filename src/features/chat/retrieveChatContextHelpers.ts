import { resolveAiTaskRuntime, type parseRagSettings } from "@/features/settings/server";
import { generateText } from "ai";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createLanguageModelFromConfig, type ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import { combineAbortSignals } from "@/lib/ai/abort";
import {
  extractBestMatchingSnippet,
  getChunksForUnit,
  getChunksForUnitRange,
  getChunksMatchingSelection,
  hybridRetrieve,
  truncateByBudget,
  type RetrievedChunk,
} from "@/lib/ai/retrieval";
import { buildDocumentMasteryPromptContext } from "@/lib/ai/mastery-context";
import { buildScaffoldPromptBlock } from "@/lib/learning/scaffold";
import {
  getUnitScaffoldSnapshot,
  recordLearningEvidence,
  resolveOrSeedUnitConcept,
} from "@/features/concepts/server";
import type { ChatCitation, ChatRequestInput } from "./schemas";
import type { videoTask } from "./video-lesson";
import type { prepareChatHistory } from "./prepareChatHistory";

type RagTuning = ReturnType<typeof parseRagSettings>;
type ExistingRows = ReturnType<typeof prepareChatHistory>["existingRows"];

export async function fetchChatContextChunks(opts: {
  doc: Omit<typeof schema.documents.$inferSelect, "renderedJson">;
  parsed: ChatRequestInput;
  rag: RagTuning;
  task: ReturnType<typeof videoTask>;
  searchQuery: string;
  effectiveSelectedText: string;
}): Promise<RetrievedChunk[]> {
  const { doc, parsed, rag, task, searchQuery, effectiveSelectedText } = opts;
  if (parsed.scope === "unit") {
    const unitChunks = getChunksForUnit(doc.id, parsed.currentUnit);
    if (unitChunks.length > 0) return unitChunks;
    return hybridRetrieve(doc.id, searchQuery, rag.retrievalLimit, {
      tuning: rag,
      expandNeighbors: rag.expandNeighbors,
      maxWithNeighbors: rag.retrievalLimit + 2,
    });
  }
  if (task === "timeline") {
    // A whole-video summary needs chronological coverage, not just keyword matches.
    return getChunksForUnitRange(doc.id, 1, doc.totalUnits, 48);
  }
  if (parsed.scope === "selection") {
    if (effectiveSelectedText.trim()) {
      return getChunksMatchingSelection(
        doc.id,
        parsed.currentUnit,
        effectiveSelectedText,
        3
      );
    }
    // Defensive fallback if selection text is missing
    return hybridRetrieve(doc.id, searchQuery, rag.retrievalLimit, {
      tuning: rag,
      expandNeighbors: rag.expandNeighbors,
      maxWithNeighbors: rag.retrievalLimit + 2,
    });
  }
  return hybridRetrieve(doc.id, searchQuery, rag.retrievalLimit, {
    tuning: rag,
    expandNeighbors: rag.expandNeighbors,
    maxWithNeighbors: rag.retrievalLimit + 3,
    enableRerank: rag.enableRerank,
  });
}

export function buildContextAndCitations(opts: {
  contextChunks: RetrievedChunk[];
  searchQuery: string;
  providerCfg: ResolvedProviderConfig;
  task: ReturnType<typeof videoTask>;
}) {
  const { contextChunks, searchQuery, providerCfg, task } = opts;
  const chunkByUnit = new Map<number, RetrievedChunk>();
  for (const c of contextChunks) {
    if (!chunkByUnit.has(c.unitIndex)) {
      chunkByUnit.set(c.unitIndex, c);
    }
  }

  const allUniqueCitations: ChatCitation[] = Array.from(chunkByUnit.values()).map((c) => ({
    unitIndex: c.unitIndex,
    unitLabel: c.unitLabel,
    heading: c.heading || "",
    snippet:
      c.anchorSnippet ||
      extractBestMatchingSnippet(c.content, searchQuery, 150) ||
      c.content.slice(0, 180),
  }));

  const rawParts = contextChunks.map(
    (c) =>
      `--- [${c.unitLabel}] (unitIndex=${c.unitIndex}${c.heading ? `, heading="${c.heading}"` : ""}) ---\n${c.content}`
  );
  const rawContextBlock = rawParts.join("\n\n");
  const ragCharBudget = providerCfg.options?.contextWindow
    ? Math.max(
        6000,
        Math.min(120000, Math.round(providerCfg.options.contextWindow * 4 * 0.35))
      )
    : 24000;
  const contextBlock =
    task === "timeline" && rawContextBlock.length > ragCharBudget
      ? contextChunks
          .map((c) => {
            const limit = Math.floor(ragCharBudget / contextChunks.length);
            const excerpt = (
              "[" + c.unitLabel + "] (unitIndex=" + c.unitIndex + ")\n" + c.content
            ).slice(0, limit - 2);
            return excerpt.slice(
              0,
              excerpt.lastIndexOf("\n") > 55 ? excerpt.lastIndexOf("\n") : excerpt.length
            );
          })
          .join("\n\n")
      : truncateByBudget(rawContextBlock, ragCharBudget);

  // A retrieved unit cut from the model context cannot be cited.
  if (task !== "timeline") {
    let offset = 0;
    const visible = new Set<number>();
    for (const [index, part] of rawParts.entries()) {
      if (offset + part.indexOf("\n") + 1 >= contextBlock.length) break;
      visible.add(contextChunks[index].unitIndex);
      offset += part.length + 2;
    }
    for (const unit of chunkByUnit.keys()) {
      if (!visible.has(unit)) chunkByUnit.delete(unit);
    }
  }

  return { allUniqueCitations, chunkByUnit, contextBlock };
}

export function buildUserNotesBlock(
  db: ReturnType<typeof getDb>,
  docId: string,
  locale: "vi" | "en"
): string {
  const noteRows = db
    .select()
    .from(schema.notes)
    .where(eq(schema.notes.documentId, docId))
    .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
    .all();

  const highlightRows = db
    .select()
    .from(schema.highlights)
    .where(eq(schema.highlights.documentId, docId))
    .orderBy(desc(schema.highlights.updatedAt))
    .all();

  const defaultTitle = locale === "vi" ? "Ghi chú" : "Note";
  const noteLines: string[] = [];
  for (const n of noteRows.slice(0, 12)) {
    const loc = n.unitLabel ? ` (${n.unitLabel})` : "";
    const heading = n.title ? `${n.title}${loc}` : `${defaultTitle}${loc}`;
    noteLines.push(`- [${heading}]: ${n.content.slice(0, 500)}`);
  }
  for (const h of highlightRows.filter((x) => x.note.trim()).slice(0, 8)) {
    noteLines.push(
      `- [Highlight ${h.unitLabel}]: "${h.selectedText.slice(0, 180)}" → ${defaultTitle}: ${h.note.slice(0, 250)}`
    );
  }
  if (noteLines.length === 0) return "";
  const joined = truncateByBudget(noteLines.join("\n"), 3800);
  return locale === "vi"
    ? `\n\nGHI CHÚ CÁ NHÂN CỦA NGƯỜI HỌC (hãy tham khảo để liên hệ hoặc nhẹ nhàng điều chỉnh hiểu nhầm nếu có):\n${joined}`
    : `\n\nLEARNER'S PERSONAL NOTES (connect to their notes or gently clarify misconceptions):\n${joined}`;
}

export function buildMasteryAndScaffoldBlock(
  docId: string,
  parsed: ChatRequestInput
): string {
  let masteryBlock = buildDocumentMasteryPromptContext(
    docId,
    parsed.locale,
    parsed.currentUnit
  );

  if (!parsed.studyMode && !parsed.escapeHatch) return masteryBlock;
  try {
    const snap = getUnitScaffoldSnapshot(docId, parsed.currentUnit);
    if (parsed.escapeHatch) {
      const targetConceptId =
        snap.resolution.primaryConceptId ??
        resolveOrSeedUnitConcept(docId, parsed.currentUnit);
      recordLearningEvidence({
        conceptId: targetConceptId,
        documentId: docId,
        eventType: "escape_hatch",
        assisted: true,
        metadata: { unitIndex: parsed.currentUnit, source: "reader_chat" },
      });
    }
    const scaffoldBlock = buildScaffoldPromptBlock({
      locale: parsed.locale,
      scaffoldLevel: snap.resolution.scaffoldLevel,
      learningMode: snap.learningMode,
      retrievalFirst: Boolean(parsed.studyMode) && parsed.mode !== "general",
      escapeHatch: Boolean(parsed.escapeHatch),
      unitConcepts: snap.unitConcepts,
      activeMisconceptions: snap.activeMisconceptions,
      confusablePairs: snap.confusablePairs,
    });
    if (scaffoldBlock) {
      masteryBlock = `${masteryBlock}${scaffoldBlock}`;
    }
  } catch {
    // Non-fatal: never block chat if concept scaffolding lookup fails
  }
  return masteryBlock;
}

export async function updateRollingSummaryIfNeeded(opts: {
  existingRows: ExistingRows;
  parsed: ChatRequestInput;
  db: ReturnType<typeof getDb>;
  sessionRow: typeof schema.chatSessions.$inferSelect;
  abortSignal: AbortSignal | undefined;
}): Promise<string> {
  const { existingRows, parsed, db, sessionRow, abortSignal } = opts;
  // Rolling Session Summary: compress aged messages (>12 turns) into chat_sessions.rolling_summary
  // Guard against branch divergence: if summaryThroughMessageId is not on the
  // active branch's aged chain, discard the stale abandoned-branch summary.
  let rollingSummary = sessionRow.rollingSummary || "";
  if (
    sessionRow.summaryThroughMessageId &&
    !existingRows.some((m) => m.id === sessionRow.summaryThroughMessageId)
  ) {
    rollingSummary = "";
  }
  if (existingRows.length <= 12) return rollingSummary;

  const agedRows = existingRows.slice(0, -10);
  const lastAged = agedRows[agedRows.length - 1];
  const alreadyThroughIdx = sessionRow.summaryThroughMessageId
    ? agedRows.findIndex((m) => m.id === sessionRow.summaryThroughMessageId)
    : -1;
  const unsummarized = agedRows.slice(alreadyThroughIdx + 1);

  const aiTask = resolveAiTaskRuntime("chatCompaction", {
    documentId: parsed.documentId,
    locale: parsed.locale,
  });
  const fastCfg = aiTask.config;
  const threshold = Number(aiTask.override.taskParams?.compactionThreshold ?? 4);
  if (!lastAged || unsummarized.length < threshold || abortSignal?.aborted || !fastCfg) {
    return rollingSummary;
  }

  try {
    const fastModel = createLanguageModelFromConfig(fastCfg);
    const transcript = unsummarized
      .map((m) => `${m.role === "user" ? "Learner" : "Tutor"}: ${m.content.slice(0, 320)}`)
      .join("\n")
      .slice(0, 4500);
    const sumRes = await generateText({
      maxRetries: 0,
      model: fastModel,
      temperature: 0.2,
      maxOutputTokens: 320,
      abortSignal: combineAbortSignals(abortSignal, 12_000),
      prompt: `Update the concise study-session memory (<= 180 words, same language as conversation) capturing: key topics discussed, analogies that worked, and any misconceptions/gaps the learner still has.

PREVIOUS MEMORY:
${rollingSummary || "(none)"}

NEW EXCHANGES TO FOLD IN:
${transcript}`,
    });
    const nextSummary = sumRes.text.trim().slice(0, 1400);
    if (nextSummary) {
      rollingSummary = nextSummary;
      db.update(schema.chatSessions)
        .set({
          rollingSummary: nextSummary,
          summaryThroughMessageId: lastAged.id,
        })
        .where(eq(schema.chatSessions.id, parsed.sessionId))
        .run();
    }
  } catch {
    // Non-fatal: continue with existing rollingSummary
  }
  return rollingSummary;
}
