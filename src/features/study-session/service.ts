import { desc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { parseLearningMode } from "@/lib/learning/retention";
import { getCardCounts, getFsrsPolicyConfig } from "@/features/flashcards/server";
import { ApiError } from "@/shared/api/route-handler";
import {
  createStudySessionSchema,
  type CreateStudySessionInput,
  type StudyLauncherContext,
  type StudySessionPlanItem,
  type StudySessionReceipt,
  type StudySessionScope,
  type StudySessionState,
  type StudySessionStepRecord,
  type SubmitStudyStepInput,
} from "./schemas";
import { triageStudySessionItems } from "./triage";
import { interleaveSessionPlan } from "./interleaver";
import { executeStudySessionUpdate } from "./step-executor";
import {
  buildEmptySessionReceipt,
  ensureScopedFallbackConcepts,
  findActiveScopedSession,
  loadTriageCandidates,
  resolveScopedDocumentsAndUrgency,
} from "./serviceHelpers";

interface StoredPlanPayload {
  items: StudySessionPlanItem[];
  deferredCount: number;
  estimatedTotalSeconds: number;
}

interface StoredProgressPayload {
  completedSteps: StudySessionStepRecord[];
}

function serializeSessionRow(
  row: typeof schema.studySessions.$inferSelect
): StudySessionState {
  const plan = safeJsonParse<StoredPlanPayload>(row.planJson, {
    items: [],
    deferredCount: 0,
    estimatedTotalSeconds: 0,
  });
  const progress = safeJsonParse<StoredProgressPayload>(row.progressJson, {
    completedSteps: [],
  });
  const receipt = row.receiptJson
    ? safeJsonParse<StudySessionReceipt | null>(row.receiptJson, null)
    : null;

  return {
    id: row.id,
    scopeType: (row.scopeType || "global") as StudySessionScope,
    scopeId: row.scopeId ?? null,
    learningMode: parseLearningMode(row.learningMode) ?? "deep_mastery",
    budgetMinutes: row.budgetMinutes,
    status: (row.status || "active") as "active" | "completed" | "abandoned",
    deferredCount: plan.deferredCount ?? 0,
    estimatedTotalSeconds: plan.estimatedTotalSeconds ?? 0,
    items: Array.isArray(plan.items) ? plan.items : [],
    completedSteps: Array.isArray(progress.completedSteps)
      ? progress.completedSteps
      : [],
    activeSeconds: row.activeSeconds,
    receipt,
    startedAt: row.startedAt,
    completedAt: row.completedAt ?? null,
  };
}

export function getStudyLauncherContext(
  scopeType?: StudySessionScope,
  scopeId?: string | null,
  nowMs = Date.now()
): StudyLauncherContext {
  const db = getDb();
  const sqlite = getSqlite();

  const activeRows = db
    .select()
    .from(schema.studySessions)
    .where(eq(schema.studySessions.status, "active"))
    .orderBy(desc(schema.studySessions.startedAt))
    .all();

  const activeMatch = activeRows.find((r) => {
    if (!scopeType) return true;
    return r.scopeType === scopeType && (r.scopeId ?? null) === (scopeId ?? null);
  });

  const docs = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .orderBy(desc(schema.documents.lastOpenedAt))
    .all();

  const counts = getCardCounts(nowMs);
  const courses = db
    .select({
      id: schema.courses.id,
      title: schema.courses.title,
      learningMode: schema.courses.learningMode,
      examDate: schema.courses.examDate,
    })
    .from(schema.courses)
    .orderBy(desc(schema.courses.updatedAt))
    .all();

  const hasAiProvider = Boolean(
    sqlite.prepare("SELECT 1 FROM ai_providers LIMIT 1").get()
  );

  return {
    activeSession: activeMatch ? serializeSessionRow(activeMatch) : null,
    documents: docs.map((d) => ({
      id: d.id,
      title: d.title,
      dueCount: counts([d.id]).dueCnt,
    })),
    courses: courses.map((c) => ({
      id: c.id,
      title: c.title,
      learningMode: parseLearningMode(c.learningMode) ?? "deep_mastery",
      examDate: c.examDate ?? null,
    })),
    hasAiProvider,
  };
}

export function getStudySessionById(sessionId: string): StudySessionState {
  const db = getDb();
  const row = db
    .select()
    .from(schema.studySessions)
    .where(eq(schema.studySessions.id, sessionId))
    .get();
  if (!row) throw new ApiError(404, "Study session not found");
  return serializeSessionRow(row);
}

export function createOrResumeStudySession(
  raw: CreateStudySessionInput,
  nowMs = Date.now()
): { session: StudySessionState; resumed: boolean } {
  const parsed = createStudySessionSchema.parse(raw);
  const db = getDb();
  const scopeId = parsed.scopeId ?? null;

  if (!parsed.forceNew) {
    const active = findActiveScopedSession(parsed.scopeType, scopeId);
    if (active) {
      return { session: serializeSessionRow(active), resumed: true };
    }
  }

  const { docIds, docTitleMap, urgentDocIds } =
    resolveScopedDocumentsAndUrgency(parsed.scopeType, scopeId, nowMs);
  ensureScopedFallbackConcepts(docIds);
  const { cardCandidates, misconceptionCandidates, transferCandidates } =
    loadTriageCandidates(docIds, docTitleMap, urgentDocIds, nowMs);

  const policy = getFsrsPolicyConfig();
  const triaged = triageStudySessionItems({
    budgetMinutes: parsed.budgetMinutes,
    learningMode: parsed.learningMode,
    cards: cardCandidates,
    misconceptions: misconceptionCandidates,
    transferCandidates,
    leechThreshold: policy.leechThreshold,
  });

  const interleaved = interleaveSessionPlan(triaged.selected);
  const id = createId("sess");

  const planPayload: StoredPlanPayload = {
    items: interleaved,
    deferredCount: triaged.deferredCount,
    estimatedTotalSeconds: triaged.estimatedTotalSeconds,
  };

  db.insert(schema.studySessions)
    .values({
      id,
      scopeType: parsed.scopeType,
      scopeId,
      learningMode: parsed.learningMode,
      budgetMinutes: parsed.budgetMinutes,
      status: interleaved.length > 0 ? "active" : "completed",
      planJson: JSON.stringify(planPayload),
      progressJson: JSON.stringify({ completedSteps: [] }),
      receiptJson:
        interleaved.length === 0
          ? JSON.stringify(buildEmptySessionReceipt())
          : null,
      activeSeconds: 0,
      startedAt: nowMs,
      completedAt: interleaved.length === 0 ? nowMs : null,
    })
    .run();

  return { session: getStudySessionById(id), resumed: false };
}

export async function updateStudySession(
  sessionId: string,
  raw: SubmitStudyStepInput,
  nowMs = Date.now()
): Promise<StudySessionState> {
  const state = getStudySessionById(sessionId);
  return executeStudySessionUpdate(state, raw, getStudySessionById, nowMs);
}
