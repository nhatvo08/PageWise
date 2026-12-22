import { and, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { type ChatCitation, type ChatMessageMeta, type ChatMessagePart } from "@/features/chat/server";
import type { StandaloneStreamRequestInput } from "./schemas";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import { prepareSessionHistory } from "./prepareSessionHistory";

interface PrepareSessionPersistenceArgs {
  providerCfg: ResolvedProviderConfig;
  parsed: StandaloneStreamRequestInput;
  sqlite: ReturnType<typeof getSqlite>;
  db: ReturnType<typeof getDb>;
  deactivateAssistantSiblingsParentId: string | null;
  assistantId: string;
  assistantParentId: string | null;
  assistantBranchIndex: number;
  assistantIsActive: number;
  pendingUserRow: ReturnType<typeof prepareSessionHistory>["pendingUserRow"];
  autoTitle: string | null;
  sessionRow: typeof schema.chatSessions.$inferSelect;
  previousActiveUserSiblingId: string | null;
}

export function prepareSessionPersistence({
  providerCfg, parsed, sqlite, db, deactivateAssistantSiblingsParentId, assistantId,
  assistantParentId, assistantBranchIndex, assistantIsActive, pendingUserRow, autoTitle,
  sessionRow, previousActiveUserSiblingId,
}: PrepareSessionPersistenceArgs) {
  let persisted = false;
  const persistAssistantMessage = (payload: {
    text: string;
    citations: ChatCitation[];
    parts: ChatMessagePart[];
    meta: ChatMessageMeta;
  }) => {
    if (persisted || (!payload.text.trim() && payload.parts.length === 0)) return;

    const enrichedMeta: ChatMessageMeta = {
      ...payload.meta,
      providerId: providerCfg.id,
      ...(parsed.compareGroupId
        ? {
            compareGroupId: parsed.compareGroupId,
            compareSlot: parsed.compareSlot ?? "A",
          }
        : {}),
    };

    const persistTx = sqlite.transaction(() => {
      // A session may have been deleted while this run was in flight.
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
          contextSnippet: null,
          imageDataUrl: null,
          citationsJson: JSON.stringify(payload.citations),
          partsJson: JSON.stringify(payload.parts),
          metaJson: JSON.stringify(enrichedMeta),
          attachmentsJson: "[]",
          parentMessageId: assistantParentId,
          branchIndex: assistantBranchIndex,
          isActiveBranch: assistantIsActive,
          createdAt: Date.now(),
        })
        .run();

      db.update(schema.chatSessions)
        .set({ updatedAt: Date.now() })
        .where(eq(schema.chatSessions.id, parsed.sessionId))
        .run();
    });

    persistTx();
    persisted = true;
  };

  const cleanupFailedUser = () => {
    if (persisted || parsed.compareGroupId || parsed.regenerate || !pendingUserRow) {
      return;
    }
    try {
      sqlite.transaction(() => {
        db.delete(schema.chatMessages)
          .where(eq(schema.chatMessages.id, pendingUserRow.id))
          .run();
        if (autoTitle) {
          db.update(schema.chatSessions)
            .set({ title: sessionRow.title })
            .where(and(
              eq(schema.chatSessions.id, parsed.sessionId),
              eq(schema.chatSessions.title, autoTitle)
            ))
            .run();
        }
        if (previousActiveUserSiblingId) {
          db.update(schema.chatMessages)
            .set({ isActiveBranch: 1 })
            .where(eq(schema.chatMessages.id, previousActiveUserSiblingId))
            .run();
        }
      })();
    } catch {
      // ignore cleanup error
    }
  };

  return { persistAssistantMessage, cleanupFailedUser };
}
