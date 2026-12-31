import { resolveAiTaskRuntime } from "@/features/settings/server";
import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createLanguageModelFromConfig,
  } from "@/lib/ai/provider-factory";
import {
  compactConversationHistory,
  resolveActiveMessageChain,
} from "@/features/chat/server";

const compactSessionSchema = z.object({
  sessionId: z.string().min(1),
  locale: z.enum(["vi", "en"]).default("vi"),
  providerId: z.string().optional(),
  focus: z.string().max(400).optional(),
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = compactSessionSchema.parse(body);

  const db = getDb();
  const sessionRow = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, parsed.sessionId))
    .get();
  if (!sessionRow) {
    throw new ApiError(404, "Chat session not found");
  }

  const allRows = db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, parsed.sessionId))
    .orderBy(asc(schema.chatMessages.createdAt))
    .all();

  const activeChain = resolveActiveMessageChain(allRows);
  if (activeChain.length <= 4) {
    return NextResponse.json({
      ok: true,
      didCompact: false,
      summary: sessionRow.rollingSummary || "",
    });
  }

  const aiTask = resolveAiTaskRuntime("chatCompaction", { documentId: sessionRow.documentId??undefined, locale: parsed.locale });
  const fastCfg = aiTask.config;
  const fastModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : null;

  const modelMessages = activeChain.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));

  const res = await compactConversationHistory({
    messages: modelMessages,
    maxHistoryTokens: 1, // Force compaction when user clicks Compact manually
    keepRecentMessages: 4,
    existingSummary: sessionRow.rollingSummary || "",
    focus: parsed.focus,
    fastModel,
    locale: parsed.locale,
  });

  if (res.didCompact && res.compactedSummary) {
    const throughRow = activeChain[Math.max(0, activeChain.length - 5)];
    db.update(schema.chatSessions)
      .set({
        rollingSummary: res.compactedSummary,
        summaryThroughMessageId: throughRow?.id ?? sessionRow.summaryThroughMessageId,
        updatedAt: Date.now(),
      })
      .where(eq(schema.chatSessions.id, parsed.sessionId))
      .run();
  }

  return NextResponse.json({
    ok: true,
    didCompact: res.didCompact,
    summary: res.compactedSummary,
    retainedMessages: res.messages.length,
  });
});
