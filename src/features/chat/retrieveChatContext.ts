import { resolveAiTaskRuntime } from "@/features/settings/server";
import { parseRagSettings, resolveSetting } from "@/features/settings/server";
import { generateText } from "ai";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { combineAbortSignals } from "@/lib/ai/abort";
import {
  extractBestMatchingSnippet, formatTocOutline, getChunksForUnit, getChunksForUnitRange,
  getChunksMatchingSelection, hybridRetrieve, rewriteQueryWithHistory, truncateByBudget,
  type RetrievedChunk,
} from "@/lib/ai/retrieval";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import { buildDocumentMasteryPromptContext } from "@/lib/ai/mastery-context";
import { buildScaffoldPromptBlock } from "@/lib/learning/scaffold";
import {
  getUnitScaffoldSnapshot,
  recordLearningEvidence,
  resolveOrSeedUnitConcept,
} from "@/features/concepts/server";
import type { ChatCitation, ChatRequestInput } from "./schemas";
import { videoTask } from "./video-lesson";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import { prepareChatHistory } from "./prepareChatHistory";

interface RetrieveChatContextArgs {
  existingRows: ReturnType<typeof prepareChatHistory>["existingRows"];
  doc: Omit<typeof schema.documents.$inferSelect, "renderedJson">;
  parsed: ChatRequestInput;
  providerCfg: ResolvedProviderConfig;
  db: ReturnType<typeof getDb>;
  sessionRow: typeof schema.chatSessions.$inferSelect;
  abortSignal: AbortSignal | undefined;
}

export async function retrieveChatContext({ existingRows, doc, parsed, providerCfg, db, sessionRow, abortSignal }: RetrieveChatContextArgs) {
  const priorHistory = existingRows.slice(0, -1).map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.contextSnippet
      ? `[Excerpt: "${m.contextSnippet.slice(0, 220)}"]\n${m.content}`
      : m.content,
  }));

  const task = safeJsonParse<string[]>(doc.tagsJson, []).includes("youtube")
    ? videoTask(parsed.message, parsed.scope, parsed.locale) : null;
  const lessonOnly = task === "exercise" || task === "timeline";
  const rag = parseRagSettings(resolveSetting("ragSettings", { documentId: doc.id }).value);
  let searchQuery = parsed.message;
  if (rag.enableQueryRewrite && parsed.scope === "book" && !lessonOnly && priorHistory.length >= 2) {
    searchQuery = await rewriteQueryWithHistory({
      message: parsed.message,
      history: priorHistory,
      documentTitle: doc.title,
      locale: parsed.locale,
      documentId:doc.id,
    });
  }

  // Regenerate does not resend the original selection; recover the stored
  // excerpt so "selection" scope still retrieves the same passage.
  const lastStoredUser = [...existingRows]
    .reverse()
    .find((m) => m.role === "user");
  const storedSelectionSnippet = parsed.regenerate
    ? lastStoredUser?.contextSnippet || ""
    : "";
  const effectiveSelectedText =
    parsed.selectedText ||
    (parsed.scope === "selection" &&
    storedSelectionSnippet &&
    !/^\[(Ảnh đính kèm|Attached image)\]$/.test(storedSelectionSnippet)
      ? storedSelectionSnippet
      : "");

  let contextChunks: RetrievedChunk[] = [];
  if (parsed.scope === "unit") {
    contextChunks = getChunksForUnit(doc.id, parsed.currentUnit);
    if (contextChunks.length === 0) {
      contextChunks = await hybridRetrieve(doc.id, searchQuery, rag.retrievalLimit, {
        tuning: rag,
        expandNeighbors: rag.expandNeighbors,
        maxWithNeighbors: rag.retrievalLimit + 2,
      });
    }
  } else if (task === "timeline") {
    // A whole-video summary needs chronological coverage, not just keyword matches.
    contextChunks = getChunksForUnitRange(doc.id, 1, doc.totalUnits, 48);
  } else if (parsed.scope === "selection") {
    if (effectiveSelectedText.trim()) {
      contextChunks = getChunksMatchingSelection(
        doc.id,
        parsed.currentUnit,
        effectiveSelectedText,
        3
      );
    } else {
      // Defensive fallback if selection text is missing
      contextChunks = await hybridRetrieve(doc.id, searchQuery, rag.retrievalLimit, {
        tuning: rag,
        expandNeighbors: rag.expandNeighbors,
        maxWithNeighbors: rag.retrievalLimit + 2,
      });
    }
  } else {
    contextChunks = await hybridRetrieve(doc.id, searchQuery, rag.retrievalLimit, {
      tuning: rag,
      expandNeighbors: rag.expandNeighbors,
      maxWithNeighbors: rag.retrievalLimit + 3,
      enableRerank: rag.enableRerank,

    });
  }

  const chunkByUnit = new Map<number, RetrievedChunk>();
  for (const c of contextChunks) {
    if (!chunkByUnit.has(c.unitIndex)) {
      chunkByUnit.set(c.unitIndex, c);
    }
  }

  const allUniqueCitations: ChatCitation[] = Array.from(
    chunkByUnit.values()
  ).map((c) => ({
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
        Math.min(
          120000,
          Math.round(providerCfg.options.contextWindow * 4 * 0.35)
        )
      )
    : 24000;
  const contextBlock = task === "timeline" && rawContextBlock.length > ragCharBudget
    ? contextChunks.map(c => {
        const limit = Math.floor(ragCharBudget / contextChunks.length);
        const excerpt = ("[" + c.unitLabel + "] (unitIndex=" + c.unitIndex + ")\n" + c.content).slice(0, limit - 2);
        return excerpt.slice(0, excerpt.lastIndexOf("\n") > 55 ? excerpt.lastIndexOf("\n") : excerpt.length);
      }).join("\n\n")
    : truncateByBudget(rawContextBlock, ragCharBudget);

  const tocOutline = formatTocOutline(doc.tocJson, 22, parsed.locale);
  const tocBlock = tocOutline
    ? parsed.locale === "vi"
      ? `\n\nCẤU TRÚC MỤC LỤC TÀI LIỆU (tham khảo tổng quan):\n${tocOutline}`
      : `\n\nDOCUMENT OUTLINE (for structural orientation):\n${tocOutline}`
    : "";

  const unitFallbackLabel =
    parsed.locale === "vi"
      ? `Mục ${parsed.currentUnit}`
      : `Unit ${parsed.currentUnit}`;
  const selectionBlock = effectiveSelectedText
    ? parsed.locale === "vi"
      ? `\n\n[Đoạn văn bản người dùng đang bôi đen tại ${parsed.selectedUnitLabel || unitFallbackLabel}]:\n"""\n${effectiveSelectedText}\n"""`
      : `\n\n[User-highlighted passage at ${parsed.selectedUnitLabel || unitFallbackLabel}]:\n"""\n${effectiveSelectedText}\n"""`
    : "";

  let userNotesBlock = "";
  if (parsed.includeNotes) {
    const noteRows = db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.documentId, doc.id))
      .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
      .all();

    const highlightRows = db
      .select()
      .from(schema.highlights)
      .where(eq(schema.highlights.documentId, doc.id))
      .orderBy(desc(schema.highlights.updatedAt))
      .all();

    const noteLines: string[] = [];
    for (const n of noteRows.slice(0, 12)) {
      const loc = n.unitLabel ? ` (${n.unitLabel})` : "";
      const defaultTitle = parsed.locale === "vi" ? "Ghi chú" : "Note";
      const heading = n.title ? `${n.title}${loc}` : `${defaultTitle}${loc}`;
      noteLines.push(`- [${heading}]: ${n.content.slice(0, 500)}`);
    }
    for (const h of highlightRows.filter((x) => x.note.trim()).slice(0, 8)) {
      const noteLabel = parsed.locale === "vi" ? "Ghi chú" : "Note";
      noteLines.push(
        `- [Highlight ${h.unitLabel}]: "${h.selectedText.slice(0, 180)}" → ${noteLabel}: ${h.note.slice(0, 250)}`
      );
    }
    if (noteLines.length > 0) {
      const joined = truncateByBudget(noteLines.join("\n"), 3800);
      userNotesBlock =
        parsed.locale === "vi"
          ? `\n\nGHI CHÚ CÁ NHÂN CỦA NGƯỜI HỌC (hãy tham khảo để liên hệ hoặc nhẹ nhàng điều chỉnh hiểu nhầm nếu có):\n${joined}`
          : `\n\nLEARNER'S PERSONAL NOTES (connect to their notes or gently clarify misconceptions):\n${joined}`;
    }
  }

  const learnerProfileBlock = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );
  let masteryBlock = buildDocumentMasteryPromptContext(
    doc.id,
    parsed.locale,
    parsed.currentUnit
  );

  if (parsed.studyMode || parsed.escapeHatch) {
    try {
      const snap = getUnitScaffoldSnapshot(doc.id, parsed.currentUnit);
      if (parsed.escapeHatch) {
        const targetConceptId =
          snap.resolution.primaryConceptId ??
          resolveOrSeedUnitConcept(doc.id, parsed.currentUnit);
        recordLearningEvidence({
          conceptId: targetConceptId,
          documentId: doc.id,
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
  }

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
  if (existingRows.length > 12) {
    const agedRows = existingRows.slice(0, -10);
    const lastAged = agedRows[agedRows.length - 1];
    const alreadyThroughIdx = sessionRow.summaryThroughMessageId
      ? agedRows.findIndex((m) => m.id === sessionRow.summaryThroughMessageId)
      : -1;
    const unsummarized = agedRows.slice(alreadyThroughIdx + 1);

    const aiTask = resolveAiTaskRuntime("chatCompaction", { documentId: parsed.documentId, locale: parsed.locale });
    const fastCfg = aiTask.config;
    if (lastAged && unsummarized.length >= Number(aiTask.override.taskParams?.compactionThreshold??4) && !abortSignal?.aborted) {
      if (fastCfg) {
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
      }
    }
  }

  const rollingSummaryBlock = rollingSummary
    ? parsed.locale === "vi"
      ? `\n\nTÓM TẮT MẠCH HỘI THOẠI TRƯỚC ĐÓ TRONG PHIÊN NÀY:\n${rollingSummary}`
      : `\n\nEARLIER CONVERSATION MEMORY IN THIS SESSION:\n${rollingSummary}`
    : "";

  // A retrieved unit cut from the model context cannot be cited.
  if (task !== "timeline") {
    let offset = 0;
    const visible = new Set<number>();
    for (const [index, part] of rawParts.entries()) {
      if (offset + part.indexOf("\n") + 1 >= contextBlock.length) break;
      visible.add(contextChunks[index].unitIndex);
      offset += part.length + 2;
    }
    for (const unit of chunkByUnit.keys()) if (!visible.has(unit)) chunkByUnit.delete(unit);
  }
  return {
    allUniqueCitations, lessonOnly, learnerProfileBlock, masteryBlock, rollingSummaryBlock,
    tocBlock, contextBlock, selectionBlock, userNotesBlock, task, chunkByUnit,
  };
}
