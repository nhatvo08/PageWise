import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { parseChatRoutingConfig } from "@/lib/ai/chat-router";
import type {
  ChatUsageDayPoint,
  ChatUsageModelBreakdown,
  ChatUsageSummaryDTO,
  ChatUsageSurfaceBreakdown,
} from "./usage-types";
export type {
  ChatUsageDayPoint,
  ChatUsageModelBreakdown,
  ChatUsageSummaryDTO,
  ChatUsageSurfaceBreakdown,
} from "./usage-types";

const CHAT_LOG_TASKS = ["readerChat", "standaloneChat", "courseChat"] as const;

function toDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getChatUsageSummary(opts?: {
  days?: number;
  sessionId?: string | null;
  includeAllTasks?: boolean;
}): ChatUsageSummaryDTO {
  const db = getDb();
  const days = Math.max(1, Math.min(90, Math.trunc(opts?.days ?? 30)));
  const cutoff = Date.now() - days * 86_400_000;

  const routingRow = db
    .select({ value: schema.appSettings.value })
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "chatRoutingConfig"))
    .get();
  const routingCfg = parseChatRoutingConfig(routingRow?.value);

  const conditions = [gte(schema.aiRequestLogs.createdAt, cutoff)];
  if (!opts?.includeAllTasks) {
    conditions.push(inArray(schema.aiRequestLogs.task, [...CHAT_LOG_TASKS]));
  }

  const rows = db
    .select()
    .from(schema.aiRequestLogs)
    .where(and(...conditions))
    .orderBy(desc(schema.aiRequestLogs.createdAt))
    .limit(5000)
    .all();

  const totals = { requests: 0, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 };
  const dayMap = new Map<string, ChatUsageDayPoint>();
  const modelMap = new Map<string, ChatUsageModelBreakdown>();
  const surfaceMap = new Map<string, ChatUsageSurfaceBreakdown>();

  for (const r of rows) {
    const cost = r.estimatedCostUsd ?? 0;
    totals.requests += 1;
    totals.inputTokens += r.inputTokens;
    totals.outputTokens += r.outputTokens;
    totals.estimatedCostUsd += cost;

    const dayKey = toDayKey(r.createdAt);
    const dayEntry = dayMap.get(dayKey) ?? {
      date: dayKey,
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
    };
    dayEntry.requests += 1;
    dayEntry.inputTokens += r.inputTokens;
    dayEntry.outputTokens += r.outputTokens;
    dayEntry.estimatedCostUsd += cost;
    dayMap.set(dayKey, dayEntry);

    const mKey = `${r.providerName}::${r.model}`;
    const mEntry = modelMap.get(mKey) ?? {
      model: r.model || "unknown",
      providerName: r.providerName || "Unknown",
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
    };
    mEntry.requests += 1;
    mEntry.inputTokens += r.inputTokens;
    mEntry.outputTokens += r.outputTokens;
    mEntry.estimatedCostUsd += cost;
    modelMap.set(mKey, mEntry);

    const sEntry = surfaceMap.get(r.task) ?? {
      task: r.task,
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
    };
    sEntry.requests += 1;
    sEntry.inputTokens += r.inputTokens;
    sEntry.outputTokens += r.outputTokens;
    sEntry.estimatedCostUsd += cost;
    surfaceMap.set(r.task, sEntry);
  }

  let sessionTotals: ChatUsageSummaryDTO["sessionTotals"] = null;
  if (opts?.sessionId) {
    const sessionRows = db
      .select()
      .from(schema.aiRequestLogs)
      .where(
        and(
          eq(schema.aiRequestLogs.scope, "session"),
          eq(schema.aiRequestLogs.scopeId, opts.sessionId)
        )
      )
      .limit(1000)
      .all();
    sessionTotals = {
      requests: sessionRows.length,
      inputTokens: sessionRows.reduce((a, r) => a + r.inputTokens, 0),
      outputTokens: sessionRows.reduce((a, r) => a + r.outputTokens, 0),
      estimatedCostUsd: sessionRows.reduce((a, r) => a + (r.estimatedCostUsd ?? 0), 0),
    };
  }

  const budget = routingCfg.monthlyBudgetUsd;
  const budgetUtilizationPct =
    budget && budget > 0
      ? Math.min(999, Math.round((totals.estimatedCostUsd / budget) * 100))
      : null;

  return {
    days,
    monthlyBudgetUsd: budget,
    budgetUtilizationPct,
    totals,
    sessionTotals,
    byDay: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    byModel: Array.from(modelMap.values()).sort(
      (a, b) => b.estimatedCostUsd - a.estimatedCostUsd || b.inputTokens - a.inputTokens
    ),
    bySurface: Array.from(surfaceMap.values()).sort((a, b) => b.requests - a.requests),
  };
}
