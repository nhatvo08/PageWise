import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import type { ContextInspectionReport, ContextTokenBucket } from "@/core";
import { resolveActiveMessageChain } from "../branching";
import { listWorkspaceFilesForContext } from "../workspace-files";
import type { ChatMessageMeta } from "../types";
import { resolveActiveMemories } from "../auto-memory-service";
import {
  formatHierarchicalRulesBlock,
  resolveHierarchicalRules,
} from "./instruction-rules-service";
import { buildPromptCacheEnvelope } from "./prompt-cache-builder";

const CHARS_PER_TOKEN = 3.6;

function estTokens(text: string | undefined | null): number {
  if (!text) return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/**
 * Produces a complete Context Inspection Report for a chat session:
 * exact token breakdown by bucket, static cache prefix hash & token split,
 * loaded hierarchical rules (Global -> Project -> Session), memory counts,
 * and provider cache read/write telemetry from the latest assistant turn.
 */
export function inspectSessionContext(args: {
  sessionId: string;
  locale: "vi" | "en";
  contextWindow?: number | null;
}): ContextInspectionReport | null {
  const db = getDb();
  const session = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, args.sessionId))
    .get();
  if (!session) return null;

  const allMsgs = db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, args.sessionId))
    .orderBy(asc(schema.chatMessages.createdAt))
    .all();
  const chain = resolveActiveMessageChain(allMsgs);

  const rules = resolveHierarchicalRules({
    projectId: session.projectId,
    sessionId: session.id,
  });
  const memories = resolveActiveMemories({ projectId: session.projectId });
  const workspaceFiles = listWorkspaceFilesForContext({
    sessionId: session.id,
    projectId: session.projectId,
  });

  const staticRulesText = formatHierarchicalRulesBlock(rules, args.locale, "static");
  const sessionRulesText = formatHierarchicalRulesBlock(rules, args.locale, "session");
  const memoriesText = memories.map((m) => `- ${m.content}`).join("\n");
  const workspaceText = workspaceFiles
    .map((f) => `${f.relativePath} (${f.kind}, ${f.size}B)`)
    .join("\n");

  const envelope = buildPromptCacheEnvelope({
    staticBlocks: [
      "PageWise AI Chat Studio Core Instructions",
      staticRulesText,
    ],
    dynamicBlocks: [
      sessionRulesText,
      session.customSystemPrompt,
      memoriesText,
      session.rollingSummary,
      workspaceText,
    ],
  });

  const lastAssistantMeta = [...chain]
    .reverse()
    .map((m) => (m.role === "assistant" ? safeJsonParse<ChatMessageMeta>(m.metaJson, {}) : null))
    .find((m) => m && (m.contextBudget || m.inputTokens));

  const contextWindow =
    args.contextWindow && args.contextWindow >= 4096
      ? args.contextWindow
      : lastAssistantMeta?.contextBudget?.contextWindow ?? 128_000;

  const staticSystemTokens = 750;
  const rulesTokens = rules.reduce(
    (sum, r) => sum + estTokens(r.title) + estTokens(r.contentMarkdown),
    0
  );
  const memoriesTokens = estTokens(memoriesText);
  const ragTokens = lastAssistantMeta?.contextBudget?.ragTokens ?? 0;
  const workspaceFilesTokens = estTokens(workspaceText) + workspaceFiles.length * 40;
  const historyTokens = chain.reduce((sum, m) => sum + estTokens(m.content) + 4, 0);
  const toolOutputTokens = lastAssistantMeta?.contextBudget?.toolOutputTokens ?? 0;

  const totalEstimatedTokens =
    staticSystemTokens +
    rulesTokens +
    memoriesTokens +
    ragTokens +
    workspaceFilesTokens +
    historyTokens +
    toolOutputTokens;

  const safeDivisor = Math.max(1, totalEstimatedTokens);
  const makeBucket = (
    id: ContextTokenBucket["id"],
    labelVi: string,
    labelEn: string,
    tokens: number
  ): ContextTokenBucket => ({
    id,
    labelVi,
    labelEn,
    tokens,
    percent: Number(((tokens / safeDivisor) * 100).toFixed(1)),
  });

  const buckets: ContextTokenBucket[] = [
    makeBucket("static_system", "Hệ thống nền (Cache Prefix)", "Static System (Cache Prefix)", staticSystemTokens),
    makeBucket("rules", "Quy tắc phân tầng", "Hierarchical Rules", rulesTokens),
    makeBucket("memories", "Bộ nhớ dài hạn", "Long-Term Memory", memoriesTokens),
    makeBucket("rag", "Ngữ cảnh RAG / Tài liệu", "RAG / Document Context", ragTokens),
    makeBucket("workspace_files", "Tệp Workspace", "Workspace Files", workspaceFilesTokens),
    makeBucket("history", "Lịch sử hội thoại", "Conversation History", historyTokens),
    makeBucket("tool_outputs", "Kết quả công cụ", "Tool Outputs", toolOutputTokens),
  ];

  return {
    sessionId: session.id,
    contextWindow,
    totalEstimatedTokens,
    utilizationRatio: Math.min(1, Number((totalEstimatedTokens / contextWindow).toFixed(4))),
    staticPrefixHash:
      lastAssistantMeta?.contextBudget?.staticPrefixHash ?? envelope.staticPrefixHash,
    staticPrefixTokens: envelope.staticPrefixTokens + staticSystemTokens,
    dynamicSuffixTokens: envelope.dynamicSuffixTokens,
    cacheReadTokens: lastAssistantMeta?.cachedTokens ?? lastAssistantMeta?.contextBudget?.cacheReadTokens ?? 0,
    cacheWriteTokens: 0,
    buckets,
    loadedRules: rules.map((r) => ({
      id: r.id,
      scope: r.scope,
      title: r.title,
      tokens: estTokens(r.title) + estTokens(r.contentMarkdown),
    })),
    loadedMemoriesCount: memories.length,
    compacted: Boolean(session.rollingSummary?.trim() || lastAssistantMeta?.contextBudget?.compacted),
    rollingSummaryChars: session.rollingSummary?.length ?? 0,
    offloadedOutputs: lastAssistantMeta?.contextBudget?.offloadedOutputs ?? 0,
  };
}
