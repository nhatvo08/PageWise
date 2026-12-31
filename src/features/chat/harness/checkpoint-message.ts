import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import type { ChatMessagePart } from "../types";
import type { RunCheckpointRecord } from "./run-checkpoint-service";

export function loadAssistantMessageParts(checkpoint: RunCheckpointRecord): {
  parts: ChatMessagePart[];
  exists: boolean;
} {
  const db = getDb();
  const isCourse = checkpoint.surface === "course";
  const row = isCourse
    ? db
        .select({ partsJson: schema.courseChatMessages.partsJson })
        .from(schema.courseChatMessages)
        .where(
          and(
            eq(schema.courseChatMessages.sessionId, checkpoint.sessionId),
            eq(schema.courseChatMessages.id, checkpoint.assistantMessageId),
            eq(schema.courseChatMessages.role, "assistant")
          )
        )
        .get()
    : db
        .select({ partsJson: schema.chatMessages.partsJson })
        .from(schema.chatMessages)
        .where(
          and(
            eq(schema.chatMessages.sessionId, checkpoint.sessionId),
            eq(schema.chatMessages.id, checkpoint.assistantMessageId),
            eq(schema.chatMessages.role, "assistant")
          )
        )
        .get();
  if (!row) return { parts: [], exists: false };
  return { parts: safeJsonParse<ChatMessagePart[]>(row.partsJson, []), exists: true };
}

export function saveAssistantMessageParts(
  checkpoint: RunCheckpointRecord,
  parts: ChatMessagePart[]
): void {
  const db = getDb();
  const partsJson = JSON.stringify(parts);
  if (checkpoint.surface === "course") {
    db.update(schema.courseChatMessages)
      .set({ partsJson })
      .where(eq(schema.courseChatMessages.id, checkpoint.assistantMessageId))
      .run();
  } else {
    db.update(schema.chatMessages)
      .set({ partsJson })
      .where(eq(schema.chatMessages.id, checkpoint.assistantMessageId))
      .run();
  }
}
