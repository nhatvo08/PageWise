import { and, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { extractBestMatchingSnippet, type RetrievedChunk } from "@/lib/ai/retrieval";
import type { ChatCitation, ChatMessageMeta, ChatMessagePart, ChatRequestInput } from "./schemas";
import { extractCitedUnitsFromText } from "./service-helpers";

interface PrepareChatPersistenceArgs {
  doc: typeof schema.documents.$inferSelect;
  allUniqueCitations: ChatCitation[];
  chunkByUnit: Map<number, RetrievedChunk>;
  parsed: ChatRequestInput;
  db: ReturnType<typeof getDb>;
  deactivateAssistantSiblingsParentId: string | null;
  assistantParentId: string | null;
  assistantBranchIndex: number;
}

export function prepareChatPersistence({
  doc, allUniqueCitations, chunkByUnit, parsed, db, deactivateAssistantSiblingsParentId,
  assistantParentId, assistantBranchIndex,
}: PrepareChatPersistenceArgs) {
  const assistantId = createId("msg");
  let persisted = false;
  const sqlite = getSqlite();

  const finalizeCitations = (text: string): ChatCitation[] => {
    const citedUnits = extractCitedUnitsFromText(text, doc.totalUnits);
    const verifiedCitations =
      citedUnits.size > 0
        ? allUniqueCitations.filter((c) => citedUnits.has(c.unitIndex))
        : allUniqueCitations.slice(0, 5);
    const baseCitations =
      verifiedCitations.length > 0
        ? verifiedCitations
        : allUniqueCitations.slice(0, 5);

    return baseCitations.map((c) => {
      const sourceChunk = chunkByUnit.get(c.unitIndex);
      if (!sourceChunk) return c;
      const refined = extractBestMatchingSnippet(
        sourceChunk.content,
        `${parsed.message} ${text.slice(0, 1200)}`,
        150
      );
      return refined ? { ...c, snippet: refined } : c;
    });
  };

  const persistAssistantMessage = (payload: {
    text: string;
    citations: ChatCitation[];
    parts: ChatMessagePart[];
    meta: ChatMessageMeta;
  }) => {
    if (persisted || (!payload.text.trim() && payload.parts.length === 0)) return;

    const persistTx = sqlite.transaction(() => {
      const sessionStillExists = db
        .select({ id: schema.chatSessions.id })
        .from(schema.chatSessions)
        .where(eq(schema.chatSessions.id, parsed.sessionId))
        .get();
      if (!sessionStillExists) return;
      if (deactivateAssistantSiblingsParentId) {
        db.update(schema.chatMessages)
          .set({ isActiveBranch: 0 })
          .where(
            and(
              eq(schema.chatMessages.sessionId, parsed.sessionId),
              eq(
                schema.chatMessages.parentMessageId,
                deactivateAssistantSiblingsParentId
              ),
              eq(schema.chatMessages.role, "assistant")
            )
          )
          .run();
      }
      db.insert(schema.chatMessages)
        .values({
          id: assistantId,
          sessionId: parsed.sessionId,
          role: "assistant",
          content: payload.text,
          citationsJson: JSON.stringify(payload.citations),
          partsJson: JSON.stringify(payload.parts),
          metaJson: JSON.stringify(payload.meta),
          parentMessageId: assistantParentId,
          branchIndex: assistantBranchIndex,
          isActiveBranch: 1,
          createdAt: Date.now(),
        })
        .run();
    });
    persistTx();
    persisted = true;
  };
  const isPersisted = () => persisted;

  return {
    sqlite, assistantId, finalizeCitations, persistAssistantMessage, isPersisted,
  };
}
