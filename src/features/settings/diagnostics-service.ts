import crypto from "crypto";
import { and, desc, eq, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  estimateRequestCostUsd,
  parseExperimentalFlags,
  redactSecretsInText,
  type ExperimentalFlagsMap,
} from "./ai-routing-types";
import {
  parseAiGovernanceSettings,
  parseSecurityPolicySettings,
} from "./governance-types";
import { resolveSetting } from "./hub-service";

export type AiRequestLogStatus = "ok" | "error" | "fallback" | "aborted";

export interface RecordAiRequestLogInput {
  task: string;
  providerId?: string;
  providerName?: string;
  model?: string;
  status: AiRequestLogStatus;
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  errorMessage?: string;
  promptPreview?: string;
  responsePreview?: string;
  scope?: string;
  scopeId?: string;
  createdAt?: number;
}

export interface AiRequestLogDTO {
  id: string;
  task: string;
  providerId: string;
  providerName: string;
  model: string;
  status: AiRequestLogStatus;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number | null;
  errorMessage: string;
  promptPreview: string;
  responsePreview: string;
  scope: string;
  scopeId: string;
  createdAt: number;
}

function getRetentionConfig(): { days: number; maxEntries: number; debugPayload: boolean } {
  const daysRaw = Number(resolveSetting("diagLogRetentionDays").value);
  const maxRaw = Number(resolveSetting("diagLogMaxEntries").value);
  const debugRaw = resolveSetting("diagDebugPayloadLogging").value;
  return {
    days: Number.isFinite(daysRaw) ? Math.max(1, Math.min(90, Math.trunc(daysRaw))) : 7,
    maxEntries: Number.isFinite(maxRaw)
      ? Math.max(50, Math.min(5000, Math.trunc(maxRaw)))
      : 500,
    debugPayload: debugRaw === "true" || debugRaw === "1",
  };
}

export function pruneAiRequestLogs(options?: {
  retentionDays?: number;
  maxEntries?: number;
  nowMs?: number;
}): { deletedByAge: number; deletedByCap: number } {
  const db = getDb();
  const cfg = getRetentionConfig();
  const days = options?.retentionDays ?? cfg.days;
  const maxEntries = options?.maxEntries ?? cfg.maxEntries;
  const nowMs = options?.nowMs ?? Date.now();
  const cutoff = nowMs - days * 86_400_000;

  const ageRes = db
    .delete(schema.aiRequestLogs)
    .where(lt(schema.aiRequestLogs.createdAt, cutoff))
    .run();

  let deletedByCap = 0;
  const countRow = db
    .select({ count: sql<number>`count(*)` })
    .from(schema.aiRequestLogs)
    .get();
  const total = Number(countRow?.count ?? 0);
  if (total > maxEntries) {
    const excess = total - maxEntries;
    const oldRows = db
      .select({ id: schema.aiRequestLogs.id })
      .from(schema.aiRequestLogs)
      .orderBy(schema.aiRequestLogs.createdAt)
      .limit(excess)
      .all();
    for (const r of oldRows) {
      deletedByCap += db
        .delete(schema.aiRequestLogs)
        .where(eq(schema.aiRequestLogs.id, r.id))
        .run().changes;
    }
  }

  return { deletedByAge: ageRes.changes, deletedByCap };
}

export function recordAiRequestLog(input: RecordAiRequestLogInput): AiRequestLogDTO {
  const db = getDb();
  const cfg = getRetentionConfig();
  const gov = parseAiGovernanceSettings(resolveSetting("aiGovernanceSettings").value);
  const sec = parseSecurityPolicySettings(resolveSetting("securityPolicySettings").value);
  const now = input.createdAt ?? Date.now();
  const inputTokens = Math.max(0, Math.trunc(input.inputTokens ?? 0));
  const outputTokens = Math.max(0, Math.trunc(input.outputTokens ?? 0));
  const model = (input.model ?? "").slice(0, 200);
  const extraRedactions = sec.customRedactionPatterns;

  const row = {
    id: `log_${crypto.randomUUID().slice(0, 14)}`,
    task: (input.task || "unknown").slice(0, 64),
    providerId: (input.providerId ?? "").slice(0, 120),
    providerName: (input.providerName ?? "").slice(0, 120),
    model,
    status: input.status,
    latencyMs: Math.max(0, Math.trunc(input.latencyMs ?? 0)),
    inputTokens,
    outputTokens,
    estimatedCostUsd: estimateRequestCostUsd(
      model,
      inputTokens,
      outputTokens,
      gov.customModelPricing
    ),
    errorMessage: redactSecretsInText(input.errorMessage ?? "", 500, extraRedactions),
    promptPreview: cfg.debugPayload
      ? redactSecretsInText(input.promptPreview ?? "", 1600, extraRedactions)
      : "",
    responsePreview: cfg.debugPayload
      ? redactSecretsInText(input.responsePreview ?? "", 1600, extraRedactions)
      : "",
    scope: (input.scope ?? "").slice(0, 32),
    scopeId: (input.scopeId ?? "").slice(0, 120),
    createdAt: now,
  };

  db.insert(schema.aiRequestLogs).values(row).run();
  pruneAiRequestLogs({
    retentionDays: cfg.days,
    maxEntries: cfg.maxEntries,
    nowMs: now,
  });

  return row as AiRequestLogDTO;
}

export function listAiRequestLogs(filters?: {
  task?: string;
  status?: string;
  search?: string;
  limit?: number;
}): AiRequestLogDTO[] {
  const db = getDb();
  const limit = Math.max(1, Math.min(200, Math.trunc(filters?.limit ?? 100)));
  const conditions = [];
  if (filters?.task && filters.task !== "all") {
    conditions.push(eq(schema.aiRequestLogs.task, filters.task));
  }
  if (filters?.status && filters.status !== "all") {
    conditions.push(eq(schema.aiRequestLogs.status, filters.status));
  }

  const query = db
    .select()
    .from(schema.aiRequestLogs)
    .orderBy(desc(schema.aiRequestLogs.createdAt))
    .limit(limit);

  const rows = (
    conditions.length > 0 ? query.where(and(...conditions)) : query
  ).all() as AiRequestLogDTO[];

  const needle = filters?.search?.trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter(
    (r) =>
      r.task.toLowerCase().includes(needle) ||
      r.model.toLowerCase().includes(needle) ||
      r.providerName.toLowerCase().includes(needle) ||
      r.errorMessage.toLowerCase().includes(needle)
  );
}

export function clearAllAiRequestLogs(): number {
  return getDb().delete(schema.aiRequestLogs).run().changes;
}

export interface DiagnosticsSummaryDTO {
  totals: {
    requests: number;
    ok: number;
    errors: number;
    fallbacks: number;
    avgLatencyMs: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  };
  byTask: Array<{
    task: string;
    requests: number;
    errors: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  }>;
  byModel: Array<{
    model: string;
    requests: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  }>;
  dbStats: Record<string, number>;
  experimentalFlags: ExperimentalFlagsMap;
  debugPayloadLogging: boolean;
}

function safeTableCount(tableName: string): number {
  const db = getDb();
  const tableMap: Record<string, () => number> = {
    documents: () =>
      Number(db.select({ c: sql<number>`count(*)` }).from(schema.documents).get()?.c ?? 0),
    documentChunks: () =>
      Number(db.select({ c: sql<number>`count(*)` }).from(schema.documentChunks).get()?.c ?? 0),
    notes: () =>
      Number(db.select({ c: sql<number>`count(*)` }).from(schema.notes).get()?.c ?? 0),
    flashcards: () =>
      Number(db.select({ c: sql<number>`count(*)` }).from(schema.flashcards).get()?.c ?? 0),
    quizzes: () =>
      Number(db.select({ c: sql<number>`count(*)` }).from(schema.quizzes).get()?.c ?? 0),
    courses: () =>
      Number(db.select({ c: sql<number>`count(*)` }).from(schema.courses).get()?.c ?? 0),
    chatSessions: () =>
      Number(db.select({ c: sql<number>`count(*)` }).from(schema.chatSessions).get()?.c ?? 0),
    aiProviders: () =>
      Number(db.select({ c: sql<number>`count(*)` }).from(schema.aiProviders).get()?.c ?? 0),
    aiRequestLogs: () =>
      Number(db.select({ c: sql<number>`count(*)` }).from(schema.aiRequestLogs).get()?.c ?? 0),
    settingsProfiles: () =>
      Number(db.select({ c: sql<number>`count(*)` }).from(schema.settingsProfiles).get()?.c ?? 0),
    settingsOverrides: () =>
      Number(db.select({ c: sql<number>`count(*)` }).from(schema.settingsOverrides).get()?.c ?? 0),
  };
  try {
    return tableMap[tableName]?.() ?? 0;
  } catch {
    return 0;
  }
}

export function getDiagnosticsSummary(): DiagnosticsSummaryDTO {
  const db = getDb();
  const logs = db
    .select()
    .from(schema.aiRequestLogs)
    .orderBy(desc(schema.aiRequestLogs.createdAt))
    .limit(5000)
    .all();

  let ok = 0;
  let errors = 0;
  let fallbacks = 0;
  let latencySum = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let costSum = 0;

  const taskAgg = new Map<
    string,
    { requests: number; errors: number; inputTokens: number; outputTokens: number; estimatedCostUsd: number }
  >();
  const modelAgg = new Map<
    string,
    { requests: number; inputTokens: number; outputTokens: number; estimatedCostUsd: number }
  >();

  for (const l of logs) {
    if (l.status === "ok") ok += 1;
    if (l.status === "error") errors += 1;
    if (l.status === "fallback") fallbacks += 1;
    latencySum += l.latencyMs;
    inputTokens += l.inputTokens;
    outputTokens += l.outputTokens;
    const cost = l.estimatedCostUsd ?? 0;
    costSum += cost;

    const t = taskAgg.get(l.task) ?? {
      requests: 0,
      errors: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
    };
    t.requests += 1;
    if (l.status === "error") t.errors += 1;
    t.inputTokens += l.inputTokens;
    t.outputTokens += l.outputTokens;
    t.estimatedCostUsd += cost;
    taskAgg.set(l.task, t);

    const modelKey = l.model || "unknown";
    const m = modelAgg.get(modelKey) ?? {
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
    };
    m.requests += 1;
    m.inputTokens += l.inputTokens;
    m.outputTokens += l.outputTokens;
    m.estimatedCostUsd += cost;
    modelAgg.set(modelKey, m);
  }

  return {
    totals: {
      requests: logs.length,
      ok,
      errors,
      fallbacks,
      avgLatencyMs: logs.length > 0 ? Math.round(latencySum / logs.length) : 0,
      inputTokens,
      outputTokens,
      estimatedCostUsd: Number(costSum.toFixed(6)),
    },
    byTask: Array.from(taskAgg.entries())
      .map(([task, stats]) => ({
        task,
        ...stats,
        estimatedCostUsd: Number(stats.estimatedCostUsd.toFixed(6)),
      }))
      .sort((a, b) => b.requests - a.requests),
    byModel: Array.from(modelAgg.entries())
      .map(([model, stats]) => ({
        model,
        ...stats,
        estimatedCostUsd: Number(stats.estimatedCostUsd.toFixed(6)),
      }))
      .sort((a, b) => b.requests - a.requests),
    dbStats: {
      documents: safeTableCount("documents"),
      documentChunks: safeTableCount("documentChunks"),
      notes: safeTableCount("notes"),
      flashcards: safeTableCount("flashcards"),
      quizzes: safeTableCount("quizzes"),
      courses: safeTableCount("courses"),
      chatSessions: safeTableCount("chatSessions"),
      aiProviders: safeTableCount("aiProviders"),
      aiRequestLogs: safeTableCount("aiRequestLogs"),
      settingsProfiles: safeTableCount("settingsProfiles"),
      settingsOverrides: safeTableCount("settingsOverrides"),
    },
    experimentalFlags: parseExperimentalFlags(
      resolveSetting("experimentalFlags").value
    ),
    debugPayloadLogging: getRetentionConfig().debugPayload,
  };
}
