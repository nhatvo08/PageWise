import { parseRagSettings, resolveSetting } from "@/features/settings/server";
import { contextProviderRegistry } from "@/core";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import { formatTocOutline, rewriteQueryWithHistory } from "@/lib/ai/retrieval";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import "@/lib/ai/study-signals-context";
import type { ChatRequestInput } from "./schemas";
import { videoTask } from "./video-lesson";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import { prepareChatHistory } from "./prepareChatHistory";
import {
  buildContextAndCitations,
  buildMasteryAndScaffoldBlock,
  buildUserNotesBlock,
  fetchChatContextChunks,
  updateRollingSummaryIfNeeded,
} from "./retrieveChatContextHelpers";

interface RetrieveChatContextArgs {
  existingRows: ReturnType<typeof prepareChatHistory>["existingRows"];
  doc: Omit<typeof schema.documents.$inferSelect, "renderedJson">;
  parsed: ChatRequestInput;
  providerCfg: ResolvedProviderConfig;
  db: ReturnType<typeof getDb>;
  sessionRow: typeof schema.chatSessions.$inferSelect;
  abortSignal: AbortSignal | undefined;
}

function resolveEffectiveSelectedText(
  existingRows: RetrieveChatContextArgs["existingRows"],
  parsed: ChatRequestInput
): string {
  // Regenerate does not resend the original selection; recover the stored
  // excerpt so "selection" scope still retrieves the same passage.
  if (parsed.selectedText) return parsed.selectedText;
  if (parsed.scope !== "selection") return "";
  const lastStoredUser = [...existingRows].reverse().find((m) => m.role === "user");
  const storedSelectionSnippet = parsed.regenerate
    ? lastStoredUser?.contextSnippet || ""
    : "";
  if (
    storedSelectionSnippet &&
    !/^\[(Ảnh đính kèm|Attached image)\]$/.test(storedSelectionSnippet)
  ) {
    return storedSelectionSnippet;
  }
  return "";
}

export async function retrieveChatContext({
  existingRows, doc, parsed, providerCfg, db, sessionRow, abortSignal,
}: RetrieveChatContextArgs) {
  const priorHistory = existingRows.slice(0, -1).map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.contextSnippet
      ? `[Excerpt: "${m.contextSnippet.slice(0, 220)}"]\n${m.content}`
      : m.content,
  }));

  const task = safeJsonParse<string[]>(doc.tagsJson, []).includes("youtube")
    ? videoTask(parsed.message, parsed.scope, parsed.locale)
    : null;
  const lessonOnly = task === "exercise" || task === "timeline";
  const rag = parseRagSettings(resolveSetting("ragSettings", { documentId: doc.id }).value);
  let searchQuery = parsed.message;
  if (rag.enableQueryRewrite && parsed.scope === "book" && !lessonOnly && priorHistory.length >= 2) {
    searchQuery = await rewriteQueryWithHistory({
      message: parsed.message,
      history: priorHistory,
      documentTitle: doc.title,
      locale: parsed.locale,
      documentId: doc.id,
    });
  }

  const effectiveSelectedText = resolveEffectiveSelectedText(existingRows, parsed);
  const contextChunks = await fetchChatContextChunks({
    doc,
    parsed,
    rag,
    task,
    searchQuery,
    effectiveSelectedText,
  });
  const { allUniqueCitations, chunkByUnit, contextBlock } = buildContextAndCitations({
    contextChunks,
    searchQuery,
    providerCfg,
    task,
  });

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

  const userNotesBlock = parsed.includeNotes
    ? buildUserNotesBlock(db, doc.id, parsed.locale)
    : "";
  const learnerProfileBlock = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );
  let masteryBlock = buildMasteryAndScaffoldBlock(doc.id, parsed);
  try {
    const ctxProviders = [
      ...contextProviderRegistry.filter(
        (p) => p.surfaces.includes("all") || p.surfaces.includes("reader")
      ),
    ].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
    const providerInput = {
      documentId: doc.id,
      currentUnit: parsed.currentUnit,
      locale: parsed.locale,
    };
    for (const provider of ctxProviders) {
      if (provider.isEnabled && !provider.isEnabled(providerInput)) continue;
      const chunk = await provider.resolve(providerInput);
      if (typeof chunk === "string" && chunk.trim()) {
        masteryBlock = `${masteryBlock}${chunk}`;
      }
    }
  } catch {
    // Non-fatal: never interrupt chat context assembly
  }

  const rollingSummary = await updateRollingSummaryIfNeeded({
    existingRows,
    parsed,
    db,
    sessionRow,
    abortSignal,
  });
  const rollingSummaryBlock = rollingSummary
    ? parsed.locale === "vi"
      ? `\n\nTÓM TẮT MẠCH HỘI THOẠI TRƯỚC ĐÓ TRONG PHIÊN NÀY:\n${rollingSummary}`
      : `\n\nEARLIER CONVERSATION MEMORY IN THIS SESSION:\n${rollingSummary}`
    : "";

  return {
    allUniqueCitations, lessonOnly, learnerProfileBlock, masteryBlock, rollingSummaryBlock,
    tocBlock, contextBlock, selectionBlock, userNotesBlock, task, chunkByUnit,
  };
}
